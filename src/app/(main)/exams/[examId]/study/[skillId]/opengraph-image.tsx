import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { examLabel } from '@/lib/seo';
import { getExam, getStudyNotes } from '@/server/exams';

export const alt = 'PrepMonkey study notes';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** Share card for a skill's study notes: the skill, its exam and its weight. */
export default async function StudyNoteOpengraphImage({ params }: { params: Promise<{ examId: string; skillId: string }> }) {
  const { examId, skillId } = await params;
  const found = await getExam(examId);
  const ex = found?.isPublished ? found : null;
  const note = ex ? (await getStudyNotes(ex.id))[skillId] : undefined;
  const skill = note ? ex?.config.skills.find((s) => s.id === skillId) : undefined;
  if (!ex || !skill) return ogCard({ pill: 'Study notes', title: 'Study notes with key points and common traps' });
  return ogCard({
    pill: `${examLabel(ex)} study notes`,
    title: skill.name,
    chips: [`${skill.weight}% of the exam`, 'Key points', 'Common traps'],
  });
}
