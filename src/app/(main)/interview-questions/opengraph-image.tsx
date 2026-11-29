import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { examSubject } from '@/lib/seo';
import { listExams } from '@/server/exams';

export const alt = 'Developer interview questions and answers on PrepMonkey';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function InterviewQuestionsOpengraphImage() {
  const subjects = (await listExams()).filter((e) => e.category === 'interview').map(examSubject);
  return ogCard({
    pill: 'Interview questions',
    title: 'Developer interview questions and answers',
    subtitle: 'Free samples, then timed mock tests that explain every option',
    chips: subjects.filter((s) => s.length <= 14).slice(0, 5),
  });
}
