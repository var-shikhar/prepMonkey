import { beforeAll, describe, expect, test, vi } from 'vitest';

// Community contributions and learning resources against an in-memory Postgres (PGlite).
vi.mock('server-only', () => ({}));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});

const { db } = await import('@/db');
const { exam, question, questionSubmission, resource, studyNote, user, userBadge } = await import('@/db/schema');
const { eq, and } = await import('drizzle-orm');
const c = await import('@/server/contributions');
const r = await import('@/server/resources');
const { invalidateCatalog } = await import('@/server/cache');
const { contributionSchema, reviewContributionSchema } = await import('@/lib/validators');
const { safeHttpUrl, sharedBy, linkRel, urlKey } = await import('@/lib/resources');
const { validateStudyNote } = await import('@/lib/content/validate');
const { mergeGuestIntoUser } = await import('@/server/account-merge');
const { existsSync } = await import('node:fs');
const { CONTENT_ROOT, loadAllExams } = await import('@/lib/content/load');

const CONFIG = {
  id: 'jsx', code: 'JSX', title: 'JavaScript test exam', itemCount: 10, timeLimitMinutes: 20,
  scale: { min: 0, max: 100, passing: 70, cutRaw: 0.7 },
  domains: [{ id: 1, name: 'Language', weight: 100 }],
  skills: [{ id: 'closures', domain: 1, name: 'Closures', weight: 50 }, { id: 'promises', domain: 1, name: 'Promises', weight: 50 }],
  difficultyLevels: {}, difficultyModes: {}, defaultDifficultyMode: 'standard', modes: {},
};

const LEARNER = { id: 'lee', isAnonymous: false };
const SECOND = { id: 'sam', isAnonymous: false };
const GUEST = { id: 'guest', isAnonymous: true };

const parse = (v: unknown) => contributionSchema.parse(v);
const approve = (edits?: Record<string, unknown>) => reviewContributionSchema.parse({ action: 'approve', ...(edits ? { edits } : {}) });
const reject = (note: string) => reviewContributionSchema.parse({ action: 'reject', note });

const goodQuestion = {
  kind: 'question', examId: 'jsx', skillId: 'closures', type: 'single', difficulty: 2,
  stem: 'What does a closure capture when it is created inside a loop with let?',
  options: [
    { text: 'A fresh binding for each iteration', correct: true, why: 'let creates a new binding per iteration.' },
    { text: 'The final value of the loop variable', correct: false, why: 'That is the var behaviour, not let.' },
    { text: 'A copy of the value at definition time', correct: false, why: 'Closures capture bindings, not copies.' },
    { text: 'Nothing until the function is called', correct: false, why: 'The environment is captured at creation.' },
  ],
  explanation: 'Each iteration of a for loop with let gets its own binding, and the closure keeps a reference to it.',
};

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
  await db.insert(user).values([
    { id: 'lee', name: 'Lee Ann Learner', email: 'lee@example.com' },
    { id: 'sam', name: 'Sam', email: 'sam@example.com' },
    { id: 'guest', name: 'Guest', email: 'temp@guest.example.com', isAnonymous: true },
    { id: 'admin', name: 'Ada Admin', email: 'ada@example.com', role: 'admin' },
  ]);
  await db.insert(exam).values({ id: 'jsx', code: 'JSX', title: 'JavaScript test exam', config: CONFIG as never });
  await db.insert(question).values({
    id: 'JSX-Q1', examId: 'jsx', domain: 1, skill: 'promises', difficulty: 2, type: 'single', stem: 'A published question about promises?',
    options: [], explanation: 'Because promises settle once.', reference: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises',
  });
  await db.insert(question).values({
    id: 'JSX-DRAFT', examId: 'jsx', status: 'draft', domain: 1, skill: 'promises', difficulty: 2, type: 'single', stem: 'A draft?', options: [], explanation: 'Draft.',
  });
  await db.insert(studyNote).values({
    examId: 'jsx', skillId: 'promises',
    content: {
      summary: 'Promises', points: ['Settle once'],
      docs: [{ title: 'MDN: Using promises', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises' }, { title: 'MDN: async function', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function' }],
      resources: [{ kind: 'article', title: 'javascript.info: Promises, async/await', url: 'https://javascript.info/async' }],
    },
  });
  invalidateCatalog();
}, 60_000);

