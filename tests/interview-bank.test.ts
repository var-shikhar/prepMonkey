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
const { exam, interview, interviewExperience, interviewPrompt, profile, question, studyNote, user } = await import('@/db/schema');
const { eq } = await import('drizzle-orm');
const { loadInterviewPrompts } = await import('@/lib/content/interview-prompts');
const interviews = await import('@/server/ai/interviews');
const brief = await import('@/server/ai/interview-brief');
const { loadExamBundle } = await import('@/lib/content/load');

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

describe('interview brief from existing resources', () => {
  test('a bank question without notes borrows linked quiz explanations and the skill\'s docs', async () => {
    const { config } = loadExamBundle('react');
    await db.insert(exam).values({ id: 'react', code: 'REACT', title: 'React Interview Mock', category: 'interview', config });
    const skill = config.skills[0]!.id;
    await db.insert(studyNote).values({ examId: 'react', skillId: skill, content: { summary: 's', points: ['p'], docs: [{ title: 'React docs: Thinking in React', url: 'https://react.dev/learn/thinking-in-react' }] } });
    await db.insert(question).values({
      id: 'q-link-1', examId: 'react', domain: 1, skill, difficulty: 1, type: 'single', select: 1, stem: 'What is React?',
      options: [{ id: 'A', correct: true, text: 'A UI library' }, { id: 'B', correct: false, text: 'A database' }],
      explanation: 'A strong answer covers three points: a UI library, declarative components and one-way data flow.',
      reference: 'https://react.dev/learn', provenance: 'interview:rx-what-is-react',
    });
    const bare = prompts.find((p) => p.id === 'rx-what-is-react')!;
    expect(bare.keyPoints).toEqual([]);
    const [enriched] = await brief.enrichPrompts([{ ...bare, roleLevel: bare.roleLevel as 1 }]);
    expect(enriched!.keyPoints).toEqual(['A strong answer covers three points: a UI library, declarative components and one-way data flow.']);
    expect(enriched!.sources!.map((x) => x.url)).toEqual(['https://react.dev/learn/thinking-in-react', 'https://react.dev/learn']);
    // A prompt that already has its own notes and sources keeps them.
    const rag = prompts.find((p) => p.id.startsWith('rag-'))!;
    const [same] = await brief.enrichPrompts([{ ...rag, roleLevel: rag.roleLevel as 1 }]);
    expect(same!.keyPoints).toEqual(rag.keyPoints);
  });

  test('approved learner interview experiences feed reported questions; pending ones do not', async () => {
    await db.insert(interviewExperience).values([
      { examId: 'react', role: 'Frontend engineer', level: 'mid', questions: ['How does useEffect cleanup work?', 'Explain reconciliation'], status: 'approved', reviewedAt: new Date() },
      { examId: 'react', role: 'Frontend engineer', level: 'mid', questions: ['Unreviewed question from a pending post'], status: 'pending' },
    ]);
    expect(await brief.learnerReportedQuestions(['react', 'javascript'])).toEqual(['How does useEffect cleanup work?', 'Explain reconciliation']);
    expect(await brief.learnerReportedQuestions([])).toEqual([]);
  });
});
