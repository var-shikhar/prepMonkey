import { beforeAll, describe, expect, test, vi } from 'vitest';

// Learner analytics and the idle-guest purge, against an in-memory Postgres (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { activityDay, attempt, enrollment, exam, organization, profile, session, user } = await import('@/db/schema');
const learners = await import('@/server/admin/learners');
const guests = await import('@/server/guests');

const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY);
const dayAgo = (d: number) => ago(d).toISOString().slice(0, 10);

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });

  const people: [id: string, joinedDaysAgo: number, activeDaysAgo: number[], anonymous?: boolean][] = [
    ['active', 20, [0, 10]],
    ['one-day', 15, [15]],
    ['lapsing', 40, [40, 12]],
    ['churned', 90, [90, 60]],
    ['new', 2, []],
    ['never', 20, []],
    ['guest-fresh', 0, [0], true],
    ['guest-idle', 10, [10], true],
    ['guest-team', 10, [10], true],
  ];
  for (const [id, joined, active, isAnonymous] of people) {
    await db.insert(user).values({ id, name: id, email: `${id}@example.com`, isAnonymous: isAnonymous ?? false, createdAt: ago(joined) });
    for (const d of active) await db.insert(activityDay).values({ userId: id, day: dayAgo(d), items: 5 });
    const lastUse = active.length ? Math.min(...active) : joined;
    await db.insert(session).values({ id: `s-${id}`, token: `t-${id}`, userId: id, expiresAt: new Date(Date.now() + DAY), createdAt: ago(lastUse), updatedAt: ago(lastUse) });
  }
  await db.insert(profile).values([{ userId: 'never', onboardedAt: ago(20), primaryExamId: 'aaa' }, { userId: 'active', onboardedAt: ago(20), primaryExamId: 'aaa' }]);
  await db.insert(organization).values({ name: 'Team', inviteCode: 'ABC123', createdBy: 'guest-team' });

  await db.insert(exam).values([
    { id: 'aaa', code: 'AAA', title: 'Exam A', config: {} as never, sortOrder: 1 },
    { id: 'bbb', code: 'BBB', title: 'Exam B', config: {} as never, sortOrder: 2 },
  ]);
  await db.insert(enrollment).values([
    { userId: 'active', examId: 'aaa' }, { userId: 'one-day', examId: 'aaa' }, { userId: 'one-day', examId: 'bbb' },
    { userId: 'guest-fresh', examId: 'aaa' },
  ]);
  await db.insert(attempt).values([
    { userId: 'active', examId: 'aaa', kind: 'full', seed: 1, itemIds: ['q1', 'q2'], optionOrder: {}, status: 'submitted', scaled: 800, passed: true },
    { userId: 'active', examId: 'aaa', kind: 'practice', seed: 2, itemIds: ['q1'], optionOrder: {} },
    { userId: 'guest-fresh', examId: 'aaa', kind: 'full', seed: 3, itemIds: ['q1'], optionOrder: {}, status: 'submitted', scaled: 300, passed: false },
  ]);
}, 60_000);

