import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { QUEST_DAYS, questSteps, type QuestFacts } from '@/lib/quest';
import { getStreak } from './profile';

export async function questFacts(userId: string): Promise<QuestFacts & { joinedDaysAgo: number }> {
  const [res, streak] = await Promise.all([
    db.execute<{ diagnostic: boolean; answered: number; daily: number; mocks: number; joined_days: number }>(sql`
      SELECT
        EXISTS (SELECT 1 FROM attempt WHERE user_id = ${userId} AND kind = 'diagnostic' AND status = 'submitted') AS diagnostic,
        (SELECT coalesce(sum(items), 0)::int FROM activity_day WHERE user_id = ${userId}) AS answered,
        (SELECT count(*)::int FROM daily_answer WHERE user_id = ${userId}) AS daily,
        (SELECT count(*)::int FROM attempt WHERE user_id = ${userId} AND kind IN ('full', 'quick') AND status = 'submitted') AS mocks,
        (SELECT floor(extract(epoch FROM now() - created_at) / 86400)::int FROM "user" WHERE id = ${userId}) AS joined_days`),
    getStreak(userId),
  ]);
  const r = res.rows[0]!;
  return {
    diagnostic: r.diagnostic, answered: r.answered, dailyAnswers: r.daily, mocks: r.mocks,
    bestStreak: Math.max(streak.best, streak.current), joinedDaysAgo: r.joined_days ?? 0,
  };
}

/** The checklist for the dashboard, or null once it's done or the learner is past their first weeks. */
export async function getFirstWeekQuest(userId: string) {
  const facts = await questFacts(userId);
  const steps = questSteps(facts);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length || facts.joinedDaysAgo > QUEST_DAYS) return null;
  return { steps, done, total: steps.length };
}
