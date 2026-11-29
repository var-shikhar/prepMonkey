import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { sampleQuestionsTitle } from '@/lib/seo';
import { getExam, getSampleQuestions } from '@/server/exams';

export const alt = 'Free sample questions with answers on PrepMonkey';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** Share card for the public sample questions: what they cover and that they're free. */
export default async function SampleQuestionsOpengraphImage({ params }: { params: Promise<{ examId: string }> }) {
  const found = await getExam((await params).examId);
  const ex = found?.isPublished ? found : null;
  const count = ex ? (await getSampleQuestions(ex.id)).length : 0;
  return ogCard({
    pill: ex?.code ?? 'Sample questions',
    title: ex ? sampleQuestionsTitle(ex) : 'Sample questions with answers',
    chips: [...(count ? [`${count} free questions`] : []), 'Answers explained', 'No sign-up needed'],
  });
}
