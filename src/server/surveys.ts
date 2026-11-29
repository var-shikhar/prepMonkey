import 'server-only';
// In-app surveys. For now: the pricing survey (src/lib/pricing-survey.ts).

import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { surveyResponse } from '@/db/schema';
import {
  BILLING, CURRENCIES, FEATURES, PRICING_SURVEY_DISMISS_ID, PRICING_SURVEY_ID, PRICING_SURVEY_MIN_DAYS, WILLING,
  type Currency, type PricingAnswers,
} from '@/lib/pricing-survey';
import { AppError } from './errors';

/**
 * Who may answer: registered learners who have practised on PRICING_SURVEY_MIN_DAYS days or more
 * (so answers come from people who know the product), plus anyone who already answered.
 */
export async function pricingSurveyStatus(userId: string): Promise<{ eligible: boolean; answered: boolean; activeDays: number; guest: boolean }> {
  const res = await db.execute<{ guest: boolean; days: number; answered: boolean }>(sql`
    SELECT coalesce((SELECT is_anonymous FROM "user" WHERE id = ${userId}), true) AS guest,
      (SELECT count(*)::int FROM activity_day WHERE user_id = ${userId} AND items > 0) AS days,
      EXISTS (SELECT 1 FROM survey_response WHERE survey_id = ${PRICING_SURVEY_ID} AND user_id = ${userId}) AS answered`);
  const r = res.rows[0]!;
  const guest = Boolean(r.guest);
  return { guest, answered: r.answered, activeDays: r.days, eligible: !guest && (r.answered || r.days >= PRICING_SURVEY_MIN_DAYS) };
}

export async function submitPricingSurvey(userId: string, answers: PricingAnswers) {
  const status = await pricingSurveyStatus(userId);
  if (status.guest) throw new AppError('Create a free account to answer the survey.', 403, 'GUEST');
  if (!status.eligible) throw new AppError(`The survey opens after ${PRICING_SURVEY_MIN_DAYS} days of practice.`, 403, 'NOT_YET');
  await db.insert(surveyResponse).values({ surveyId: PRICING_SURVEY_ID, userId, answers })
    .onConflictDoUpdate({ target: [surveyResponse.surveyId, surveyResponse.userId], set: { answers, updatedAt: new Date() } });
  return { ok: true as const };
}

export async function myPricingAnswers(userId: string): Promise<PricingAnswers | null> {
  const [row] = await db.select({ answers: surveyResponse.answers }).from(surveyResponse)
    .where(and(eq(surveyResponse.surveyId, PRICING_SURVEY_ID), eq(surveyResponse.userId, userId))).limit(1);
  return (row?.answers as PricingAnswers | undefined) ?? null;
}

/** Ask on the dashboard: registered, practised on a few days, not answered, not dismissed. */
export async function shouldAskPricingSurvey(userId: string): Promise<boolean> {
  const res = await db.execute<{ ask: boolean }>(sql`
    SELECT
      coalesce((SELECT NOT coalesce(is_anonymous, false) FROM "user" WHERE id = ${userId}), false)
      AND (SELECT count(*) FROM activity_day WHERE user_id = ${userId} AND items > 0) >= ${PRICING_SURVEY_MIN_DAYS}
      AND NOT EXISTS (SELECT 1 FROM survey_response WHERE survey_id = ${PRICING_SURVEY_ID} AND user_id = ${userId})
      AND NOT coalesce((SELECT seen_announcements ? ${PRICING_SURVEY_DISMISS_ID} FROM profile WHERE user_id = ${userId}), false)
      AS ask`);
  return Boolean(res.rows[0]?.ask);
}

export interface PricingResults {
  responses: number;
  willing: { id: string; label: string; n: number }[];
  prices: Record<Currency, { price: number; n: number }[]>;
  /** median and average of the prices chosen by people who'd pay something, per currency */
  stats: Record<Currency, { answered: number; median: number | null; average: number | null }>;
  features: { id: string; label: string; n: number }[];
  billing: { id: string; label: string; n: number }[];
  comments: { text: string; willing: string; at: string }[];
}

/** Aggregates only: no names or emails leave this function. */
export async function pricingResults(): Promise<PricingResults> {
  const rows = (await db.select({ answers: surveyResponse.answers, at: surveyResponse.updatedAt }).from(surveyResponse)
    .where(eq(surveyResponse.surveyId, PRICING_SURVEY_ID))).map((r) => ({ a: r.answers as PricingAnswers, at: r.at }));
  const count = <T extends { id: string; label: string }>(list: readonly T[], pick: (a: PricingAnswers) => string[]) =>
    list.map((o) => ({ id: o.id, label: o.label, n: rows.filter((r) => pick(r.a).includes(o.id)).length }));

  const prices = {} as PricingResults['prices'];
  const stats = {} as PricingResults['stats'];
  for (const cur of Object.keys(CURRENCIES) as Currency[]) {
    const mine = rows.filter((r) => r.a.currency === cur);
    prices[cur] = CURRENCIES[cur].prices.map((p) => ({ price: p, n: mine.filter((r) => r.a.price === p).length }));
    const paid = mine.map((r) => r.a.price).filter((p) => p > 0).sort((x, y) => x - y);
    const mid = Math.floor(paid.length / 2);
    stats[cur] = {
      answered: mine.length,
      median: paid.length ? (paid.length % 2 ? paid[mid]! : Math.round((paid[mid - 1]! + paid[mid]!) / 2)) : null,
      average: paid.length ? Math.round(paid.reduce((s, p) => s + p, 0) / paid.length) : null,
    };
  }
  return {
    responses: rows.length,
    willing: count(WILLING, (a) => [a.willing]),
    prices,
    stats,
    features: count(FEATURES, (a) => a.features ?? []).sort((x, y) => y.n - x.n),
    billing: count(BILLING, (a) => (a.billing ? [a.billing] : [])),
    comments: rows.filter((r) => r.a.comment).sort((x, y) => y.at.getTime() - x.at.getTime())
      .map((r) => ({ text: r.a.comment!, willing: r.a.willing, at: r.at.toISOString() })),
  };
}
