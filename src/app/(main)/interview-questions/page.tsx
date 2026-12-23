import type { Metadata } from 'next';
import { Reveal } from '@/components/common/reveal';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { TopicGrid } from '@/components/seo/topic-grid';
import { breadcrumbLd, collectionLd, examSubject, graph, HOME_CRUMB, INTERVIEW_HUB_TITLE, pageOpenGraph, sampleQuestionsTitle } from '@/lib/seo';
import { hubExams } from '@/server/hubs';

const PATH = '/interview-questions';
const NAME = 'Interview questions';

async function load() {
  const exams = await hubExams(['interview', 'quiz']);
  const subjects = exams.filter((e) => e.category === 'interview').map(examSubject);
  const description = subjects.length
    ? `Free interview questions with answers for ${subjects.slice(0, 5).join(', ')} and more, plus timed mock tests that explain every option.`
    : 'Free interview questions with answers, plus timed mock tests that explain every option.';
  return { exams, description };
}

export async function generateMetadata(): Promise<Metadata> {
  const { description } = await load();
  return { title: INTERVIEW_HUB_TITLE, description, alternates: { canonical: PATH }, openGraph: pageOpenGraph({ title: INTERVIEW_HUB_TITLE, description, path: PATH }) };
}

export default async function InterviewQuestionsPage() {
  const { exams, description } = await load();
  const interviews = exams.filter((e) => e.category === 'interview');
  const quizzes = exams.filter((e) => e.category === 'quiz');
  // Sample pages are the answers people search for; the exam page stands in where an exam has none.
  const items = exams.map((e) => e.samples > 0
    ? { name: sampleQuestionsTitle(e), path: `/exams/${e.id}/sample-questions` }
    : { name: examSubject(e), path: `/exams/${e.id}` });

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <JsonLd data={graph(
        collectionLd({ name: INTERVIEW_HUB_TITLE, description, path: PATH, items }),
        breadcrumbLd([HOME_CRUMB, { name: NAME, path: PATH }]),
      )} />

      <Reveal className="space-y-4">
        <Breadcrumbs items={[{ name: HOME_CRUMB.name, href: HOME_CRUMB.path }, { name: NAME }]} />
        <h1 className="max-w-4xl text-[2.1rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">Developer interview questions and answers</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          Pick a topic to read free sample questions with the answer and an explanation for every option, no sign-up needed.
          When you are ready, take a timed mock test on the same topic and see which areas need work.
        </p>
      </Reveal>

      {interviews.length > 0 && <TopicGrid id="interview" title="Interview prep by topic" exams={interviews} />}
      {quizzes.length > 0 && <TopicGrid id="quizzes" title="Subject quizzes" exams={quizzes} />}
    </div>
  );
}
