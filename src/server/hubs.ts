import 'server-only';
import type { ExamConfig } from '@/lib/engine/types';
import { getExam, getSampleQuestions, getStudyNotes, listExams, type ExamCard } from '@/server/exams';

export interface HubExam extends ExamCard {
  config: ExamConfig;
  samples: number;
  /** skills with reviewed study notes, in blueprint order */
  notes: { id: string; name: string }[];
}

/**
 * Every published exam in the given categories, with what its hub entry links to: the exam page,
 * its public sample questions and its study notes. All cached catalogue reads.
 */
export async function hubExams(categories: ExamCard['category'][]): Promise<HubExam[]> {
  const exams = (await listExams()).filter((e) => categories.includes(e.category));
  const full = await Promise.all(exams.map(async (e) => {
    const [ex, samples, notes] = await Promise.all([getExam(e.id), getSampleQuestions(e.id), getStudyNotes(e.id)]);
    if (!ex) return null;
    // Only reviewed notes are linked: the same rule the sitemap follows.
    const reviewed = ex.config.skills.filter((s) => notes[s.id] && notes[s.id].source !== 'ai').map((s) => ({ id: s.id, name: s.name }));
    return { ...e, config: ex.config, samples: samples.length, notes: reviewed };
  }));
  return full.filter((e) => e !== null);
}
