import 'server-only';
// Briefs the AI interviewer from what PrepMonkey already has, so every bank question can be probed
// and checked, not only the ones written with answer notes:
//   - answer notes: the bank's own keyPoints, else the explanations of quiz questions written from
//     that interview question (question.provenance = 'interview:<prompt id>')
//   - sources: the bank's own sources, else the official docs, curated links and approved community
//     links for the linked quiz question's skill, plus its reference URL
//   - learner reports: questions from approved interview experiences for the same subjects

import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { question } from '@/db/schema';
import type { InterviewPrompt } from '@/lib/interview-prompts';
import { safeHttpUrl, urlKey } from '@/lib/resources';
import { clip } from '@/lib/seo';
import { cached } from '../cache';
import { getStudyNotes } from '../exams';
import { getInterviewExperiences, getSkillResources } from '../resources';

const MAX_NOTES = 2;
const MAX_SOURCES = 3;

/** One prompt's notes and sources, from its own fields or its linked quiz questions. Cached with the catalogue. */
const briefFor = (p: InterviewPrompt) => cached(`interview-brief:${p.id}`, async () => {
  const hasNotes = Boolean(p.keyPoints?.length);
  const hasSources = Boolean(p.sources?.length);
  if (hasNotes && hasSources) return { keyPoints: p.keyPoints!, sources: p.sources! };

  const linked = await db
    .select({ examId: question.examId, skill: question.skill, explanation: question.explanation, reference: question.reference })
    .from(question)
    .where(and(eq(question.provenance, `interview:${p.id}`), eq(question.status, 'published'), eq(question.pool, 'bank')))
    .limit(6);

  const keyPoints = hasNotes ? p.keyPoints! : [...new Set(linked.map((q) => clip(q.explanation, 450)))].slice(0, MAX_NOTES);

  let sources = p.sources ?? [];
  if (!hasSources && linked.length) {
    const first = linked[0]!;
    const fromRefs = linked.flatMap((q) => {
      const url = safeHttpUrl(q.reference);
      return url ? [{ title: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80), url }] : [];
    });
    // Official docs first, then curated and approved community links for the same skill.
    const [notes, extra] = await Promise.all([getStudyNotes(first.examId), getSkillResources(first.examId, first.skill)]);
    const docs = (notes[first.skill]?.docs ?? []).filter((d) => safeHttpUrl(d.url));
    const fromSkill = [...docs, ...extra].map((r) => ({ title: r.title, url: r.url }));
    const seen = new Set<string>();
    sources = [...fromSkill, ...fromRefs].filter((s) => (seen.has(urlKey(s.url)) ? false : (seen.add(urlKey(s.url)), true))).slice(0, MAX_SOURCES);
  }
  return { keyPoints, sources };
}, 10 * 60_000);

/** The shortlisted prompts with notes and sources filled in from PrepMonkey's own content. */
export async function enrichPrompts(prompts: InterviewPrompt[]): Promise<InterviewPrompt[]> {
  const briefs = await Promise.all(prompts.map((p) => briefFor(p).catch(() => null)));
  return prompts.map((p, i) => (briefs[i] ? { ...p, keyPoints: briefs[i]!.keyPoints, sources: briefs[i]!.sources } : p));
}

/**
 * Questions learners reported from their own interviews (approved community experiences) for the
 * subjects a role's bank covers. Exam ids match bank subjects (javascript, react, rag…).
 */
export async function learnerReportedQuestions(subjects: string[], limit = 4): Promise<string[]> {
  if (!subjects.length) return [];
  const lists = await Promise.all(subjects.map((s) => getInterviewExperiences(s, 6).catch(() => [])));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const q of lists.flat().flatMap((e) => e.questions)) {
    const text = q.replace(/\s+/g, ' ').trim();
    const key = text.toLowerCase();
    if (text.length < 12 || text.length > 300 || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= limit) break;
  }
  return out;
}