describe('URL safety', () => {
  test('only absolute http(s) URLs with a real host are accepted', () => {
    expect(safeHttpUrl('https://developer.mozilla.org/en-US/docs/Web')).toBe('https://developer.mozilla.org/en-US/docs/Web');
    expect(safeHttpUrl('  http://example.com/a?b=1  ')).toBe('http://example.com/a?b=1');
    for (const bad of [
      'javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox', 'file:///etc/passwd', '//evil.example.com/x', '/relative/path', 'ftp://example.com', 'https://user:pw@example.com',
      'http://localhost:3000', 'https://exa mple.com', '', 'not a url',
    ]) expect(safeHttpUrl(bad), bad).toBeNull();
  });

  test('the schema rejects unsafe resource links', () => {
    const base = { kind: 'resource', examId: 'jsx', resourceKind: 'article', title: 'A good read' };
    expect(contributionSchema.safeParse({ ...base, url: 'javascript:alert(document.cookie)' }).success).toBe(false);
    expect(contributionSchema.safeParse({ ...base, url: 'data:text/html;base64,PHNjcmlwdD4=' }).success).toBe(false);
    expect(contributionSchema.safeParse({ ...base, url: 'https://web.dev/articles/promises' }).success).toBe(true);
  });

  test('community links carry nofollow ugc; curated links do not', () => {
    expect(linkRel('community')).toBe('nofollow ugc noopener noreferrer');
    expect(linkRel('curated')).toBe('noopener noreferrer');
    expect(urlKey('https://www.Example.com/a/')).toBe(urlKey('http://example.com/a'));
  });

  test('study note validation catches bad curated links and repeats of the docs', () => {
    const errors = validateStudyNote({
      summary: 's', points: ['p'], docs: [{ title: 'Docs', url: 'https://example.com/docs' }],
      resources: [
        { kind: 'article', title: 'Same page again', url: 'https://example.com/docs/' },
        { kind: 'video', title: 'Bad scheme', url: 'javascript:alert(1)' },
        { kind: 'podcast' as never, title: 'Unknown kind', url: 'https://example.com/pod' },
      ],
    }, 'note');
    expect(errors.join('\n')).toMatch(/repeats/);
    expect(errors.join('\n')).toMatch(/absolute http\(s\) URL/);
    expect(errors.join('\n')).toMatch(/kind must be one of/);
  });
});

