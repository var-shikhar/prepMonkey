import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Clock, FileQuestion } from 'lucide-react';
import { Reveal } from '@/components/common/reveal';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbLd, collectionLd, examSubject, graph, HOME_CRUMB, INTERVIEW_HUB_TITLE, pageOpenGraph, sampleQuestionsTitle } from '@/lib/seo';
import { hubExams, type HubExam } from '@/server/hubs';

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
        <p className="max-w-3xl text-lg text-muted-foreground">
          Pick a topic to read free sample questions with the answer and an explanation for every option, no sign-up needed.
          When you are ready, take a timed mock test on the same topic and see which areas need work.
        </p>
      </Reveal>

      {interviews.length > 0 && <TopicGrid id="interview" title="Interview prep by topic" exams={interviews} />}
      {quizzes.length > 0 && <TopicGrid id="quizzes" title="Subject quizzes" exams={quizzes} />}
    </div>
  );
}

function TopicGrid({ id, title, exams }: { id: string; title: string; exams: HubExam[] }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-heading text-2xl font-semibold tracking-[-0.02em]">{title}</h2>
      <ul className="grid gap-4 md:grid-cols-2">
        {exams.map((e) => (
          <li key={e.id} className="glass flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
            <div className="space-y-1.5">
              <h3 className="font-heading text-xl font-semibold tracking-[-0.02em]">
                <Link href={`/exams/${e.id}`} className="hover:text-primary">{examSubject(e)} {e.category === 'interview' ? 'interview questions' : 'quiz'}</Link>
              </h3>
              {e.meta.tagline && <p className="text-sm text-muted-foreground">{e.meta.tagline}</p>}
            </div>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Covers:</span> {e.config.domains.map((d) => d.name).join(' · ')}
            </p>
            <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {e.samples > 0 && (
                <Link href={`/exams/${e.id}/sample-questions`} className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                  <FileQuestion className="size-4" /> {e.samples} questions with answers
                </Link>
              )}
              <Link href={`/exams/${e.id}`} className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
                <Clock className="size-4" /> {e.config.itemCount}-question mock test, {e.config.timeLimitMinutes} min <ArrowRight className="size-3.5" />
              </Link>
              {e.notes.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground"><BookOpen className="size-4" /> {e.notes.length} study notes</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
