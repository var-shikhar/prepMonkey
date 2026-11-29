// The pricing survey: would learners pay for Pro, how much, for what, and how.
// Shared by the form, the API and the admin results. Change options here; old answers keep
// their stored values and simply show under their raw id if an option is removed.

import { z } from 'zod';

export const PRICING_SURVEY_ID = 'pricing-2026';
/** Shown to registered learners who have practised on at least this many days. */
export const PRICING_SURVEY_MIN_DAYS = 3;
/** Dismissing the dashboard card is remembered with the announcements mechanism. */
export const PRICING_SURVEY_DISMISS_ID = 'pricing-survey-2026-dismissed';

export const WILLING = [
  { id: 'yes', label: 'Yes' },
  { id: 'maybe', label: 'Maybe, if the price is right' },
  { id: 'no', label: 'No, I’d only use it free' },
] as const;

export const CURRENCIES = {
  INR: { symbol: '₹', prices: [0, 99, 199, 299, 499, 999] },
  USD: { symbol: '$', prices: [0, 3, 5, 8, 12, 20] },
} as const;
export type Currency = keyof typeof CURRENCIES;

/** "₹299", "₹999+" (the top option means "this or more"), "Nothing" for 0. */
export function priceLabel(currency: Currency, price: number) {
  const { symbol, prices } = CURRENCIES[currency];
  if (price === 0) return 'Nothing';
  return `${symbol}${price.toLocaleString('en-IN')}${price === prices.at(-1) ? '+' : ''}`;
}

export const FEATURES = [
  { id: 'unlimited-mocks', label: 'Unlimited full mock exams' },
  { id: 'ai-interviews', label: 'AI mock interviews' },
  { id: 'ai-tutor', label: 'AI tutor on every question' },
  { id: 'more-exams', label: 'More exams and question banks' },
  { id: 'certificates', label: 'Verified certificates' },
  { id: 'planner', label: 'Goal planner with an AI coach' },
  { id: 'early-access', label: 'Early access to new exams' },
] as const;

export const BILLING = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly, for a lower price' },
  { id: 'per-exam', label: 'Once per exam I prepare for' },
] as const;

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((o) => o.id) as [T[number]['id'], ...T[number]['id'][]];

export const pricingSurveySchema = z.object({
  willing: z.enum(ids(WILLING)),
  currency: z.enum(['INR', 'USD']),
  price: z.number().int().min(0).max(100_000),
  features: z.array(z.enum(ids(FEATURES))).max(FEATURES.length).default([]),
  billing: z.enum(ids(BILLING)).optional(),
  comment: z.string().trim().max(1000).optional(),
}).refine((a) => (CURRENCIES[a.currency].prices as readonly number[]).includes(a.price), { message: 'Pick one of the listed prices.', path: ['price'] });
export type PricingAnswers = z.infer<typeof pricingSurveySchema>;

/** Learners in India see rupees first; everyone else sees dollars. */
export const defaultCurrency = (timeZone: string | null | undefined): Currency =>
  timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta' ? 'INR' : 'USD';