describe('curated content', () => {
  // content/ is not in git; when it is present, every study note's links must pass, and the
  // JavaScript and Python notes carry curated picks beyond the official docs.
  test.skipIf(!existsSync(CONTENT_ROOT))('study note links are valid and JS/Python notes have curated resources', () => {
    const bundles = loadAllExams();
    const errors = bundles.flatMap((b) => Object.entries(b.study).flatMap(([id, note]) => validateStudyNote(note, `${b.config.id}/${id}`)));
    expect(errors).toEqual([]);
    for (const id of ['javascript', 'python']) {
      const b = bundles.find((x) => x.config.id === id);
      if (!b) continue;
      for (const s of b.config.skills) expect(b.study[s.id]?.resources?.length ?? 0, `${id}/${s.id}`).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('attribution', () => {
  test('first name and last initial, or a neutral line', () => {
    expect(sharedBy('Lee Ann Learner', false)).toBe('Lee L.');
    expect(sharedBy('Sam', false)).toBe('Sam');
    expect(sharedBy('Lee Ann Learner', true)).toBe('a community member');
    expect(sharedBy(null, false)).toBe('a community member');
  });
});

describe('submitting', () => {
  test('guests are asked to create an account', async () => {
    await expect(c.submitContribution(GUEST, parse({ kind: 'resource', examId: 'jsx', resourceKind: 'article', title: 'Guest link', url: 'https://example.com/guest' })))
      .rejects.toMatchObject({ status: 403, code: 'ACCOUNT_REQUIRED' });
  });

  test('a question goes through the bank validator and is stored in the bank format', async () => {
    const short = { ...goodQuestion, options: goodQuestion.options.slice(0, 3) };
    await expect(c.submitContribution(LEARNER, parse(short))).rejects.toMatchObject({ code: 'INVALID_QUESTION', data: { errors: expect.arrayContaining([expect.stringMatching(/exactly 4 options/)]) } });
    const noWhy = { ...goodQuestion, options: goodQuestion.options.map((o) => ({ ...o, why: '' })) };
    await expect(c.submitContribution(LEARNER, parse(noWhy))).rejects.toMatchObject({ code: 'INVALID_QUESTION' });

    const { id } = await c.submitContribution(LEARNER, parse(goodQuestion));
    const [row] = await db.select().from(questionSubmission).where(eq(questionSubmission.id, id));
    expect(row).toMatchObject({ status: 'pending', contributorId: 'lee', skillId: 'closures' });
    expect(row!.draft.options.map((o) => o.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(row!.draft.select).toBe(1);
  });

  test('true/false questions get the fixed True/False pair', async () => {
    const { draft, errors } = c.buildContributedQuestion({ config: CONFIG as never }, {
      skillId: 'closures', type: 'truefalse', difficulty: 1, stem: 'A closure can read variables of its outer function after it returns.',
      options: [{ text: 'yes', correct: true, why: 'The environment stays alive.' }, { text: 'no', correct: false, why: 'It does keep them alive.' }],
      explanation: 'Closures keep their outer lexical environment reachable for as long as they live.',
    });
    expect(errors).toEqual([]);
    expect(draft.options.map((o) => o.text)).toEqual(['True', 'False']);
  });

  test('resources for a question take its skill; drafts and duplicates are refused', async () => {
    await expect(c.submitContribution(LEARNER, parse({ kind: 'resource', examId: 'jsx', questionId: 'JSX-DRAFT', resourceKind: 'article', title: 'For a draft', url: 'https://example.com/d' })))
      .rejects.toMatchObject({ status: 404 });
    const { id } = await c.submitContribution(LEARNER, parse({ kind: 'resource', examId: 'jsx', questionId: 'JSX-Q1', resourceKind: 'article', title: 'Promises explained', url: 'https://web.dev/articles/promises', anonymous: false }));
    const [row] = await db.select().from(resource).where(eq(resource.id, id));
    expect(row).toMatchObject({ skillId: 'promises', questionId: 'JSX-Q1', origin: 'community', status: 'pending' });
    await expect(c.submitContribution(SECOND, parse({ kind: 'resource', examId: 'jsx', resourceKind: 'article', title: 'Same link', url: 'https://web.dev/articles/promises' })))
      .rejects.toMatchObject({ status: 409 });
  });

  test('interview experiences drop blank lines and need at least one round and question', async () => {
    expect(contributionSchema.safeParse({ kind: 'experience', examId: 'jsx', role: 'Frontend engineer', level: 'Mid', rounds: ['', ' '], questions: ['Q'], outcome: 'offer' }).success).toBe(false);
    const { id } = await c.submitContribution(SECOND, parse({
      kind: 'experience', examId: 'jsx', company: 'Acme', role: 'Frontend engineer', level: 'Mid', anonymous: true,
      rounds: ['Phone screen: 30 minutes', '', 'Onsite: build a debounce'], questions: ['Explain the event loop', 'Implement Promise.all'], outcome: 'offer', tips: 'Talk through edge cases.',
    }));
    const mine = await c.myContributions('sam');
    expect(mine.find((m) => m.id === id)).toMatchObject({ kind: 'experience', status: 'pending', title: 'Mid Frontend engineer at Acme' });
  });

  test('the hourly limit counts all three kinds', async () => {
    // lee has 2 so far (question + resource); the limit is 5.
    for (let i = 0; i < c.CONTRIBUTION_HOURLY_LIMIT - 2; i++) {
      await c.submitContribution(LEARNER, parse({ kind: 'resource', examId: 'jsx', resourceKind: 'video', title: `Video ${i}`, url: `https://example.com/v${i}`, skillId: 'closures' }));
    }
    await expect(c.submitContribution(LEARNER, parse({ kind: 'resource', examId: 'jsx', resourceKind: 'video', title: 'One more', url: 'https://example.com/more' })))
      .rejects.toMatchObject({ status: 429 });
  });
});

describe('review', () => {
  test('the queue shows pending items oldest first, with the contributor and the public credit', async () => {
    expect(await c.pendingContributionCount()).toBe(1 + 1 + 1 + (c.CONTRIBUTION_HOURLY_LIMIT - 2));
    const rows = await c.listContributionsForAdmin({ status: 'pending' });
    expect(rows.map((x) => x.createdAt)).toEqual([...rows.map((x) => x.createdAt)].sort());
    const exp = rows.find((x) => x.kind === 'experience')!;
    expect(exp.contributor?.name).toBe('Sam');
    expect(exp.publicCredit).toBe('a community member');
    expect((await c.listContributionsForAdmin({ kind: 'question', status: 'pending' })).every((x) => x.kind === 'question')).toBe(true);
  });

  test('rejecting needs a note, which the contributor then sees', async () => {
    expect(reviewContributionSchema.safeParse({ action: 'reject' }).success).toBe(false);
    const [video] = await db.select().from(resource).where(eq(resource.title, 'Video 0'));
    await c.reviewContribution('admin', 'resource', video!.id, reject('Broken link'));
    const mine = await c.myContributions('lee');
    expect(mine.find((m) => m.id === video!.id)).toMatchObject({ status: 'rejected', reviewNote: 'Broken link' });
    // Not public.
    expect((await r.getSkillResources('jsx', 'closures')).map((x) => x.title)).not.toContain('Video 0');
  });

  test('approving with edits publishes the resource with credit and awards the Contributor badge', async () => {
    const [link] = await db.select().from(resource).where(eq(resource.title, 'Promises explained'));
    expect(await db.select().from(userBadge).where(and(eq(userBadge.userId, 'lee'), eq(userBadge.badge, 'contributor')))).toHaveLength(0);
    await expect(c.reviewContribution('admin', 'resource', link!.id, approve({ url: 'javascript:alert(1)' }))).rejects.toThrow();
    await c.reviewContribution('admin', 'resource', link!.id, approve({ title: 'JavaScript promises: an introduction' }));

    const found = (await r.getQuestionResources('JSX-Q1'))!;
    expect(found.referenceUrl).toBe('https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises');
    // The question's own link first, then the skill's docs and curated picks; the reference is not repeated.
    expect(found.items[0]).toMatchObject({ title: 'JavaScript promises: an introduction', origin: 'community', sharedBy: 'Lee L.' });
    expect(found.items.map((x) => x.url)).not.toContain(found.referenceUrl);
    expect(found.items.map((x) => x.origin)).toEqual(['community', 'official', 'curated']);

    expect((await db.select().from(userBadge).where(and(eq(userBadge.userId, 'lee'), eq(userBadge.badge, 'contributor'))))).toHaveLength(1);
    expect(await c.contributionStats('lee')).toMatchObject({ approved: 1, total: c.CONTRIBUTION_HOURLY_LIMIT });
    await expect(c.reviewContribution('admin', 'resource', link!.id, approve())).rejects.toMatchObject({ status: 409 });
  });

  test('drafts are hidden from learners, the study page skips its own docs, the exam page lists the best per skill', async () => {
    expect(await r.getQuestionResources('JSX-DRAFT')).toBeNull();
    expect(await r.getQuestionResources('JSX-DRAFT', { staff: true })).not.toBeNull();
    const skill = await r.getSkillResources('jsx', 'promises');
    expect(skill.map((x) => x.origin)).not.toContain('official');
    expect(skill.map((x) => x.title)).toContain('javascript.info: Promises, async/await');
    const examRes = await r.getExamResources('jsx');
    expect(examRes.bySkill.find((s) => s.skillId === 'promises')?.items[0]).toMatchObject({ origin: 'curated' });
  });

  test('a text reference naming a docs page becomes that link, and community links keep a slot on the exam page', async () => {
    await db.insert(question).values({
      id: 'JSX-Q2', examId: 'jsx', domain: 1, skill: 'promises', difficulty: 2, type: 'single', stem: 'Another promises question?',
      options: [], explanation: 'Because.', reference: 'MDN: async function',
    });
    await db.insert(resource).values({ examId: 'jsx', skillId: 'promises', kind: 'video', title: 'Promises in 10 minutes', url: 'https://example.com/promises-video', status: 'approved', contributorId: 'sam', reviewedAt: new Date() });
    invalidateCatalog();
    const found = (await r.getQuestionResources('JSX-Q2'))!;
    expect(found.referenceUrl).toBe('https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function');
    expect(found.items.map((x) => x.title)).not.toContain('MDN: async function');
    const promises = (await r.getExamResources('jsx', 2)).bySkill.find((s) => s.skillId === 'promises')!;
    expect(promises.items.map((x) => x.origin)).toEqual(['curated', 'community']);
    expect(promises.items[1]).toMatchObject({ sharedBy: 'Sam' });
  });

  test('an anonymous experience shows without a name once approved', async () => {
    const [pending] = await c.listContributionsForAdmin({ kind: 'experience', status: 'pending' });
    expect(await r.getInterviewExperiences('jsx')).toHaveLength(0);
    await c.reviewContribution('admin', 'experience', pending!.id, approve({ tips: 'Talk through edge cases out loud.' }));
    const [shown] = await r.getInterviewExperiences('jsx');
    expect(shown).toMatchObject({ company: 'Acme', sharedBy: 'a community member', tips: 'Talk through edge cases out loud.' });
    expect(shown!.rounds).toEqual(['Phone screen: 30 minutes', 'Onsite: build a debounce']);
    // Withdrawn later by rejecting it.
    await c.reviewContribution('admin', 'experience', pending!.id, reject('Duplicate of another post'));
    expect(await r.getInterviewExperiences('jsx')).toHaveLength(0);
  });

  test('an approved question becomes a draft in the bank with source community and the contributor recorded', async () => {
    const [sub] = await c.listContributionsForAdmin({ kind: 'question', status: 'pending' });
    // Edits are validated with the bank validator again.
    await expect(c.reviewContribution('admin', 'question', sub!.id, approve({ explanation: 'short' }))).rejects.toThrow();
    const res = await c.reviewContribution('admin', 'question', sub!.id, approve({ difficulty: 3 }));
    expect(res.questionId).toMatch(/^JSX-CLOSUR-[A-Z0-9]+$/);
    const [q] = await db.select().from(question).where(eq(question.id, res.questionId!));
    expect(q).toMatchObject({ status: 'draft', pool: 'bank', source: 'community', createdBy: 'lee', skill: 'closures', domain: 1, difficulty: 3 });
    expect(q!.provenance).toMatch(/Community submission .* by Lee Ann Learner/);
    const [after] = await db.select().from(questionSubmission).where(eq(questionSubmission.id, sub!.id));
    expect(after).toMatchObject({ status: 'approved', questionId: res.questionId });
    await expect(c.reviewContribution('admin', 'question', sub!.id, reject('Changed my mind'))).rejects.toMatchObject({ status: 409 });
  });
});

describe('accounts', () => {
  test('a guest\'s rows move to the account on sign-up, and rows outlive a deleted account', async () => {
    await db.insert(user).values({ id: 'guest2', name: 'Guest', email: 'g2@guest.example.com', isAnonymous: true });
    await db.insert(resource).values({ examId: 'jsx', kind: 'docs', title: 'Moved', url: 'https://example.com/moved', contributorId: 'guest2' });
    await mergeGuestIntoUser('guest2', 'sam');
    const [moved] = await db.select().from(resource).where(eq(resource.title, 'Moved'));
    expect(moved?.contributorId).toBe('sam');

    await db.delete(user).where(eq(user.id, 'lee'));
    const [kept] = await db.select().from(resource).where(eq(resource.title, 'JavaScript promises: an introduction'));
    expect(kept?.contributorId).toBeNull();
    invalidateCatalog();
    const found = (await r.getQuestionResources('JSX-Q1'))!;
    expect(found.items[0]?.sharedBy).toBe('a community member');
  });
});
