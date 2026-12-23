import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@/components/common/reveal';
import { GuestDiagnosticButton } from '@/components/exam-hub/hub-actions';
import { SampleQuestion } from '@/components/exam-hub/sample-question';
import { StartButton } from '@/components/results/start-button';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { breadcrumbLd, examLabel, graph, HOME_CRUMB, pageOpenGraph, sampleQuestionsDescription, sampleQuestionsTitle, sampleQuizLd } from '@/lib/seo';
import { getExam, getPoolCounts, getSampleQuestions } from '@/server/exams';
import { getUser } from '@/server/session';

/** The published exam and its sample questions (cached catalogue reads), or null. */
async function load(examId: string) {
  const ex = await getExam(examId);
  if (!ex?.isPublished) return null;
  const questions = await getSampleQuestions(ex.id);
  return questions.length ? { ex, questions } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ examId: string }> }): Promise<Metadata> {
  const found = await load((await params).examId);
  if (!found) return { title: 'Sample questions not found', robots: { index: false } };
  const { ex, questions } = found;
  const title = sampleQuestionsTitle(ex);
  const description = sampleQuestionsDescription(ex, questions.length);
  const path = `/exams/${ex.id}/sample-questions`;
  return { title, description, alternates: { canonical: path }, openGraph: pageOpenGraph({ title, description, path }) };
}

export default async function SampleQuestionsPage({ params }: { params: Promise<{ examId: string }> }) {
  const found = await load((await params).examId);
  if (!found) notFound();
  const { ex, questions } = found;
  const [pools, user] = await Promise.all([getPoolCounts(ex.id), getUser()]);
  const domainName = new Map(ex.config.domains.map((d) => [d.id, d.name]));
  const path = `/exams/${ex.id}/sample-questions`;
  const label = examLabel(ex);

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <JsonLd data={graph(
        sampleQuizLd(ex, questions),
        breadcrumbLd([HOME_CRUMB, { name: examLabel(ex), path: `/exams/${ex.id}` }, { name: 'Sample questions', path }]),
      )} />

      <Reveal className="space-y-4">
        <Breadcrumbs items={[{ name: HOME_CRUMB.name, href: HOME_CRUMB.path }, { name: label, href: `/exams/${ex.id}` }, { name: 'Sample questions' }]} />
        <h1 className="text-[2rem] leading-[1.08] font-semibold tracking-[-0.035em] sm:text-5xl">{sampleQuestionsTitle(ex)}</h1>
        <p className="text-lg text-muted-foreground">
          {questions.length} questions from the {ex.title} practice bank, spread across its domains. Pick your answer, then see why each option is right or wrong.
        </p>
      </Reveal>

      <ol className="space-y-6">
        {questions.map((q, i) => <SampleQuestion key={q.id} q={q} index={i} domain={domainName.get(q.domain)} />)}
      </ol>

      <section className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/[0.08] via-banana/[0.08] to-transparent p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-semibold">Practise all {pools.bank.toLocaleString('en-US')} {label} questions</h2>
          <p className="text-sm text-muted-foreground">Start with the free 15-question diagnostic. It shows where to focus, and your results carry over if you sign up.</p>
        </div>
        {user
          ? <StartButton variant="premium" size="xl" input={{ examId: ex.id, kind: 'diagnostic' }}>Start the {label} diagnostic <ArrowRight data-icon="inline-end" /></StartButton>
          : <GuestDiagnosticButton examId={ex.id} label={`Start the free ${label} diagnostic`} />}
      </section>
    </div>
  );
}
