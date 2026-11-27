import 'server-only';
// Learner feedback (one-off product reviews) and support tickets.

import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { feedback, profile, user, type FeedbackStatus, type TicketCategory } from '@/db/schema';
import type { FeedbackInput } from '@/lib/validators';
import { AppError } from './errors';

/** "Not now" hides the review prompt for this long. */
export const FEEDBACK_SNOOZE_DAYS = 7;
const HOURLY_LIMIT = 10;

export async function submitFeedback(sender: { id: string; isAnonymous?: boolean | null }, input: FeedbackInput) {
  const [{ recent }] = await db
    .select({ recent: sql<number>`count(*)::int` })
    .from(feedback)
    .where(and(eq(feedback.userId, sender.id), sql`${feedback.createdAt} > now() - interval '1 hour'`));
  if (recent >= HOURLY_LIMIT) throw new AppError('Thanks! You have sent a lot this hour. Please try again a bit later.', 429);

  const base = {
    userId: sender.id,
    fromGuest: Boolean(sender.isAnonymous),
    // Guests have no name to show, so their feedback is always anonymous.
    anonymous: Boolean(sender.isAnonymous) || Boolean(input.anonymous),
    context: input.context ?? {},
  };
  const [row] = await db.insert(feedback).values(
    input.kind === 'review'
      ? { ...base, kind: 'review', rating: input.rating, liked: input.liked || null, improve: input.improve || null, status: 'closed' }
      : { ...base, kind: 'ticket', category: input.category, subject: input.subject, message: input.message },
  ).returning({ id: feedback.id });
  return { id: row!.id };
}

/** Ask for a review after a finished attempt, unless they have left one or said "Not now" this week. */
export async function shouldAskForReview(userId: string): Promise<boolean> {
  const res = await db.execute<{ ask: boolean }>(sql`
    SELECT NOT EXISTS (SELECT 1 FROM ${feedback} WHERE user_id = ${userId} AND kind = 'review')
      AND NOT EXISTS (
        SELECT 1 FROM ${profile} WHERE user_id = ${userId}
          AND feedback_snoozed_at > now() - make_interval(days => ${FEEDBACK_SNOOZE_DAYS}::int)
      ) AS ask`);
  return Boolean(res.rows[0]?.ask);
}

export async function snoozeReviewPrompt(userId: string) {
  const now = new Date();
  await db.insert(profile).values({ userId, feedbackSnoozedAt: now })
    .onConflictDoUpdate({ target: profile.userId, set: { feedbackSnoozedAt: now } });
  return { ok: true as const };
}

export interface MyFeedback {
  id: string;
  kind: 'review' | 'ticket';
  rating: number | null;
  category: TicketCategory | null;
  subject: string | null;
  message: string | null;
  liked: string | null;
  improve: string | null;
  status: FeedbackStatus;
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export async function myFeedback(userId: string): Promise<MyFeedback[]> {
  const rows = await db.select().from(feedback).where(eq(feedback.userId, userId)).orderBy(desc(feedback.createdAt)).limit(100);
  return rows.map((r) => ({
    id: r.id, kind: r.kind, rating: r.rating, category: r.category, subject: r.subject, message: r.message,
    liked: r.liked, improve: r.improve, status: r.status, reply: r.reply,
    repliedAt: r.repliedAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------- admin

export interface AdminFeedbackRow extends MyFeedback {
  /** null when anonymous or the account is gone */
  sender: { name: string; email: string; id: string } | null;
  anonymous: boolean;
  fromGuest: boolean;
  context: { attemptId?: string; examId?: string; path?: string };
}

export async function listFeedbackForAdmin(opts: { kind: 'review' | 'ticket'; status?: FeedbackStatus | 'active' }) {
  const where = [eq(feedback.kind, opts.kind)];
  if (opts.status === 'active') where.push(sql`${feedback.status} IN ('open', 'in-progress')`);
  else if (opts.status) where.push(eq(feedback.status, opts.status));
  const rows = await db
    .select({ f: feedback, name: user.name, email: user.email })
    .from(feedback)
    .leftJoin(user, eq(user.id, feedback.userId))
    .where(and(...where))
    // Tickets: oldest open first, so nobody waits forever. Reviews: newest first.
    .orderBy(opts.kind === 'ticket' && opts.status === 'active' ? feedback.createdAt : desc(feedback.createdAt))
    .limit(200);
  return rows.map(({ f, name, email }): AdminFeedbackRow => ({
    id: f.id, kind: f.kind, rating: f.rating, category: f.category, subject: f.subject, message: f.message,
    liked: f.liked, improve: f.improve, status: f.status, reply: f.reply,
    repliedAt: f.repliedAt?.toISOString() ?? null, createdAt: f.createdAt.toISOString(),
    sender: f.anonymous || !f.userId || !name ? null : { id: f.userId, name, email: email ?? '' },
    anonymous: f.anonymous, fromGuest: f.fromGuest, context: f.context,
  }));
}

export async function feedbackSummary() {
  const res = await db.execute<{ reviews: number; avg: number | null; r1: number; r2: number; r3: number; r4: number; r5: number; reviews30: number; open_tickets: number }>(sql`
    SELECT
      count(*) FILTER (WHERE kind = 'review')::int AS reviews,
      round(avg(rating) FILTER (WHERE kind = 'review'), 2)::float AS avg,
      ${sql.join([1, 2, 3, 4, 5].map((n) => sql`count(*) FILTER (WHERE kind = 'review' AND rating = ${n}::int)::int AS ${sql.raw(`r${n}`)}`), sql`, `)},
      count(*) FILTER (WHERE kind = 'review' AND created_at > now() - interval '30 days')::int AS reviews30,
      count(*) FILTER (WHERE kind = 'ticket' AND status IN ('open', 'in-progress'))::int AS open_tickets
    FROM ${feedback}`);
  const r = res.rows[0]!;
  return {
    reviews: r.reviews, average: r.avg, reviews30: r.reviews30, openTickets: r.open_tickets,
    distribution: [r.r1, r.r2, r.r3, r.r4, r.r5],
  };
}

export async function openTicketCount() {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(feedback)
    .where(and(eq(feedback.kind, 'ticket'), sql`${feedback.status} IN ('open', 'in-progress')`));
  return row?.n ?? 0;
}

export async function updateTicket(adminId: string, id: string, input: { status?: FeedbackStatus; reply?: string }) {
  const set: Partial<typeof feedback.$inferInsert> = {};
  if (input.reply !== undefined) {
    set.reply = input.reply || null;
    set.repliedBy = adminId;
    set.repliedAt = new Date();
    // Replying moves a fresh ticket along unless a status was chosen too.
    if (!input.status) set.status = 'in-progress';
  }
  if (input.status) set.status = input.status;
  const [row] = await db.update(feedback).set(set).where(and(eq(feedback.id, id), eq(feedback.kind, 'ticket'))).returning({ id: feedback.id, status: feedback.status });
  if (!row) throw new AppError('That ticket no longer exists.', 404);
  return row;
}