describe('learner analytics', () => {
  test('puts each registered learner in the right segment and leaves guests out', async () => {
    const { rows, total } = await learners.listLearners({});
    expect(total).toBe(6);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.segment]))).toEqual({
      active: 'active', 'one-day': 'one-day', lapsing: 'lapsing', churned: 'churned', new: 'new', never: 'never',
    });
    expect(rows[0]!.id).toBe('active'); // sorted by last active
    expect(rows.find((r) => r.id === 'one-day')!.courses).toEqual(['AAA', 'BBB']);
  });

  test('filters by segment, course and search', async () => {
    expect((await learners.listLearners({ segment: 'churned' })).rows.map((r) => r.id)).toEqual(['churned']);
    expect((await learners.listLearners({ exam: 'bbb' })).rows.map((r) => r.id)).toEqual(['one-day']);
    expect((await learners.listLearners({ q: 'LAPS' })).rows.map((r) => r.id)).toEqual(['lapsing']);
  });

  test('overview totals, funnel, daily series and courses', async () => {
    const o = await learners.getLearnerOverview();
    expect(o.registered).toBe(6);
    expect(o.new7).toBe(1);
    expect(o.activeToday).toBe(1);
    expect(o.active7).toBe(1);
    expect(o.active30).toBe(3); // active, one-day, lapsing
    expect(o.segments).toEqual({ active: 1, new: 1, 'one-day': 1, lapsing: 1, churned: 1, never: 1 });
    expect(Object.fromEntries(o.funnel.map((f) => [f.key, f.n]))).toEqual({
      signed: 6, onboarded: 2, enrolled: 2, practised: 4, finished: 1, returned: 3, active: 1,
    });
    expect(o.daily).toHaveLength(30);
    expect(o.daily.at(-1)).toEqual({ day: dayAgo(0), active: 1, signups: 0 });
    expect(o.guests.total).toBe(3);
    expect(o.guests.idle).toBe(1);

    const courses = await learners.getCourseStats();
    const a = courses.find((c) => c.examId === 'aaa')!;
    expect(a).toMatchObject({ enrolled: 2, primary: 2, started: 1, active7: 1, attempts30: 2, finished30: 1, avgScore: 800, passRate: 100 });
    expect(courses.find((c) => c.examId === 'bbb')).toMatchObject({ enrolled: 1, started: 0, avgScore: null });
    for (const c of await learners.getCohorts()) expect(c.retained).toHaveLength(5);
  });

  test('learner detail lists courses and recent attempts', async () => {
    const d = (await learners.getLearnerDetail('active'))!;
    expect(d.user).toMatchObject({ segment: 'active', activeDays: 2 });
    expect(d.courses).toEqual([expect.objectContaining({ code: 'AAA', attempts: 2, finished: 1, best: 800 })]);
    expect(d.recent).toHaveLength(2);
    expect(await learners.getLearnerDetail('guest-fresh')).toBeNull();
  });
});

describe('learner performance', () => {
  test('ranks a learner against others and tiers each attempt', async () => {
    const config = { scale: { min: 100, max: 1000, passing: 700 }, skills: [{ id: 'sk1', name: 'Skill one' }] };
    await db.insert(exam).values({ id: 'ccc', code: 'CCC', title: 'Exam C', config: config as never });
    const mk = (userId: string, scaled: number, daysAgo: number) => ({
      userId, examId: 'ccc', kind: 'full' as const, seed: 1, itemIds: ['q'], optionOrder: {}, status: 'submitted' as const,
      scaled, passed: scaled >= 700, finishedAt: ago(daysAgo), summary: { correctCount: 8, itemCount: 10, durationMs: 600_000 } as never,
    });
    // Lapsing: 500 then 900. Others' bests: 600 (churned), 800 (never). A guest's 1000 is ignored.
    await db.insert(attempt).values([mk('lapsing', 500, 20), mk('lapsing', 900, 12), mk('churned', 600, 60), mk('never', 800, 19), mk('guest-team', 1000, 10)]);

    const p = await learners.getLearnerPerformance('lapsing');
    const c = p.courses.find((x) => x.examId === 'ccc')!;
    expect(c).toMatchObject({ best: 900, average: 700, latest: 900, passRate: 50, passing: 700 });
    expect(c.standing).toMatchObject({ rank: 1, of: 3, percentile: 100, tier: 'top' });
    // All four registered attempts: 500, 600, 800, 900 -> 500 is the lowest, 900 the highest.
    expect(c.attempts.map((a) => [a.scaled, a.tier])).toEqual([[500, 'bottom'], [900, 'top']]);
    expect(c.attempts[0]).toMatchObject({ correct: 8, items: 10, durationMs: 600_000 });

    const other = (await learners.getLearnerPerformance('churned')).courses.find((x) => x.examId === 'ccc')!;
    expect(other.standing).toMatchObject({ rank: 3, of: 3, tier: 'bottom' });
    expect(learners.tierFor(50)).toBe('middle');
  });
});

describe('purgeIdleGuests', () => {
  test('deletes only idle guests without a team, with their data', async () => {
    expect(await guests.purgeIdleGuests()).toBe(1);
    const left = (await db.select({ id: user.id }).from(user)).map((u) => u.id);
    expect(left).not.toContain('guest-idle');
    expect(left).toEqual(expect.arrayContaining(['guest-fresh', 'guest-team', 'never', 'churned']));
    const orphans = await db.select().from(activityDay).then((r) => r.filter((a) => a.userId === 'guest-idle'));
    expect(orphans).toHaveLength(0);
    expect(await guests.purgeIdleGuests()).toBe(0);
  });
});
