import 'server-only';
import { asc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { exam } from '@/db/schema';
import { invalidateCatalog } from '../cache';
import { notFound } from '../errors';

// Hiding a course (exam.is_published = false) takes it off the catalog and closes it to learners.
// Nothing is deleted: enrollments, attempts, scores, saved questions and certificates are kept,
// in-progress attempts are frozen, and showing the course again restores everything as it was.

export interface AdminCourse {
  id: string;
  code: string;
  title: string;
  category: string;
  published: boolean;
  questions: number;
  enrolled: number;
}

export async function listCoursesForAdmin(): Promise<AdminCourse[]> {
  const rows = await db
    .select({
      id: exam.id, code: exam.code, title: exam.title, category: exam.category, published: exam.isPublished,
      questions: sql<number>`(select count(*)::int from question q where q.exam_id = "exam"."id" and q.status = 'published')`,
      enrolled: sql<number>`(select count(*)::int from enrollment e where e.exam_id = "exam"."id")`,
    })
    .from(exam)
    .orderBy(asc(exam.sortOrder), asc(exam.title));
  return rows;
}

/** Who and what a visibility change touches, for the confirmation dialog. */
export interface CourseImpact {
  id: string;
  code: string;
  title: string;
  published: boolean;
  /** learners enrolled in the course */
  enrolled: number;
  /** learners who have answered anything in it */
  practised: number;
  /** attempts in progress right now (and how many learners they belong to) */
  activeAttempts: number;
  activeLearners: number;
  /** active or paused goal plans that include the course */
  goalPlans: number;
  /** learners whose Home is built around this course (their primary exam) */
  primary: number;
  savedQuestions: number;
  certificates: number;
  teamAssignments: number;
  /** a few of the enrolled learners, most recently active first, so the admin sees real names */
  sample: { name: string; email: string; lastActive: string | null }[];
}

export async function getCourseImpact(examId: string): Promise<CourseImpact> {
  const [ex] = await db.select({ id: exam.id, code: exam.code, title: exam.title, published: exam.isPublished }).from(exam).where(eq(exam.id, examId)).limit(1);
  if (!ex) throw notFound('That course');
  const [counts] = (await db.execute<Omit<CourseImpact, 'id' | 'code' | 'title' | 'published' | 'sample'>>(sql`
    select
      (select count(*)::int from enrollment where exam_id = ${examId}) as enrolled,
      (select count(distinct user_id)::int from attempt where exam_id = ${examId}) as practised,
      (select count(*)::int from attempt where exam_id = ${examId} and status = 'active') as "activeAttempts",
      (select count(distinct user_id)::int from attempt where exam_id = ${examId} and status = 'active') as "activeLearners",
      (select count(*)::int from goal_plan where status in ('active', 'paused') and subjects @> ${JSON.stringify([{ examId }])}::jsonb) as "goalPlans",
      (select count(*)::int from profile where primary_exam_id = ${examId}) as "primary",
      (select count(*)::int from bookmark where exam_id = ${examId}) as "savedQuestions",
      (select count(*)::int from certificate where exam_id = ${examId}) as certificates,
      (select count(*)::int from assignment where exam_id = ${examId}) as "teamAssignments"
  `)).rows;
  const sample = (await db.execute<{ name: string; email: string; last_active: string | null }>(sql`
    select u.name, u.email, (select max(a.started_at) from attempt a where a.user_id = u.id and a.exam_id = ${examId}) as last_active
    from enrollment e join "user" u on u.id = e.user_id
    where e.exam_id = ${examId} and coalesce(u.is_anonymous, false) = false
    order by last_active desc nulls last, e.created_at desc
    limit 8
  `)).rows;
  return {
    ...ex,
    ...counts,
    sample: sample.map((r) => ({ name: r.name, email: r.email, lastActive: r.last_active ? new Date(r.last_active).toISOString() : null })),
  };
}

export async function setCourseVisibility(examId: string, published: boolean) {
  const [row] = await db.update(exam).set({ isPublished: published }).where(eq(exam.id, examId)).returning({ id: exam.id, published: exam.isPublished });
  if (!row) throw notFound('That course');
  invalidateCatalog('catalog:');
  return row;
}
