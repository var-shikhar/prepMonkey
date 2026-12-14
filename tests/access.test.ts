import { beforeAll, describe, expect, test, vi } from 'vitest';

// Admin controls over access: hiding a course (data kept, attempts frozen) and per-learner AI interviews (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { attempt, bookmark, enrollment, exam, profile, question, user } = await import('@/db/schema');
const { eq } = await import('drizzle-orm');
const { loadExamBundle } = await import('@/lib/content/load');
const attempts = await import('@/server/attempts');
const analytics = await import('@/server/analytics');
const library = await import('@/server/library');
const courses = await import('@/server/admin/courses');
const moderation = await import('@/server/admin/moderation');
const interviews = await import('@/server/ai/interviews');
const examsServer = await import('@/server/exams');

const EXAM = 'js-essentials';

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  const { config, questions } = loadExamBundle(EXAM);
  await db.insert(exam).values({ id: config.id, code: config.code, title: config.title, config });
  await db.insert(question).values(questions.map((q) => ({
    id: q.id, examId: EXAM, domain: q.domain, skill: q.skill, difficulty: q.difficulty, type: q.type, select: q.select ?? 1,
    stem: q.stem, options: q.options ?? [], answerOrder: q.answerOrder ?? null, prompts: q.prompts ?? null,
    accepted: q.accepted ?? null, explanation: q.explanation, caseId: q.caseId ?? null,
  })));
  await db.insert(user).values([
    { id: 'l1', name: 'Lee Learner', email: 'lee@example.com' },
    { id: 'a1', name: 'Ada Admin', email: 'ada@example.com', role: 'admin' },
  ]);
  await db.insert(profile).values({ userId: 'l1', primaryExamId: EXAM });
  await db.insert(enrollment).values({ userId: 'l1', examId: EXAM });
}, 60_000);

describe('hiding a course', () => {
  test('reports who it affects, freezes attempts, keeps every row, and restores on show', async () => {
    const { id } = await attempts.startAttempt('l1', 'Lee Learner', { examId: EXAM, kind: 'practice' });
    const [row] = await db.select().from(attempt).where(eq(attempt.id, id));
    await db.insert(bookmark).values({ userId: 'l1', questionId: row!.itemIds[0]!, examId: EXAM });

    const impact = await courses.getCourseImpact(EXAM);
    expect(impact).toMatchObject({ enrolled: 1, practised: 1, activeAttempts: 1, activeLearners: 1, primary: 1, savedQuestions: 1 });
    expect(impact.sample.map((s) => s.email)).toEqual(['lee@example.com']);

    await courses.setCourseVisibility(EXAM, false);
    // Off every learner-facing list, with a notice instead...
    expect(await analytics.getMyExams('l1')).toEqual([]);
    expect(await analytics.getHiddenEnrollments('l1')).toEqual([{ id: EXAM, code: expect.any(String), title: expect.any(String) }]);
    expect(await attempts.getActiveAttempts('l1')).toEqual([]);
    expect(await library.listBookmarks('l1')).toEqual([]);
    // ...closed to new and in-progress practice...
    await expect(attempts.startAttempt('l1', 'Lee Learner', { examId: EXAM, kind: 'quick' })).rejects.toMatchObject({ code: 'COURSE_HIDDEN' });
    await expect(attempts.getPlayerState('l1', id)).rejects.toMatchObject({ code: 'COURSE_HIDDEN' });
    await expect(attempts.saveProgress('l1', id, { current: 1 })).rejects.toMatchObject({ code: 'COURSE_HIDDEN' });
    expect(await attempts.getHiddenCourseFor('l1', id)).toMatchObject({ code: expect.any(String) });
    // ...and nothing deleted.
    expect(await db.select().from(enrollment)).toHaveLength(1);
    expect((await db.select().from(attempt).where(eq(attempt.id, id)))[0]!.status).toBe('active');

    await courses.setCourseVisibility(EXAM, true);
    expect(await analytics.getMyExams('l1')).toHaveLength(1);
    expect(await attempts.getActiveAttempts('l1')).toHaveLength(1);
    await expect(attempts.saveProgress('l1', id, { current: 1 })).resolves.toMatchObject({ ok: true });
  });

  test('a course hidden by another server instance disappears at once, despite the catalogue cache', async () => {
    expect((await examsServer.listExams()).map((e) => e.id)).toContain(EXAM); // warms the cache
    expect((await examsServer.getExam(EXAM))?.isPublished).toBe(true);
    // What another instance sees: the row changes, but this instance's cache is never cleared.
    await db.update(exam).set({ isPublished: false }).where(eq(exam.id, EXAM));
    expect((await examsServer.listExams()).map((e) => e.id)).not.toContain(EXAM);
    expect((await examsServer.getExam(EXAM))?.isPublished).toBe(false);
    await db.update(exam).set({ isPublished: true }).where(eq(exam.id, EXAM));
    expect((await examsServer.listExams()).map((e) => e.id)).toContain(EXAM);
  });

  test('admin list shows visibility and enrolments', async () => {
    const [c] = await courses.listCoursesForAdmin();
    expect(c).toMatchObject({ id: EXAM, published: true, enrolled: 1 });
    expect(c!.questions).toBeGreaterThan(0);
  });
});

