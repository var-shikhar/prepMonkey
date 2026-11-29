import { beforeAll, describe, expect, test, vi } from 'vitest';

// The pricing survey: who may answer, validation, updates, and the totals (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { activityDay, profile, surveyResponse, user } = await import('@/db/schema');
const { pricingSurveySchema } = await import('@/lib/pricing-survey');
const surveys = await import('@/server/surveys');
const { markSeen } = await import('@/server/announcements');

const DAY = 86_400_000;
const dayAgo = (d: number) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
async function addUser(id: string, days: number, anonymous = false) {
  await db.insert(user).values({ id, name: id, email: `${id}@example.com`, isAnonymous: anonymous });
  await db.insert(profile).values({ userId: id });
  for (let d = 0; d < days; d++) await db.insert(activityDay).values({ userId: id, day: dayAgo(d), items: 4, xp: 12 });
}
const answer = (a: Record<string, unknown>) => pricingSurveySchema.parse({ willing: 'yes', currency: 'INR', price: 199, features: [], ...a });

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  await addUser('regular', 4);
  await addUser('newbie', 2);
  await addUser('guest', 9, true);
  for (const [i, d] of [5, 3, 6, 3].entries()) await addUser(`r${i}`, d);
}, 60_000);

describe('pricing survey', () => {
  test('only listed prices are accepted', () => {
    expect(pricingSurveySchema.safeParse({ willing: 'yes', currency: 'INR', price: 150 }).success).toBe(false);
    expect(pricingSurveySchema.safeParse({ willing: 'yes', currency: 'USD', price: 8 }).success).toBe(true);
    expect(pricingSurveySchema.safeParse({ willing: 'perhaps', currency: 'USD', price: 8 }).success).toBe(false);
  });

  test('only learners with a few days of practice are asked, and only until they answer or dismiss', async () => {
    expect(await surveys.shouldAskPricingSurvey('regular')).toBe(true);
    expect(await surveys.shouldAskPricingSurvey('newbie')).toBe(false); // 2 of 3 days
    expect(await surveys.shouldAskPricingSurvey('guest')).toBe(false);
    await expect(surveys.submitPricingSurvey('newbie', answer({}))).rejects.toThrow(/after 3 days/);
    await expect(surveys.submitPricingSurvey('guest', answer({}))).rejects.toThrow(/free account/);

    await surveys.submitPricingSurvey('regular', answer({ comment: 'Cheaper yearly please' }));
    expect(await surveys.shouldAskPricingSurvey('regular')).toBe(false);
    await surveys.submitPricingSurvey('regular', answer({ price: 299, features: ['ai-interviews'] })); // an update, not a second response
    expect(await db.select().from(surveyResponse)).toHaveLength(1);
    expect(await surveys.myPricingAnswers('regular')).toMatchObject({ price: 299, features: ['ai-interviews'] });

    await markSeen('r0', 'pricing-survey-2026-dismissed');
    expect(await surveys.shouldAskPricingSurvey('r0')).toBe(false);
  });

  test('totals, medians and features', async () => {
    await surveys.submitPricingSurvey('r1', answer({ willing: 'maybe', price: 99, features: ['ai-interviews', 'unlimited-mocks'], billing: 'yearly' }));
    await surveys.submitPricingSurvey('r2', answer({ willing: 'no', price: 0 }));
    await surveys.submitPricingSurvey('r3', answer({ currency: 'USD', price: 5, features: ['unlimited-mocks'], billing: 'monthly' }));
    const r = await surveys.pricingResults();
    expect(r.responses).toBe(4);
    expect(Object.fromEntries(r.willing.map((w) => [w.id, w.n]))).toEqual({ yes: 2, maybe: 1, no: 1 });
    // INR: 299, 99, 0 -> paid answers 99 and 299 -> median 199
    expect(r.stats.INR).toEqual({ answered: 3, median: 199, average: 199 });
    expect(r.stats.USD).toMatchObject({ answered: 1, median: 5 });
    expect(r.prices.INR.find((p) => p.price === 0)?.n).toBe(1);
    // Two votes each; ties keep the survey's own order.
    expect(r.features.slice(0, 2).map((f) => [f.id, f.n])).toEqual([['unlimited-mocks', 2], ['ai-interviews', 2]]);
    expect(r.billing.find((b) => b.id === 'yearly')?.n).toBe(1);
    expect(r.comments).toHaveLength(0); // the comment was removed when 'regular' updated their answers
    expect(JSON.stringify(r)).not.toMatch(/regular|example\.com/); // no identities in the results
  });
});
