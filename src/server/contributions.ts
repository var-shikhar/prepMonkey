import 'server-only';
// Community contributions: learning resources, questions and interview experiences.
// Registered learners submit; admins and authors review. Approved resources and
// experiences show on public pages with credit, and approved questions become
// drafts in the bank for an author to polish and publish.

import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import {
  interviewExperience, question, questionSubmission, resource, user,
  type ContributedQuestion, type ContributionStatus, type InterviewOutcome, type ResourceKind,
} from '@/db/schema';
import { validateQuestion } from '@/lib/content/validate';
import type { Question, QuestionOption } from '@/lib/engine/types';
import { sharedBy, type ContributionKind } from '@/lib/resources';
import {
  experienceFields, questionFields, resourceFields,
  type ContributionInput, type ReviewContributionInput,
} from '@/lib/validators';
import { newQuestionId } from './admin/questions';
import { invalidateCatalog } from './cache';
import { AppError, notFound } from './errors';
import { getExam } from './exams';
import { evaluateBadges } from './gamification';

/** Submissions per learner per rolling hour, across all three kinds. */
export const CONTRIBUTION_HOURLY_LIMIT = 5;
const LETTERS = 'ABCDEFGH';

interface Contributor { id: string; isAnonymous?: boolean | null }

// ---------------------------------------------------------------- submitting

async function recentCount(userId: string) {
  const res = await db.execute<{ n: number }>(sql`
    SELECT (
      (SELECT count(*) FROM ${resource} WHERE contributor_id = ${userId} AND created_at > now() - interval '1 hour')
      + (SELECT count(*) FROM ${questionSubmission} WHERE contributor_id = ${userId} AND created_at > now() - interval '1 hour')
      + (SELECT count(*) FROM ${interviewExperience} WHERE contributor_id = ${userId} AND created_at > now() - interval '1 hour')
    )::int AS n`);
  return Number(res.rows[0]?.n ?? 0);
}

/**
 * Turns the friendly form's options into the bank's format (letter ids, select count,
 * the fixed True/False pair) and runs the same validator the bank uses.
 */
export function buildContributedQuestion(
  exam: { config: Parameters<typeof validateQuestion>[0] },
  input: { skillId: string; type: ContributedQuestion['type']; difficulty: ContributedQuestion['difficulty']; stem: string; options: { text: string; correct: boolean; why?: string }[]; explanation: string; reference?: string | null },
): { draft: ContributedQuestion; errors: string[]; warnings: string[] } {
  const raw = input.type === 'truefalse'
    ? [{ ...input.options[0], text: 'True' }, { ...input.options[1], text: 'False' }]
    : input.options;
  const options: QuestionOption[] = raw.map((o, i) => ({ id: LETTERS[i]!, text: o.text?.trim() ?? '', correct: Boolean(o.correct), why: o.why?.trim() ?? '' }));
  const select = input.type === 'multi' ? options.filter((o) => o.correct).length : 1;
  const draft: ContributedQuestion = {
    type: input.type, difficulty: input.difficulty, select,
    stem: input.stem.trim(), options, explanation: input.explanation.trim(), reference: input.reference?.trim() || null,
  };
  const skill = exam.config.skills.find((s) => s.id === input.skillId);
  const candidate = { id: 'COMMUNITY-NEW', domain: skill?.domain ?? 0, skill: input.skillId, ...draft, reference: draft.reference ?? undefined };
  if (!candidate.reference) delete candidate.reference;
  const { errors, warnings } = validateQuestion(exam.config, candidate as unknown as Question & Record<string, unknown>, 'question');
  const strip = (m: string) => m.replace(/^question: /, '');
  return { draft, errors: errors.map(strip), warnings: warnings.map(strip) };
}

