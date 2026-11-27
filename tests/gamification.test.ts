import { beforeAll, describe, expect, test, vi } from 'vitest';

// Streak freezes, question of the day and leaderboards against an in-memory Postgres (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { activityDay, attempt, exam, profile, question, streakFreeze, user } = await import('@/db/schema');
const { eq } = await import('drizzle-orm');
const { loadExamBundle } = await import('@/lib/content/load');
const { recordActivity } = await import('@/server/activity');
const { getStreak } = await import('@/server/profile');
const daily = await import('@/server/daily');
const board = await import('@/server/leaderboard');
const { questFacts } = await import('@/server/quest');
const { evaluateBadges } = await import('@/server/gamification');

const DAY = 86_400_000;
const dayAgo = (d: number) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
const EXAM = 'js-essentials';

async function addUser(id: string, opts: { anonymous?: boolean; freezes?: number; optIn?: boolean } = {}) {
  await db.insert(user).values({ id, name: `${id} Tester`, email: `${id}@example.com`, isAnonymous: opts.anonymous ?? false });
  await db.insert(profile).values({ userId: id, streakFreezes: opts.freezes ?? 0, leaderboardOptIn: opts.optIn ?? true, timezone: 'UTC' });
}
const practise = (userId: string, ...daysAgo: number[]) =>
  db.insert(activityDay).values(daysAgo.map((d) => ({ userId, day: dayAgo(d), items: 5, xp: 5 })));
const today = (userId: string) => db.transaction((tx) => recordActivity(tx, userId, { xp: 3, items: 1, correct: 1 }, 'UTC'));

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
}, 60_000);

describe('streak freezes', () => {
  test('held freezes cover a missed gap when the learner comes back', async () => {
    await addUser('frosty', { freezes: 2 });
    await practise('frosty', 4, 3); // missed 2 and 1 days ago
    const before = await getStreak('frosty');
    expect(before).toMatchObject({ current: 2, pending: 2, freezes: 2 }); // shown as safe, not yet spent
    await today('frosty');
    const frozen = (await db.select().from(streakFreeze).where(eq(streakFreeze.userId, 'frosty'))).map((r) => r.day).sort();
    expect(frozen).toEqual([dayAgo(2), dayAgo(1)]);
    expect(await getStreak('frosty')).toMatchObject({ current: 3, pending: 0, freezes: 0 });
    expect((await evaluateBadges('frosty')).map((b) => b.id)).toContain('ice-cold');
  });

  test('a gap bigger than the freezes held is not covered', async () => {
    await addUser('melted', { freezes: 1 });
    await practise('melted', 4, 3);
    expect((await getStreak('melted')).current).toBe(0);
    await today('melted');
    expect(await db.select().from(streakFreeze).where(eq(streakFreeze.userId, 'melted'))).toHaveLength(0);
    expect(await getStreak('melted')).toMatchObject({ current: 1, freezes: 1 });
  });

  test('a 7-day streak earns a freeze, once a day, up to the cap', async () => {
    await addUser('earner');
    await practise('earner', 6, 5, 4, 3, 2, 1);
    await today('earner');
    await today('earner'); // second practice the same day earns nothing more
    expect((await getStreak('earner'))).toMatchObject({ current: 7, freezes: 1 });
  });
});

describe('question of the day', () => {
  test('everyone gets the same question; one answer a day; stats and XP follow', async () => {
    await addUser('amy');
    await addUser('ben');
    const a = (await daily.getDaily('amy', EXAM))!;
    const b = (await daily.getDaily('ben', EXAM))!;
    expect(a.question.id).toBe(b.question.id);
    expect(['single', 'multi', 'truefalse']).toContain(a.question.type);
    expect(a.result).toBeNull();
    expect(JSON.stringify(a.question)).not.toMatch(/"correct"|explanation/); // no key before answering

    const [qRow] = await db.select().from(question).where(eq(question.id, a.question.id));
    const right = qRow!.options.filter((o) => o.correct).map((o) => o.id);
    const wrong = [qRow!.options.find((o) => !o.correct)!.id];

    const ra = await daily.answerDaily('amy', EXAM, right);
    expect(ra.result).toMatchObject({ correct: true, stats: { answered: 1, percentCorrect: 100 } });
    expect(ra.result!.revealed.explanation.length).toBeGreaterThan(0);
    expect(ra.run).toBe(1);
    const rb = await daily.answerDaily('ben', EXAM, wrong);
    expect(rb.result).toMatchObject({ correct: false, stats: { answered: 2, percentCorrect: 50 } });

    await expect(daily.answerDaily('amy', EXAM, right)).rejects.toThrow(/already answered/);
    await expect(daily.answerDaily('amy', EXAM, ['Z'])).rejects.toThrow(/Pick an answer/);

    const [act] = await db.select().from(activityDay).where(eq(activityDay.userId, 'amy'));
    expect(act).toMatchObject({ items: 1, correct: 1, xp: 1 + 2 + daily.DAILY_BONUS });
    expect((await questFacts('amy')).dailyAnswers).toBe(1);
  });
});

