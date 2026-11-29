import { beforeAll, describe, expect, test, vi } from 'vitest';

// Saving player progress, against an in-memory Postgres (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { attempt, exam, question, user } = await import('@/db/schema');
const { eq } = await import('drizzle-orm');
const { loadExamBundle } = await import('@/lib/content/load');
const attempts = await import('@/server/attempts');

const EXAM = 'js-essentials';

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
  await db.insert(user).values({ id: 'p1', name: 'Pat Player', email: 'pat@example.com' });
}, 60_000);

describe('saveProgress', () => {
  test('a save with nothing left to write succeeds instead of failing', async () => {
    const { id } = await attempts.startAttempt('p1', 'Pat Player', { examId: EXAM, kind: 'practice' });
    const [row] = await db.select().from(attempt).where(eq(attempt.id, id));
    // Lock in the first choice question, as a drill does when you press Check.
    const qid = row!.itemIds.find((q) => ['single', 'truefalse'].includes(loadExamBundle(EXAM).questions.find((x) => x.id === q)!.type))!;
    const [q] = await db.select().from(question).where(eq(question.id, qid));
    await attempts.checkAnswer('p1', id, qid, [q!.options[0]!.id]);

    // Changing a locked answer is filtered out, leaving an empty update: this used to throw "No values to set".
    await expect(attempts.saveProgress('p1', id, { responses: { [qid]: [q!.options[1]!.id] } })).resolves.toMatchObject({ ok: true });
    // Items outside the attempt are ignored too.
    await expect(attempts.saveProgress('p1', id, { flags: { 'not-in-this-form': true } })).resolves.toMatchObject({ ok: true });

    // A real change still saves.
    await attempts.saveProgress('p1', id, { current: 2, flags: { [qid]: true } });
    const [after] = await db.select().from(attempt).where(eq(attempt.id, id));
    expect(after).toMatchObject({ current: 2, flags: { [qid]: true } });
    expect(after!.responses[qid]).toEqual([q!.options[0]!.id]); // the locked answer stayed
  });
});