export async function submitContribution(sender: Contributor, input: ContributionInput) {
  if (sender.isAnonymous) throw new AppError('Create a free account to contribute, so we can credit you.', 403, 'ACCOUNT_REQUIRED');
  const ex = await getExam(input.examId);
  if (!ex?.isPublished) throw notFound('That exam');
  if (await recentCount(sender.id) >= CONTRIBUTION_HOURLY_LIMIT) {
    throw new AppError(`Thanks for all the help! You can send ${CONTRIBUTION_HOURLY_LIMIT} contributions an hour; please try again a bit later.`, 429, 'RATE_LIMITED');
  }
  const skillOk = (id: string | null | undefined) => !id || ex.config.skills.some((s) => s.id === id);
  const common = { examId: ex.id, contributorId: sender.id, anonymous: Boolean(input.anonymous) };

  if (input.kind === 'resource') {
    let skillId = input.skillId || null;
    if (!skillOk(skillId)) throw new AppError('Choose a skill from this exam.', 400);
    if (input.questionId) {
      const [q] = await db.select({ examId: question.examId, skill: question.skill, status: question.status }).from(question).where(eq(question.id, input.questionId)).limit(1);
      if (!q || q.examId !== ex.id || q.status !== 'published') throw notFound('That question');
      skillId = q.skill;
    }
    const [dupe] = await db.select({ id: resource.id }).from(resource)
      .where(and(eq(resource.examId, ex.id), eq(resource.url, input.url), sql`${resource.status} <> 'rejected'`)).limit(1);
    if (dupe) throw new AppError('Someone has already shared that link for this exam. Thank you anyway!', 409, 'DUPLICATE');
    const [row] = await db.insert(resource).values({
      ...common, skillId, questionId: input.questionId || null, kind: input.resourceKind,
      title: input.title, url: input.url, description: input.description ?? null, origin: 'community',
    }).returning({ id: resource.id });
    return { kind: 'resource' as const, id: row!.id };
  }

  if (input.kind === 'question') {
    if (!skillOk(input.skillId)) throw new AppError('Choose a skill from this exam.', 400);
    const { draft, errors, warnings } = buildContributedQuestion(ex, input);
    if (errors.length) throw new AppError('A few things need fixing before you send this question.', 400, 'INVALID_QUESTION', { errors, warnings });
    const [row] = await db.insert(questionSubmission).values({ ...common, skillId: input.skillId, draft }).returning({ id: questionSubmission.id });
    return { kind: 'question' as const, id: row!.id, warnings };
  }

  const [row] = await db.insert(interviewExperience).values({
    ...common, company: input.company ?? null, role: input.role, level: input.level, rounds: input.rounds,
    questions: input.questions, outcome: input.outcome, tips: input.tips ?? null,
  }).returning({ id: interviewExperience.id });
  return { kind: 'experience' as const, id: row!.id };
}

// ---------------------------------------------------------------- the contributor's own view

export interface MyContribution {
  kind: ContributionKind;
  id: string;
  examId: string;
  /** a one-line label: the resource title, the question stem, or the role and company */
  title: string;
  status: ContributionStatus;
  reviewNote: string | null;
  anonymous: boolean;
  createdAt: string;
  reviewedAt: string | null;
  url?: string;
}

const clipLine = (s: string, n = 120) => {
  const flat = s.replace(/```[\s\S]*?```/g, '[code]').replace(/\s+/g, ' ').trim();
  return flat.length > n ? `${flat.slice(0, n - 1)}…` : flat;
};
const experienceTitle = (e: { role: string; level: string; company: string | null }) => `${e.level} ${e.role}${e.company ? ` at ${e.company}` : ''}`;
const iso = (d: Date | null) => d?.toISOString() ?? null;

interface ReviewRow { id: string; examId: string; status: ContributionStatus; reviewNote: string | null; anonymous: boolean; createdAt: Date; reviewedAt: Date | null; contributorId: string | null }

