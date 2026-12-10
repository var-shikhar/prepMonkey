import { beforeAll, describe, expect, test, vi } from 'vitest';

// The AI interviewer's bank of real questions: content validation, the shortlist stored per
// interview, private answer notes for the interviewer, and sources in the report (PGlite, AI stubbed).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const calls: { name: string; system: string; schema: unknown }[] = [];
vi.mock('@/server/ai/client', () => ({
  aiEnabled: () => true,
  consumeAiQuota: async () => {},
  jsonCompletion: async (opts: { name: string; schema: { properties: Record<string, { items?: { enum?: string[] } }> }; messages: { role: string; content: string }[] }) => {
    calls.push({ name: opts.name, system: opts.messages[0]!.content, schema: opts.schema });
    if (opts.name === 'interviewer_turn') return { kind: 'question', content: 'Walk me through how RAG works.' };
    const ids = opts.schema.properties.asked?.items?.enum ?? [];
    return {
      overall: 6, summary: 'Solid basics.', strengths: ['Clear'], improvements: ['Cite sources'],
      rubric: [{ criterion: 'Technical accuracy', score: 6, evidence: 'Explained retrieval.', improve: 'Mention reranking.' }],
      asked: ids.slice(0, 1),
    };
  },
}));

const { db } = await import('@/db');
const { interview, interviewPrompt, profile, user } = await import('@/db/schema');
const { eq } = await import('drizzle-orm');
const { loadInterviewPrompts } = await import('@/lib/content/interview-prompts');
const interviews = await import('@/server/ai/interviews');

const prompts = loadInterviewPrompts();

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  for (let i = 0; i < prompts.length; i += 200) await db.insert(interviewPrompt).values(prompts.slice(i, i + 200));
  await db.insert(user).values({ id: 'u1', name: 'Ira', email: 'ira@example.com' });
  await db.insert(profile).values({ userId: 'u1', interviewAccess: true });
}, 60_000);

describe('interview prompt content', () => {
  test('every file validates; the AI-engineer set has answer notes and sources', () => {
    const ai = prompts.filter((p) => p.roles.includes('ai-engineer'));
    expect(ai.length).toBeGreaterThanOrEqual(20);
    for (const p of ai) {
      expect(p.keyPoints.length, p.id).toBeGreaterThanOrEqual(3);
      expect(p.sources.length, p.id).toBeGreaterThanOrEqual(1);
      expect(p.evidence.length, p.id).toBeGreaterThanOrEqual(1);
    }
    // The older frontend file still loads, mapped to frontend and full-stack interviews.
    expect(prompts.some((p) => p.subject === 'javascript' && p.roles.includes('frontend'))).toBe(true);
  });
});

describe('AI interviewer with the bank', () => {
  test('stores a shortlist, briefs the interviewer privately, and links sources for asked questions', async () => {
    calls.length = 0;
    const { id } = await interviews.startInterview('u1', 'learner', { role: 'ai-engineer', level: 'mid', focus: 'technical', questionTarget: 3 });
    const [row] = await db.select().from(interview).where(eq(interview.id, id));
    expect(row!.promptIds.length).toBe(6); // 3 main questions + 3 spare
    expect(row!.promptIds.every((x) => x.startsWith('rag-'))).toBe(true);

    const brief = calls[0]!.system;
    expect(brief).toContain('Strong answer covers:');
    expect(brief).toContain('Never read the notes out');

    await interviews.answerInterview('u1', 'learner', id, 'You chunk documents, embed them, retrieve the nearest chunks and pass them to the model.');
    const { report } = await interviews.finishInterview('u1', 'learner', id);
    const first = prompts.find((p) => p.id === row!.promptIds[0])!;
    expect(report.references).toEqual([{ question: first.q, sources: first.sources }]);
    expect(calls.at(-1)!.system).toContain(first.id);
  });

  test('behavioural interviews and roles without a bank get no shortlist', async () => {
    const a = await interviews.startInterview('u1', 'learner', { role: 'ai-engineer', level: 'mid', focus: 'behavioral', questionTarget: 3 });
    const b = await interviews.startInterview('u1', 'learner', { role: 'product-manager', level: 'mid', focus: 'technical', questionTarget: 3 });
    const rows = await db.select({ id: interview.id, promptIds: interview.promptIds }).from(interview);
    expect(rows.find((r) => r.id === a.id)!.promptIds).toEqual([]);
    expect(rows.find((r) => r.id === b.id)!.promptIds).toEqual([]);
  });
});
