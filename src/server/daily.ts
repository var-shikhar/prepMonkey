import 'server-only';
// Question of the day: one published question per exam per UTC day, the same for everyone.
// Answering it counts as practice (XP, streak) and shows how everyone else did today.

import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { dailyAnswer, exam, question } from '@/db/schema';
import { isCorrect } from '@/lib/engine/scoring';
import { toPublicQuestion, toRevealedQuestion, type PublicQuestion, type RevealedQuestion } from '@/lib/engine/sanitize';
import { recordActivity, XP } from './activity';
import { AppError, notFound } from './errors';
import { rowToQuestion } from './exams';
import { evaluateBadges } from './gamification';
import { getOrCreateProfile } from './profile';

/** Extra XP for the day's question, on top of the usual answer XP. */
export const DAILY_BONUS = 5;
/** Types that fit a small card; ordering, matching and fill-ins stay in the full player. */
const DAILY_TYPES = ['single', 'multi', 'truefalse'] as const;

export const utcDay = (at = new Date()) => at.toISOString().slice(0, 10);

/** Deterministic pick: the same question for everyone on an exam for a given day. */
async function pickQuestion(examId: string, day: string) {
  const [row] = await db.select().from(question)
    .where(and(
      eq(question.examId, examId), eq(question.status, 'published'), eq(question.pool, 'bank'),
      sql`${question.type} IN ('single', 'multi', 'truefalse')`, sql`${question.caseId} IS NULL`,
    ))
    .orderBy(sql`md5(${question.id} || ${day})`)
    .limit(1);
  return row ? rowToQuestion(row) : null;
}

async function todaysStats(examId: string, day: string) {
  const [row] = await db.select({ n: sql<number>`count(*)::int`, correct: sql<number>`count(*) FILTER (WHERE ${dailyAnswer.correct})::int` })
    .from(dailyAnswer).where(and(eq(dailyAnswer.examId, examId), eq(dailyAnswer.day, day)));
  const n = row?.n ?? 0;
  return { answered: n, percentCorrect: n ? Math.round((100 * (row?.correct ?? 0)) / n) : null };
}

export interface DailyState {
  examId: string;
  examCode: string;
  day: string;
  question: PublicQuestion;
  /** set once answered today */
  result: null | { selected: string[]; correct: boolean; revealed: RevealedQuestion; stats: { answered: number; percentCorrect: number | null } };
  /** days in a row this learner has answered this exam's daily question */
  run: number;
}

export async function getDaily(userId: string, examId: string): Promise<DailyState | null> {
  const day = utcDay();
  const [[ex], q, [mine], run] = await Promise.all([
    db.select({ code: exam.code }).from(exam).where(and(eq(exam.id, examId), eq(exam.isPublished, true))).limit(1),
    pickQuestion(examId, day),
    db.select().from(dailyAnswer).where(and(eq(dailyAnswer.userId, userId), eq(dailyAnswer.examId, examId), eq(dailyAnswer.day, day))).limit(1),
    dailyRun(userId, examId, day),
  ]);
  if (!ex || !q) return null;
  // If the bank changed after they answered, show what they actually answered.
  const answeredQ = mine && mine.questionId !== q.id ? await questionById(mine.questionId) : q;
  return {
    examId, examCode: ex.code, day,
    question: toPublicQuestion(answeredQ ?? q),
    result: mine && answeredQ ? { selected: mine.selected, correct: mine.correct, revealed: toRevealedQuestion(answeredQ), stats: await todaysStats(examId, day) } : null,
    run,
  };
}

async function questionById(id: string) {
  const [row] = await db.select().from(question).where(eq(question.id, id)).limit(1);
  return row ? rowToQuestion(row) : null;
}

/** Consecutive days, ending today or yesterday, with an answered daily question for this exam. */
async function dailyRun(userId: string, examId: string, today: string) {
  const res = await db.execute<{ run: number }>(sql`
    WITH d AS (SELECT day FROM ${dailyAnswer} WHERE user_id = ${userId} AND exam_id = ${examId} AND day >= ${today}::date - 400),
    g AS (SELECT day, day - (row_number() OVER (ORDER BY day))::int AS grp FROM d)
    SELECT count(*)::int AS run FROM g
    WHERE grp = (SELECT grp FROM g WHERE day = (SELECT max(day) FROM d))
      AND (SELECT max(day) FROM d) >= ${today}::date - 1`);
  return res.rows[0]?.run ?? 0;
}

export async function answerDaily(userId: string, examId: string, selected: string[]) {
  const day = utcDay();
  const q = await pickQuestion(examId, day);
  if (!q) throw notFound('Today’s question');
  if (!DAILY_TYPES.includes(q.type as (typeof DAILY_TYPES)[number])) throw new AppError('That question cannot be answered here.');
  const valid = new Set(q.options.map((o) => o.id));
  if (!selected.length || selected.some((id) => !valid.has(id))) throw new AppError('Pick an answer first.');

  const correct = isCorrect(q, selected);
  const prof = await getOrCreateProfile(userId);
  await db.transaction(async (tx) => {
    const inserted = await tx.insert(dailyAnswer).values({ userId, examId, day, questionId: q.id, selected, correct })
      .onConflictDoNothing().returning({ day: dailyAnswer.day });
    if (!inserted.length) throw new AppError('You have already answered today’s question. Come back tomorrow!', 409);
    await recordActivity(tx, userId, { xp: XP.answered + (correct ? XP.correct : 0) + DAILY_BONUS, items: 1, correct: correct ? 1 : 0 }, prof.timezone);
  });
  const badges = await evaluateBadges(userId).catch(() => []);
  const state = await getDaily(userId, examId);
  return { ...state!, badges };
}

/** The exam to feature: the learner's main exam, else the most recently practised one. */
export async function dailyExamFor(userId: string): Promise<string | null> {
  const res = await db.execute<{ exam_id: string | null }>(sql`
    SELECT coalesce(
      (SELECT p.primary_exam_id FROM profile p JOIN exam x ON x.id = p.primary_exam_id AND x.is_published WHERE p.user_id = ${userId}),
      (SELECT a.exam_id FROM attempt a JOIN exam x ON x.id = a.exam_id AND x.is_published WHERE a.user_id = ${userId} ORDER BY a.started_at DESC LIMIT 1)
    ) AS exam_id`);
  return res.rows[0]?.exam_id ?? null;
}
