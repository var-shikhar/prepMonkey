import { beforeAll, describe, expect, test, vi } from 'vitest';

// Feedback and support tickets against an in-memory Postgres (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { feedback, profile, user } = await import('@/db/schema');
const fb = await import('@/server/feedback');
const { eq } = await import('drizzle-orm');
const { feedbackSchema } = await import('@/lib/validators');

const LEARNER = { id: 'learner', isAnonymous: false };
const GUEST = { id: 'guest', isAnonymous: true };

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  await db.insert(user).values([
    { id: 'learner', name: 'Lee Learner', email: 'lee@example.com' },
    { id: 'guest', name: 'Guest', email: 'temp-1@guest.quizzmonkey.app', isAnonymous: true },
    { id: 'admin', name: 'Ada Admin', email: 'ada@example.com', role: 'admin' },
  ]);
}, 60_000);

describe('review prompt', () => {
  test('asks until a review is given; "Not now" pauses it for a week', async () => {
    expect(await fb.shouldAskForReview('learner')).toBe(true);
    await fb.snoozeReviewPrompt('learner');
    expect(await fb.shouldAskForReview('learner')).toBe(false);
    await db.update(profile).set({ feedbackSnoozedAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(profile.userId, 'learner'));
    expect(await fb.shouldAskForReview('learner')).toBe(true);

    await fb.submitFeedback(LEARNER, feedbackSchema.parse({ kind: 'review', rating: 4, liked: 'Explanations', improve: 'More SQL' }));
    expect(await fb.shouldAskForReview('learner')).toBe(false);
  });

  test('guest feedback is always anonymous and is kept after the guest is deleted', async () => {
    const { id } = await fb.submitFeedback(GUEST, feedbackSchema.parse({ kind: 'review', rating: 5 }));
    const [row] = await db.select().from(feedback).where(eq(feedback.id, id));
    expect(row).toMatchObject({ anonymous: true, fromGuest: true, userId: 'guest' });
    await db.delete(user).where(eq(user.id, 'guest'));
    const [kept] = await db.select().from(feedback).where(eq(feedback.id, id));
    expect(kept?.userId).toBeNull();
  });
});

describe('tickets', () => {
  test('a reply shows on the learner side and moves the ticket along', async () => {
    const { id } = await fb.submitFeedback(LEARNER, feedbackSchema.parse({ kind: 'ticket', category: 'bug', subject: 'Timer froze', message: 'The timer stopped at 12:00 during my mock.' }));
    expect((await fb.listFeedbackForAdmin({ kind: 'ticket', status: 'active' })).map((r) => r.id)).toContain(id);
    expect(await fb.openTicketCount()).toBe(1);

    await fb.updateTicket('admin', id, { reply: 'Fixed, thanks!' });
    const mine = (await fb.myFeedback('learner')).find((r) => r.id === id)!;
    expect(mine).toMatchObject({ status: 'in-progress', reply: 'Fixed, thanks!' });

    await fb.updateTicket('admin', id, { status: 'resolved' });
    expect(await fb.openTicketCount()).toBe(0);
  });

  test('anonymous tickets hide the sender from admins', async () => {
    await fb.submitFeedback(LEARNER, feedbackSchema.parse({ kind: 'ticket', category: 'idea', subject: 'Dark mode', message: 'Please add a darker theme.', anonymous: true }));
    const rows = await fb.listFeedbackForAdmin({ kind: 'ticket' });
    expect(rows.find((r) => r.subject === 'Dark mode')?.sender).toBeNull();
    expect(rows.find((r) => r.subject === 'Timer froze')?.sender?.name).toBe('Lee Learner');
  });

  test('validation and the hourly limit', async () => {
    expect(feedbackSchema.safeParse({ kind: 'ticket', category: 'bug', subject: 'x', message: 'short' }).success).toBe(false);
    expect(feedbackSchema.safeParse({ kind: 'review', rating: 6 }).success).toBe(false);
    // 3 sent above (1 review, 2 tickets) + 7 = the hourly limit of 10.
    for (let i = 0; i < 7; i++) await fb.submitFeedback(LEARNER, feedbackSchema.parse({ kind: 'review', rating: 3 }));
    await expect(fb.submitFeedback(LEARNER, feedbackSchema.parse({ kind: 'review', rating: 3 }))).rejects.toThrow(/a lot this hour/);
  });

  test('summary', async () => {
    const s = await fb.feedbackSummary();
    expect(s.reviews).toBe(9);
    expect(s.distribution).toEqual([0, 0, 7, 1, 1]);
    expect(s.openTickets).toBe(1);
  });
});