describe('leaderboard', () => {
  test('best full mock per learner, this week or all time, with tiers', async () => {
    const mk = (userId: string, scaled: number, daysAgo: number, extra: Partial<typeof attempt.$inferInsert> = {}) => ({
      userId, examId: EXAM, kind: 'full' as const, seed: 1, itemIds: ['q'], optionOrder: {}, status: 'submitted' as const,
      scaled, passed: scaled >= 70, finishedAt: new Date(Date.now() - daysAgo * DAY), summary: { durationMs: 600_000 } as never, ...extra,
    });
    for (const id of ['p1', 'p2', 'p3', 'p4', 'shy', 'cheat']) await addUser(id, { optIn: id !== 'shy' });
    await addUser('ghost', { anonymous: true });
    await db.insert(attempt).values([
      mk('p1', 85, 0), mk('p1', 60, 0), // best counts
      mk('p2', 95, 40), // only all-time
      mk('p3', 85, 0, { summary: { durationMs: 300_000 } as never }), // ties p1, faster
      mk('p4', 40, 0),
      mk('shy', 99, 0), // opted out
      mk('ghost', 100, 0), // guest
      mk('cheat', 98, 0, { integrity: { blurs: 30, fullscreenExits: 0, events: [] } }), // too many tab switches
      mk('p4', 100, 0, { kind: 'quick' }), // quick mocks don't count
    ]);
    // Monday-based weeks: whether "40 days ago" is this week is never true; "0 days ago" always is.
    const week = (await board.getLeaderboard(EXAM, 'week', 'p4', 2))!;
    expect(week.participants).toBe(3);
    expect(week.top.map((r) => [r.userId, r.scaled, r.rank])).toEqual([['p3', 85, 1], ['p1', 85, 2]]);
    expect(week.me).toMatchObject({ userId: 'p4', rank: 3, tier: 'bronze', me: true }); // pinned outside the top 2
    expect(week.top[0]!.name).toBe('p3 T.');

    const all = (await board.getLeaderboard(EXAM, 'all', null))!;
    expect(all.top.map((r) => r.userId)).toEqual(['p2', 'p3', 'p1', 'p4']);
    // js-essentials: pass 70 of 100 -> silver 70–79, gold 80–89, platinum 90+
    expect(all.top.map((r) => r.tier)).toEqual(['platinum', 'gold', 'gold', 'bronze']);

    expect(await board.getMyRanks(EXAM, 'p1')).toMatchObject({ week: { rank: 2, of: 3 }, all: { rank: 3, of: 4, tier: 'gold' } });
    expect((await board.leaderboardExams('p1')).map((e) => e.id)).toContain(EXAM);
  });
});

describe('global leaderboard', () => {
  test('ranks by XP across exams, this week or all time, with levels', async () => {
    const { levelForXp } = await import('@/lib/leaderboard');
    for (const [id, total] of [['g-old', 5000], ['g-new', 120], ['g-busy', 600]] as const) {
      await addUser(id);
      await db.update(profile).set({ xp: total }).where(eq(profile.userId, id));
    }
    // This week: g-new 120 XP, g-busy 40 XP; g-old earned all of theirs long ago.
    await db.insert(activityDay).values([
      { userId: 'g-new', day: dayAgo(0), items: 40, xp: 120 },
      { userId: 'g-busy', day: dayAgo(0), items: 10, xp: 40 },
      { userId: 'g-old', day: dayAgo(60), items: 999, xp: 5000 },
    ]);
    const week = await board.getGlobalLeaderboard('week', 'g-old');
    const order = week.top.map((r) => r.userId);
    expect(order.indexOf('g-new')).toBeLessThan(order.indexOf('g-busy'));
    expect(order).not.toContain('g-old');
    expect(week.me).toBeNull();

    const all = await board.getGlobalLeaderboard('all', 'g-busy', 1);
    expect(all.top).toHaveLength(1);
    expect(all.top[0]).toMatchObject({ userId: 'g-old', xp: 5000, rank: 1 });
    expect(all.me).toMatchObject({ userId: 'g-busy', xp: 600, me: true });
    expect(all.me!.rank).toBeGreaterThan(1);
    // opted-out and guest learners never appear
    expect([...all.top, all.me].map((r) => r?.userId)).not.toContain('shy');
    expect((await board.getGlobalLeaderboard('all', null, 500)).top.map((r) => r.userId)).not.toEqual(expect.arrayContaining(['shy', 'ghost']));

    expect(levelForXp(0).label).toBe('Novice');
    expect(levelForXp(600).label).toBe('Practitioner');
    expect(levelForXp(5000).label).toBe('Master');
  });
});
