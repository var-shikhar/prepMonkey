import 'server-only';
// Learning resources as learners see them. Three sources are merged at read time, so
// nothing is copied between tables:
//   - official: each study note's `docs` links and the question's own `reference` URL
//   - curated:  each study note's `resources` list, written by our editors in content/
//   - community: approved rows in the `resource` table, credited to the contributor
// Duplicates (the same page linked twice) are dropped, keeping the first source above.

import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { interviewExperience, question, resource, user, type StudyNote } from '@/db/schema';
import { safeHttpUrl, sharedBy, urlKey, type PublicExperience, type PublicResource } from '@/lib/resources';
import { cached } from './cache';
import { getExam, getStudyNotes } from './exams';

/** Approved community resources for an exam, cached with the catalog and cleared on every review. */
const communityResources = (examId: string) => cached(`community:${examId}:resources`, async () => {
  const rows = await db
    .select({ r: resource, name: user.name })
    .from(resource)
    .leftJoin(user, eq(user.id, resource.contributorId))
    .where(and(eq(resource.examId, examId), eq(resource.status, 'approved')))
    .orderBy(desc(resource.reviewedAt))
    .limit(500);
  return rows.flatMap(({ r, name }) => {
    // Checked again on the way out, so a bad row can never become a live link.
    const url = safeHttpUrl(r.url);
    if (!url) return [];
    const item: PublicResource & { questionId: string | null } = {
      id: r.id, kind: r.kind, title: r.title, url, description: r.description,
      origin: r.origin === 'curated' ? 'curated' : 'community',
      sharedBy: r.origin === 'curated' ? null : sharedBy(name, r.anonymous),
      skillId: r.skillId, questionId: r.questionId,
    };
    return [item];
  });
});

function fromNote(note: StudyNote | undefined, skillId: string, withDocs: boolean): PublicResource[] {
  if (!note) return [];
  const docs = withDocs ? (note.docs ?? []).map((d): PublicResource => ({ id: null, kind: 'docs', title: d.title, url: d.url, description: null, origin: 'official', sharedBy: null, skillId })) : [];
  const curated = (note.resources ?? []).map((r): PublicResource => ({ id: null, kind: r.kind, title: r.title, url: r.url, description: r.description ?? null, origin: 'curated', sharedBy: null, skillId }));
  return [...docs, ...curated].filter((r) => safeHttpUrl(r.url));
}

function dedupe(items: PublicResource[], skip: Iterable<string> = []): PublicResource[] {
  const seen = new Set([...skip].map(urlKey));
  return items.filter((r) => {
    const key = urlKey(r.url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const strip = ({ questionId: _q, ...r }: PublicResource & { questionId?: string | null }): PublicResource => r;

export interface QuestionResources {
  examId: string;
  skillId: string;
  skillName: string | null;
  /** the question's reference, as text; `referenceUrl` is set when it is a web address */
  reference: string | null;
  referenceUrl: string | null;
  /** links for this question first, then the best for its skill */
  items: PublicResource[];
}

/** What to read after answering a question. Null for unknown or unpublished questions (staff can see drafts). */
export async function getQuestionResources(questionId: string, opts: { staff?: boolean } = {}): Promise<QuestionResources | null> {
  const [q] = await db.select({ examId: question.examId, skill: question.skill, reference: question.reference, status: question.status })
    .from(question).where(eq(question.id, questionId)).limit(1);
  if (!q || (q.status !== 'published' && !opts.staff)) return null;
  const [ex, notes, community] = await Promise.all([getExam(q.examId), getStudyNotes(q.examId), communityResources(q.examId)]);
  const forQuestion = community.filter((r) => r.questionId === questionId);
  const forSkill = community.filter((r) => r.skillId === q.skill && !r.questionId);
  const candidates = [...forQuestion, ...fromNote(notes[q.skill], q.skill, true), ...forSkill].map(strip);
  // Most references are a docs title ("HTML Standard: Event loops"). When the skill's docs link the
  // same page, the reference becomes that link instead of appearing twice.
  const refText = q.reference?.trim().toLowerCase();
  const named = refText ? candidates.find((r) => r.origin !== 'community' && r.title.trim().toLowerCase() === refText) : undefined;
  const referenceUrl = safeHttpUrl(q.reference) ?? named?.url ?? null;
  const items = dedupe(candidates, referenceUrl ? [referenceUrl] : []);
  return {
    examId: q.examId, skillId: q.skill, skillName: ex?.config.skills.find((s) => s.id === q.skill)?.name ?? null,
    reference: q.reference, referenceUrl, items: items.slice(0, 6),
  };
}

/**
 * Further reading for a study page: curated picks and community links for the skill.
 * The note's official docs are already listed on that page, so they are left out here.
 */
export async function getSkillResources(examId: string, skillId: string): Promise<PublicResource[]> {
  const [notes, community] = await Promise.all([getStudyNotes(examId), communityResources(examId)]);
  const note = notes[skillId];
  return dedupe(
    [...fromNote(note, skillId, false), ...community.filter((r) => r.skillId === skillId && !r.questionId).map(strip)],
    (note?.docs ?? []).map((d) => d.url),
  ).slice(0, 12);
}

export interface ExamResources {
  bySkill: { skillId: string; skillName: string; items: PublicResource[] }[];
  /** community links for the exam as a whole (no skill) */
  general: PublicResource[];
}

/** The exam page's Resources section: the best few per skill (curated first), plus whole-exam links. */
export async function getExamResources(examId: string, perSkill = 3): Promise<ExamResources> {
  const [ex, notes, community] = await Promise.all([getExam(examId), getStudyNotes(examId), communityResources(examId)]);
  if (!ex) return { bySkill: [], general: [] };
  const bySkill = ex.config.skills.flatMap((s) => {
    const note = notes[s.id];
    // Curated picks first, then the official docs; the newest approved community link keeps the last
    // slot, so learners' contributions are seen even where editors have already filled the list.
    const curated = fromNote(note, s.id, false);
    const docs = fromNote(note ? { ...note, resources: [] } : undefined, s.id, true);
    const shared = dedupe(community.filter((r) => r.skillId === s.id && !r.questionId).map(strip), [...curated, ...docs].map((r) => r.url));
    const ours = dedupe([...curated, ...docs]).slice(0, shared.length ? perSkill - 1 : perSkill);
    const items = [...ours, ...shared].slice(0, perSkill);
    return items.length ? [{ skillId: s.id, skillName: s.name, items }] : [];
  });
  const general = dedupe(community.filter((r) => !r.skillId && !r.questionId).map(strip)).slice(0, 6);
  return { bySkill, general };
}

/** Approved interview experiences for an exam, newest first. */
export const getInterviewExperiences = (examId: string, limit = 6): Promise<PublicExperience[]> => cached(`community:${examId}:experiences:${limit}`, async () => {
  const rows = await db
    .select({ e: interviewExperience, name: user.name })
    .from(interviewExperience)
    .leftJoin(user, eq(user.id, interviewExperience.contributorId))
    .where(and(eq(interviewExperience.examId, examId), eq(interviewExperience.status, 'approved')))
    .orderBy(desc(interviewExperience.reviewedAt))
    .limit(limit);
  return rows.map(({ e, name }) => ({
    id: e.id, company: e.company, role: e.role, level: e.level, rounds: e.rounds, questions: e.questions,
    outcome: e.outcome, tips: e.tips, sharedBy: sharedBy(name, e.anonymous), createdAt: e.createdAt.toISOString(),
  }));
});
