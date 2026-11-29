import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { getExam } from '@/server/exams';

export const alt = 'PrepMonkey practice exam';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** The exam's own share card: code, title and format. Unpublished exams get the generic card. */
export default async function ExamOpengraphImage({ params }: { params: Promise<{ examId: string }> }) {
  const found = await getExam((await params).examId);
  const ex = found?.isPublished ? found : null;
  const cfg = ex?.config;
  return ogCard({
    pill: ex?.code ?? 'Practice exams',
    title: ex?.title ?? 'Mock exams, quizzes and interview practice',
    chips: cfg ? [`${cfg.itemCount} questions`, `${cfg.timeLimitMinutes} minutes`, `Pass mark ${cfg.scale.passing}`, 'Every option explained'] : [],
  });
}
