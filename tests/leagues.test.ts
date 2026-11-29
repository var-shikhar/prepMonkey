import { beforeAll, describe, expect, test, vi } from 'vitest';

// Weekly leagues: rules, joining, settling a finished week, and the learner's view (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { activityDay, leagueMember, profile, user } = await import('@/db/schema');
const { and, eq } = await import('drizzle-orm');
const L = await import('@/lib/leagues');
const leagues = await import('@/server/leagues');
const { recordActivity } = await import('@/server/activity');
const { evaluateBadges } = await import('@/server/gamification');

const THIS = L.weekStart();
const LAST = L.addDays(THIS, -7);

async function addUser(id: string, opts: { anonymous?: boolean; optIn?: boolean } = {}) {
  await db.insert(user).values({ id, name: `${id} Tester`, email: `${id}@example.com`, isAnonymous: opts.anonymous ?? false });
  await db.insert(profile).values({ userId: id, leaderboardOptIn: opts.optIn ?? true, timezone: 'UTC' });
}
const member = (id: string) => db.select().from(leagueMember).where(and(eq(leagueMember.week, THIS), eq(leagueMember.userId, id))).then((r) => r[0]);
const practise = (id: string, xp = 3) => db.transaction((tx) => recordActivity(tx, id, { xp, items: 1, correct: 1 }, 'UTC'));

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
}, 60_000);

describe('league rules', () => {
  test('zones scale with group size and tier', () => {
    expect(L.zones(30, 1)).toEqual({ promote: 7, demote: 5 });
    expect(L.zones(12, 2)).toEqual({ promote: 3, demote: 2 });
    expect(L.zones(3, 2)).toEqual({ promote: 1, demote: 0 }); // too small to demote anyone
    expect(L.zones(30, 0).demote).toBe(0); // nobody drops out of the first tier
    expect(L.zones(30, L.TOP_TIER).promote).toBe(0); // nowhere to go from the top
  });

  test('outcomes and next tier', () => {
    expect(L.outcomeFor(1, 30, 1, 50)).toBe('promoted');
    expect(L.outcomeFor(8, 30, 1, 50)).toBe('stayed');
    expect(L.outcomeFor(30, 30, 1, 5)).toBe('demoted');
    expect(L.outcomeFor(1, 30, 1, 0)).not.toBe('promoted'); // no XP, no promotion
    expect(L.nextTier(0, 'demoted')).toBe(0);
    expect(L.nextTier(L.TOP_TIER, 'promoted')).toBe(L.TOP_TIER);
  });

  test('weeks run Monday to Monday (UTC)', () => {
    expect(L.weekStart(new Date('2026-11-29T23:00:00Z'))).toBe('2026-11-23'); // Sunday
    expect(L.weekStart(new Date('2026-11-30T00:00:00Z'))).toBe('2026-11-30'); // Monday
  });
});

describe('joining', () => {
  test('first XP of the week puts a learner in a group; guests and opted-out learners stay out', async () => {
    await addUser('newbie');
    await addUser('guest', { anonymous: true });
    await addUser('private', { optIn: false });
    for (const id of ['newbie', 'guest', 'private']) await practise(id);
    expect(await member('newbie')).toMatchObject({ tier: 0, cohort: 0 });
    expect(await member('guest')).toBeUndefined();
    expect(await member('private')).toBeUndefined();
    await practise('newbie'); // more practice the same week changes nothing
    expect((await db.select().from(leagueMember).where(eq(leagueMember.userId, 'newbie'))).length).toBe(1);
  });

  test('a full group spills into the next one', async () => {
    await db.insert(user).values(Array.from({ length: 29 }, (_, i) => ({ id: `f${i}`, name: `F${i}`, email: `f${i}@example.com` })));
    await db.insert(leagueMember).values(Array.from({ length: 29 }, (_, i) => ({ week: THIS, userId: `f${i}`, tier: 0, cohort: 0 })));
    // newbie + 29 = 30: the next learner opens group 1.
    await addUser('late');
    await practise('late');
    expect(await member('late')).toMatchObject({ tier: 0, cohort: 1 });
  });
});

describe('the weekly cycle', () => {
  test('last week is settled on return, and the result sets this week’s tier', async () => {
    // Last week, tier 1 (Branch), a group of 12: zones promote 3, demote 2.
    const ids = Array.from({ length: 12 }, (_, i) => `w${i}`);
    for (const id of ids) await addUser(id);
    await db.insert(leagueMember).values(ids.map((id) => ({ week: LAST, userId: id, tier: 1, cohort: 0 })));
    await db.insert(activityDay).values(ids.map((id, i) => ({ userId: id, day: L.addDays(LAST, 2), xp: 120 - i * 10, items: 5 })));

    await practise('w0'); // top of last week's group
    await practise('w11'); // bottom
    await practise('w5'); // middle
    expect(await member('w0')).toMatchObject({ tier: 2 });
    expect(await member('w11')).toMatchObject({ tier: 0 });
    expect(await member('w5')).toMatchObject({ tier: 1 });

    const settled = await db.select().from(leagueMember).where(eq(leagueMember.week, LAST));
    expect(settled.every((r) => r.outcome && r.rank)).toBe(true);
    expect(settled.find((r) => r.userId === 'w0')).toMatchObject({ rank: 1, xp: 120, outcome: 'promoted' });
    expect(settled.filter((r) => r.outcome === 'promoted')).toHaveLength(3);
    expect(settled.filter((r) => r.outcome === 'demoted')).toHaveLength(2);

    expect((await evaluateBadges('w0')).map((b) => b.id)).toContain('climber');
  });

  test('the league view: zones, names, and last week’s result', async () => {
    const view = await leagues.getMyLeague('w0');
    expect(view.last).toMatchObject({ tier: 1, outcome: 'promoted', rank: 1, size: 12, newTier: 2 });
    expect(view.current).toMatchObject({ week: THIS, tier: 2 });
    expect(view.current!.rows).toEqual([expect.objectContaining({ userId: 'w0', name: 'w0 T.', me: true, rank: 1, zone: 'up' })]);

    expect((await leagues.getMyLeague('private')).current).toBeNull();
  });
});

describe('fail-safe', () => {
  // Runs last: it removes the league table to simulate a missing migration.
  test('a league problem never stops practice from being saved', async () => {
    const { sql } = await import('drizzle-orm');
    await addUser('resilient');
    await db.execute(sql`DROP TABLE league_member`);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(practise('resilient', 5)).resolves.toBeUndefined();
    const [row] = await db.select().from(activityDay).where(eq(activityDay.userId, 'resilient'));
    expect(row).toMatchObject({ items: 1, xp: 5 });
    expect(errors).toHaveBeenCalledWith('[leagues]', expect.anything());
    errors.mockRestore();
  });
});
