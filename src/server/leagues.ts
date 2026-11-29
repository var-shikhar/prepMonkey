import 'server-only';
// Weekly leagues: joining, settling a finished week, and reading a learner's group.
// Rules live in src/lib/leagues.ts. Weeks are Monday-to-Monday UTC; XP comes from activity_day.

import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { DB, Tx } from '@/db';
import { db } from '@/db';
import { leagueMember, profile, user } from '@/db/schema';
import { firstNameInitial } from '@/lib/leaderboard';
import { addDays, COHORT_SIZE, nextTier, outcomeFor, weekStart, zones, type Outcome } from '@/lib/leagues';

type Executor = DB | Tx;

/** XP each member of a group earned during `week`. */
async function cohortXp(ex: Executor, week: string, tier: number, cohort: number) {
  const res = await ex.execute<{ user_id: string; name: string; xp: number; joined_at: string; opted_in: boolean }>(sql`
    SELECT m.user_id, u.name, coalesce(p.leaderboard_opt_in, true) AS opted_in,
      to_char(m.joined_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS joined_at,
      (SELECT coalesce(sum(a.xp), 0)::int FROM activity_day a
        WHERE a.user_id = m.user_id AND a.day >= ${week}::date AND a.day < ${addDays(week, 7)}::date) AS xp
    FROM league_member m JOIN "user" u ON u.id = m.user_id LEFT JOIN profile p ON p.user_id = m.user_id
    WHERE m.week = ${week}::date AND m.tier = ${tier} AND m.cohort = ${cohort}`);
  // Most XP first; ties go to whoever joined the week first.
  return res.rows.sort((a, b) => b.xp - a.xp || a.joined_at.localeCompare(b.joined_at));
}

/** Records final ranks and outcomes for one group of a finished week (idempotent). */
export async function settleCohort(ex: Executor, week: string, tier: number, cohort: number) {
  if (week >= weekStart()) return; // still running
  const rows = await cohortXp(ex, week, tier, cohort);
  for (const [i, r] of rows.entries()) {
    await ex.update(leagueMember)
      .set({ rank: i + 1, xp: r.xp, outcome: outcomeFor(i + 1, rows.length, tier, r.xp) })
      .where(and(eq(leagueMember.week, week), eq(leagueMember.userId, r.user_id), isNull(leagueMember.outcome)));
  }
}

/** The learner's most recent finished week, settled if it wasn't yet. */
async function lastFinished(ex: Executor, userId: string, before: string) {
  const [prev] = await ex.select().from(leagueMember)
    .where(and(eq(leagueMember.userId, userId), lt(leagueMember.week, before)))
    .orderBy(desc(leagueMember.week)).limit(1);
  if (!prev) return null;
  if (!prev.outcome) {
    await settleCohort(ex, prev.week, prev.tier, prev.cohort);
    const [again] = await ex.select().from(leagueMember).where(and(eq(leagueMember.week, prev.week), eq(leagueMember.userId, userId))).limit(1);
    return again ?? prev;
  }
  return prev;
}

/**
 * Puts a registered, opted-in learner into this week's league (called on the first practice
 * of a day). Their tier follows last week's result; the group is the first one at that tier
 * with room.
 */
export async function ensureLeagueMember(ex: Executor, userId: string) {
  const week = weekStart();
  const [existing] = await ex.select({ week: leagueMember.week }).from(leagueMember)
    .where(and(eq(leagueMember.week, week), eq(leagueMember.userId, userId))).limit(1);
  if (existing) return;
  const [who] = await ex.select({ anon: user.isAnonymous, optIn: profile.leaderboardOptIn })
    .from(user).leftJoin(profile, eq(profile.userId, user.id)).where(eq(user.id, userId)).limit(1);
  if (!who || who.anon || who.optIn === false) return;

  const prev = await lastFinished(ex, userId, week);
  const tier = prev ? nextTier(prev.tier, prev.outcome) : 0;
  const [{ n }] = await ex.select({ n: sql<number>`count(*)::int` }).from(leagueMember)
    .where(and(eq(leagueMember.week, week), eq(leagueMember.tier, tier)));
  await ex.insert(leagueMember).values({ week, userId, tier, cohort: Math.floor(n / COHORT_SIZE) }).onConflictDoNothing();
}

export interface LeagueRow { rank: number; userId: string; name: string; xp: number; me: boolean; zone: 'up' | 'down' | null }

export interface LeagueView {
  week: string;
  tier: number;
  rows: LeagueRow[];
  promote: number;
  demote: number;
  /** last week's result, if the learner took part */
  last: { tier: number; outcome: Outcome; rank: number; size: number; newTier: number } | null;
}

/** The learner's group this week, plus last week's result. Null when they haven't joined yet. */
export async function getMyLeague(userId: string): Promise<{ current: LeagueView | null; last: LeagueView['last'] }> {
  const week = weekStart();
  const prev = await lastFinished(db, userId, week);
  let last: LeagueView['last'] = null;
  if (prev?.outcome && prev.rank && prev.week === addDays(week, -7)) {
    const [{ size }] = await db.select({ size: sql<number>`count(*)::int` }).from(leagueMember)
      .where(and(eq(leagueMember.week, prev.week), eq(leagueMember.tier, prev.tier), eq(leagueMember.cohort, prev.cohort)));
    last = { tier: prev.tier, outcome: prev.outcome, rank: prev.rank, size, newTier: nextTier(prev.tier, prev.outcome) };
  }

  const [me] = await db.select().from(leagueMember).where(and(eq(leagueMember.week, week), eq(leagueMember.userId, userId))).limit(1);
  if (!me) return { current: null, last };
  // Learners who opted out after joining still count for the zones but aren't named.
  const rows = await cohortXp(db, week, me.tier, me.cohort);
  const z = zones(rows.length, me.tier);
  return {
    last,
    current: {
      week, tier: me.tier, promote: z.promote, demote: z.demote, last,
      rows: rows.map((r, i): LeagueRow => ({
        rank: i + 1, userId: r.user_id, me: r.user_id === userId, xp: r.xp,
        name: r.opted_in || r.user_id === userId ? firstNameInitial(r.name) : 'A learner',
        zone: i < z.promote && r.xp > 0 ? 'up' : z.demote && i >= rows.length - z.demote ? 'down' : null,
      })),
    },
  };
}