describe('AI interview access', () => {
  test('off by default, admins always on, switchable per learner', async () => {
    expect(await interviews.hasInterviewAccess('l1', 'learner')).toBe(false);
    expect(await interviews.hasInterviewAccess('a1', 'admin')).toBe(true);
    await expect(interviews.startInterview('l1', 'learner', { role: 'frontend', level: 'mid', focus: 'technical', questionTarget: 3 }))
      .rejects.toMatchObject({ code: 'NO_INTERVIEW_ACCESS' });

    await moderation.setInterviewAccess('l1', true);
    expect(await interviews.hasInterviewAccess('l1', 'learner')).toBe(true);
    expect((await moderation.listUsers()).find((u) => u.id === 'l1')?.interviewAccess).toBe(true);
    // A learner with no profile row yet gets one.
    await db.insert(user).values({ id: 'l2', name: 'New Person', email: 'new@example.com' });
    await moderation.setInterviewAccess('l2', true);
    expect(await interviews.hasInterviewAccess('l2', 'learner')).toBe(true);

    await moderation.setInterviewAccess('l1', false);
    expect(await interviews.hasInterviewAccess('l1', 'learner')).toBe(false);
    await expect(moderation.setInterviewAccess('nobody', true)).rejects.toMatchObject({ status: 404 });
  });
});

describe('admin users list: email verification', () => {
  test('shows each account’s status, filters by it, and counts both kinds (guests never listed)', async () => {
    await db.insert(user).values([
      { id: 'v1', name: 'Vera Verified', email: 'vera@example.com', emailVerified: true },
      { id: 'u1', name: 'Uma Unverified', email: 'uma@example.com', emailVerified: false },
      { id: 'g1', name: 'Guest', email: 'temp-x@guest.quizzmonkey.app', emailVerified: false, isAnonymous: true },
    ]);
    const all = await moderation.listUsers();
    expect(all.find((u) => u.id === 'v1')?.emailVerified).toBe(true);
    expect(all.find((u) => u.id === 'u1')?.emailVerified).toBe(false);
    expect(all.some((u) => u.id === 'g1')).toBe(false);

    const unverified = await moderation.listUsers(undefined, 'unverified');
    expect(unverified.every((u) => !u.emailVerified)).toBe(true);
    expect(unverified.map((u) => u.id)).toContain('u1');
    const verified = await moderation.listUsers(undefined, 'verified');
    expect(verified.every((u) => u.emailVerified)).toBe(true);
    expect(verified.map((u) => u.id)).toContain('v1');

    const counts = await moderation.countUsersByEmail();
    expect(counts.all).toBe(all.length);
    expect(counts.verified + counts.unverified).toBe(counts.all);
    expect(counts.verified).toBe(all.filter((u) => u.emailVerified).length);
    // Counts follow the search box but not the email filter.
    expect(await moderation.countUsersByEmail('uma')).toEqual({ all: 1, verified: 0, unverified: 1 });
    expect(await moderation.listUsers('uma', 'verified')).toEqual([]);
    expect(moderation.parseEmailFilter('unverified')).toBe('unverified');
    expect(moderation.parseEmailFilter('nonsense')).toBeUndefined();
  });
});
