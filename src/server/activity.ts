import 'server-only';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import type { DB, Tx } from '@/db';
import { activityDay, profile, streakFreeze } from '@/db/schema';
import { computeStreak, dayKey, FREEZE_EVERY, MAX_FREEZES, missedDays } from '@/lib/streak';
import { ensureLeagueMember } from './leagues';

type Executor = DB | Tx;

// XP rewards effort first, accuracy second, finishing third.
export const XP = { answered: 1, correct: 2, finishedMock: 15, passedMock: 25 } as const;

export async function recordActivity(
  tx: Executor,
  userId: string,
  delta: { xp: number; items?: number; correct?: number; minutes?: number },
  timeZone = 'UTC',
) {
  const day = dayKey(new Date(), timeZone);
  const items = delta.items ?? 0;
  const correct = delta.correct ?? 0;
  const minutes = Math.round(delta.minutes ?? 0);
  const [row] = await tx.insert(activityDay).values({ userId, day, xp: delta.xp, items, correct, minutes }).onConflictDoUpdate({
    target: [activityDay.userId, activityDay.day],
    set: {
      xp: sql`${activityDay.xp} + ${delta.xp}`,
      items: sql`${activityDay.items} + ${items}`,
      correct: sql`${activityDay.correct} + ${correct}`,
      minutes: sql`${activityDay.minutes} + ${minutes}`,
    },
  }).returning({ firstToday: sql<boolean>`(xmax = 0)` });
  // Freezes are settled once a day, on the first practice.
  if (row?.firstToday && items > 0) await settleFreezes(tx, userId, day);
  // The first XP of the day also makes sure the learner is in this week's league. It runs in its
  // own savepoint: a league problem is logged and never stops an answer from being saved.
  if (row?.firstToday && delta.xp > 0) {
    await tx.transaction((sp) => ensureLeagueMember(sp, userId)).catch((err) => console.error('[leagues]', err));
  }
  if (delta.xp) {
    await tx.insert(profile).values({ userId, xp: delta.xp }).onConflictDoUpdate({
      target: profile.userId,
      set: { xp: sql`${profile.xp} + ${delta.xp}` },
    });
  }
}

/**
 * On the first practice of a day: spend held freezes on the days missed since the streak
 * last moved (only if they cover the whole gap), then earn one for every FREEZE_EVERY days
 * of streak, up to MAX_FREEZES. Returns what happened, for a toast.
 */
export async function settleFreezes(tx: Executor, userId: string, today: string) {
  const [[prof], recent, frozen] = await Promise.all([
    tx.select({ freezes: profile.streakFreezes }).from(profile).where(eq(profile.userId, userId)).limit(1),
    tx.select({ day: activityDay.day }).from(activityDay)
      .where(and(eq(activityDay.userId, userId), sql`${activityDay.items} > 0`)).orderBy(desc(activityDay.day)).limit(400),
    tx.select({ day: streakFreeze.day }).from(streakFreeze).where(and(eq(streakFreeze.userId, userId), lt(streakFreeze.day, today))),
  ]);
  let freezes = prof?.freezes ?? 0;
  const days = recent.map((r) => r.day);
  const frozenDays = frozen.map((r) => r.day);
  const lastBefore = [...days.filter((d) => d < today), ...frozenDays].sort().at(-1) ?? null;

  let used = 0;
  const gap = missedDays(lastBefore, today);
  if (gap.length > 0 && gap.length <= freezes) {
    await tx.insert(streakFreeze).values(gap.map((d) => ({ userId, day: d }))).onConflictDoNothing();
    frozenDays.push(...gap);
    freezes -= gap.length;
    used = gap.length;
  }

  const { current } = computeStreak(days, today, { frozen: frozenDays });
  const earned = current > 0 && current % FREEZE_EVERY === 0 && freezes < MAX_FREEZES;
  if (earned) freezes += 1;
  if (used || earned) {
    await tx.insert(profile).values({ userId, streakFreezes: freezes })
      .onConflictDoUpdate({ target: profile.userId, set: { streakFreezes: freezes } });
  }
  return { used, earned, freezes };
}