export async function myContributions(userId: string): Promise<MyContribution[]> {
  const [res, qs, exps] = await Promise.all([
    db.select().from(resource).where(eq(resource.contributorId, userId)).orderBy(desc(resource.createdAt)).limit(100),
    db.select().from(questionSubmission).where(eq(questionSubmission.contributorId, userId)).orderBy(desc(questionSubmission.createdAt)).limit(100),
    db.select().from(interviewExperience).where(eq(interviewExperience.contributorId, userId)).orderBy(desc(interviewExperience.createdAt)).limit(100),
  ]);
  const common = (r: ReviewRow) => ({
    id: r.id, examId: r.examId, status: r.status, reviewNote: r.reviewNote, anonymous: r.anonymous, createdAt: r.createdAt.toISOString(), reviewedAt: iso(r.reviewedAt),
  });
  return [
    ...res.map((r): MyContribution => ({ kind: 'resource', ...common(r), title: r.title, url: r.url })),
    ...qs.map((r): MyContribution => ({ kind: 'question', ...common(r), title: clipLine(r.draft.stem) })),
    ...exps.map((r): MyContribution => ({ kind: 'experience', ...common(r), title: experienceTitle(r) })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Approved, waiting and total counts, for the settings page. */
export async function contributionStats(userId: string) {
  const res = await db.execute<{ approved: number; pending: number; total: number }>(sql`
    SELECT count(*) FILTER (WHERE status = 'approved')::int AS approved,
      count(*) FILTER (WHERE status = 'pending')::int AS pending, count(*)::int AS total
    FROM (
      SELECT status FROM ${resource} WHERE contributor_id = ${userId}
      UNION ALL SELECT status FROM ${questionSubmission} WHERE contributor_id = ${userId}
      UNION ALL SELECT status FROM ${interviewExperience} WHERE contributor_id = ${userId}
    ) c`);
  const r = res.rows[0];
  return { approved: Number(r?.approved ?? 0), pending: Number(r?.pending ?? 0), total: Number(r?.total ?? 0) };
}

// ---------------------------------------------------------------- review (admins and authors)

export async function pendingContributionCount() {
  const res = await db.execute<{ n: number }>(sql`
    SELECT (
      (SELECT count(*) FROM ${resource} WHERE status = 'pending')
      + (SELECT count(*) FROM ${questionSubmission} WHERE status = 'pending')
      + (SELECT count(*) FROM ${interviewExperience} WHERE status = 'pending')
    )::int AS n`);
  return Number(res.rows[0]?.n ?? 0);
}

export interface AdminContribution {
  kind: ContributionKind;
  id: string;
  examId: string;
  status: ContributionStatus;
  anonymous: boolean;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  /** reviewers see who sent it even when the public credit is anonymous */
  contributor: { id: string; name: string; email: string } | null;
  /** how the credit reads on public pages */
  publicCredit: string;
  title: string;
  resource?: { resourceKind: ResourceKind; title: string; url: string; description: string | null; skillId: string | null; questionId: string | null; questionStem: string | null };
  question?: { skillId: string; draft: ContributedQuestion; questionId: string | null };
  experience?: { company: string | null; role: string; level: string; rounds: string[]; questions: string[]; outcome: InterviewOutcome; tips: string | null };
}

const LIST_LIMIT = 200;

export async function listContributionsForAdmin(opts: { kind?: ContributionKind; status?: ContributionStatus; examId?: string } = {}): Promise<AdminContribution[]> {
  const want = (k: ContributionKind) => !opts.kind || opts.kind === k;
  const where = (t: typeof resource | typeof questionSubmission | typeof interviewExperience) => and(
    opts.status ? eq(t.status, opts.status) : undefined,
    opts.examId ? eq(t.examId, opts.examId) : undefined,
  );
  const who = { cName: user.name, cEmail: user.email };
  const [res, qs, exps] = await Promise.all([
    want('resource') ? db.select({ r: resource, ...who, stem: question.stem }).from(resource)
      .leftJoin(user, eq(user.id, resource.contributorId)).leftJoin(question, eq(question.id, resource.questionId))
      .where(where(resource)).orderBy(desc(resource.createdAt)).limit(LIST_LIMIT) : [],
    want('question') ? db.select({ r: questionSubmission, ...who }).from(questionSubmission)
      .leftJoin(user, eq(user.id, questionSubmission.contributorId)).where(where(questionSubmission)).orderBy(desc(questionSubmission.createdAt)).limit(LIST_LIMIT) : [],
    want('experience') ? db.select({ r: interviewExperience, ...who }).from(interviewExperience)
      .leftJoin(user, eq(user.id, interviewExperience.contributorId)).where(where(interviewExperience)).orderBy(desc(interviewExperience.createdAt)).limit(LIST_LIMIT) : [],
  ]);
  const base = (r: ReviewRow, cName: string | null, cEmail: string | null) => ({
    id: r.id, examId: r.examId, status: r.status, anonymous: r.anonymous, reviewNote: r.reviewNote,
    createdAt: r.createdAt.toISOString(), reviewedAt: iso(r.reviewedAt),
    contributor: r.contributorId && cName ? { id: r.contributorId, name: cName, email: cEmail ?? '' } : null,
    publicCredit: sharedBy(cName, r.anonymous),
  });
  const rows: AdminContribution[] = [
    ...res.map(({ r, cName, cEmail, stem }): AdminContribution => ({
      kind: 'resource', ...base(r, cName, cEmail), title: r.title,
      resource: { resourceKind: r.kind, title: r.title, url: r.url, description: r.description, skillId: r.skillId, questionId: r.questionId, questionStem: stem ? clipLine(stem, 200) : null },
    })),
    ...qs.map(({ r, cName, cEmail }): AdminContribution => ({
      kind: 'question', ...base(r, cName, cEmail), title: clipLine(r.draft.stem), question: { skillId: r.skillId, draft: r.draft, questionId: r.questionId },
    })),
    ...exps.map(({ r, cName, cEmail }): AdminContribution => ({
      kind: 'experience', ...base(r, cName, cEmail), title: experienceTitle(r),
      experience: { company: r.company, role: r.role, level: r.level, rounds: r.rounds, questions: r.questions, outcome: r.outcome, tips: r.tips },
    })),
  ];
  // The waiting queue reads oldest first, so nobody waits forever; history reads newest first.
  rows.sort((a, b) => (opts.status === 'pending' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));
  return rows.slice(0, LIST_LIMIT);
}

const TABLES = { resource, question: questionSubmission, experience: interviewExperience } as const;

/**
 * Approve (optionally with the reviewer's edits) or reject one contribution. A rejection
 * needs a note, which the contributor sees. Approved resources and experiences can be
 * withdrawn later by rejecting them; an approved question already lives in the bank as a
 * draft, so further changes happen in the question editor.
 */
export async function reviewContribution(reviewerId: string, kind: ContributionKind, id: string, input: ReviewContributionInput) {
  const table = TABLES[kind];
  const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) throw notFound('That contribution');
  const status: ContributionStatus = input.action === 'approve' ? 'approved' : 'rejected';
  if (kind === 'question' && row.status === 'approved') throw new AppError('That question is already in the bank as a draft; edit it there.', 409, 'ALREADY_REVIEWED');
  if (row.status === status) throw new AppError(`That contribution is already ${status}.`, 409, 'ALREADY_REVIEWED');
  const ex = await getExam(row.examId);
  if (!ex) throw notFound('That exam');
  const reviewed = { status, reviewNote: input.note || null, reviewedBy: reviewerId, reviewedAt: new Date() };
  const edits = input.action === 'approve' ? input.edits : undefined;
  const skillOk = (s: string | null | undefined) => !s || ex.config.skills.some((k) => k.id === s);
  let questionId: string | null = null;

  if (kind === 'resource') {
    const r = row as typeof resource.$inferSelect;
    const set: Partial<typeof resource.$inferInsert> = { ...reviewed };
    if (edits) {
      const e = resourceFields.partial().parse(edits);
      if (!skillOk(e.skillId)) throw new AppError('Choose a skill from this exam.', 400);
      if (e.resourceKind) set.kind = e.resourceKind;
      if (e.title) set.title = e.title;
      if (e.url) set.url = e.url;
      if ('description' in e) set.description = e.description ?? null;
      // A link for one question keeps that question's skill.
      if (e.skillId !== undefined && !r.questionId) set.skillId = e.skillId || null;
    }
    await db.update(resource).set(set).where(eq(resource.id, id));
  } else if (kind === 'experience') {
    const set: Partial<typeof interviewExperience.$inferInsert> = { ...reviewed };
    if (edits) {
      const e = experienceFields.partial().parse(edits);
      Object.assign(set, e);
      if ('company' in e) set.company = e.company ?? null;
      if ('tips' in e) set.tips = e.tips ?? null;
    }
    await db.update(interviewExperience).set(set).where(eq(interviewExperience.id, id));
  } else {
    const s = row as typeof questionSubmission.$inferSelect;
    let draft = s.draft;
    let skillId = s.skillId;
    if (edits) {
      const current = {
        skillId: s.skillId, type: s.draft.type, difficulty: s.draft.difficulty, stem: s.draft.stem, explanation: s.draft.explanation,
        options: s.draft.options.map((o) => ({ text: o.text, correct: Boolean(o.correct), why: o.why ?? '' })), reference: s.draft.reference ?? undefined,
      };
      const merged = questionFields.parse({ ...current, ...edits });
      if (!skillOk(merged.skillId)) throw new AppError('Choose a skill from this exam.', 400);
      const built = buildContributedQuestion(ex, merged);
      if (built.errors.length) throw new AppError('The edited question still has problems.', 400, 'INVALID_QUESTION', { errors: built.errors, warnings: built.warnings });
      draft = built.draft;
      skillId = merged.skillId;
    }
    if (status === 'approved') {
      const skill = ex.config.skills.find((k) => k.id === skillId);
      if (!skill) throw new AppError('This question\'s skill is no longer in the exam; pick another one.', 400);
      const newId = newQuestionId(ex.code, skillId);
      questionId = newId;
      const [contributor] = s.contributorId ? await db.select({ name: user.name }).from(user).where(eq(user.id, s.contributorId)).limit(1) : [];
      await db.transaction(async (tx) => {
        await tx.insert(question).values({
          id: newId, examId: ex.id, pool: 'bank', status: 'draft', domain: skill.domain, skill: skillId,
          difficulty: draft.difficulty, type: draft.type, select: draft.select, stem: draft.stem, options: draft.options,
          explanation: draft.explanation, reference: draft.reference ?? null,
          source: 'community',
          provenance: `Community submission ${s.id}${contributor ? ` by ${contributor.name}` : ''}${s.anonymous ? ' (credit: anonymous)' : ''}`,
          createdBy: s.contributorId,
        });
        await tx.update(questionSubmission).set({ ...reviewed, draft, skillId, questionId: newId }).where(eq(questionSubmission.id, id));
      });
    } else {
      await db.update(questionSubmission).set(reviewed).where(eq(questionSubmission.id, id));
    }
  }

  invalidateCatalog(`community:${row.examId}:`);
  if (status === 'approved' && row.contributorId) await evaluateBadges(row.contributorId).catch((err) => console.error('[badges]', err));
  return { kind, id, status, questionId };
}
