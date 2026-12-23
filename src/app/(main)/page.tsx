import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Check } from 'lucide-react';
import { GuestButton } from '@/components/auth/guest-button';
import { MascotFace } from '@/components/brand/mascot-face';
import { Reveal } from '@/components/common/reveal';
import { ExamFaq } from '@/components/exam-hub/exam-faq';
import { ExamCatalog } from '@/components/marketing/exam-catalog';
import { FeatureStories } from '@/components/marketing/feature-stories';
import { HeroBackdrop } from '@/components/marketing/hero-backdrop';
import { MarkConstruction } from '@/components/marketing/mark-construction';
import { ProductSequence } from '@/components/marketing/product-sequence';
import { JsonLd } from '@/components/seo/json-ld';
import { Button } from '@/components/ui/button';
import { serif } from '@/lib/fonts';
import { LANDING_FAQ } from '@/lib/landing-faq';
import { examListLd, faqLd, graph, LANDING_DESCRIPTION, LANDING_TITLE } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { listExams } from '@/server/exams';
import { getUser } from '@/server/session';

// No openGraph here: the share card and its title follow from the root layout and this title.
export const metadata: Metadata = {
  title: { absolute: LANDING_TITLE },
  description: LANDING_DESCRIPTION,
  alternates: { canonical: '/' },
};


export default async function LandingPage() {
  const user = await getUser();
  if (user) redirect('/dashboard');
  const exams = await listExams();
  const totalQuestions = exams.reduce((a, e) => a + e.questionCount, 0);

  return (
    <div className="relative overflow-x-clip">
      <JsonLd data={graph(examListLd(exams), faqLd(LANDING_FAQ))} />

      {/* Hero */}
      <section className="relative">
        <HeroBackdrop />

        <div className="relative mx-auto max-w-5xl px-4 pt-24 text-center sm:px-6 sm:pt-36">
          {/* One warm pool of light behind the headline; it doesn't move. */}
          <div aria-hidden className="pointer-events-none absolute top-8 left-1/2 h-[26rem] w-[min(48rem,140vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,oklch(0.75_0.17_58/0.16),transparent)]" />
          <Reveal>
            <h1 className="relative text-[3.2rem] leading-[0.95] font-semibold tracking-[-0.045em] sm:text-7xl lg:text-[6.75rem]">
              Prep like it&apos;s
              <br />
              <span className={cn(serif.className, 'text-ember pr-3 text-[1.08em] font-normal tracking-[-0.02em]')}>exam day.</span>
            </h1>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
              Mocks that follow the official blueprint, an explanation for every option, and a readiness score that tells you when to book.
              For certifications, technical subjects and interviews.
            </p>
          </Reveal>
          <Reveal delay={0.18} className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Button asChild variant="premium" size="xl" className="px-7">
              <Link href="/sign-up">Start practising free <ArrowRight data-icon="inline-end" /></Link>
            </Button>
            <Button asChild variant="ghost" size="xl" className="glass px-7">
              <Link href="#catalogue">Explore exams</Link>
            </Button>
          </Reveal>
          <Reveal delay={0.24}>
            <p className="mt-6 text-sm text-muted-foreground">
              Free to start · no card needed{totalQuestions > 0 && ` · ${totalQuestions.toLocaleString('en-IN')} questions`}
            </p>
          </Reveal>
        </div>

        {/* The sequence centres itself in a full-height sticky frame, which already leaves room above it. */}
        <div className="mt-6 motion-reduce:mt-20">
          <ProductSequence />
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-16 pt-24 pb-12 sm:pt-32 lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading title="From first question to exam day." className="mb-10 lg:mb-0">
            PrepMonkey always shows you one next step, so your time goes into practising, not planning.
          </SectionHeading>
        </div>
        {/* Full width on desktop: the pinned track slides edge to edge. */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:max-w-none lg:px-0">
          <FeatureStories />
        </div>
      </section>

      {/* The guide */}
      <section id="guide" className="relative scroll-mt-16 border-y bg-section-alt py-24 sm:py-32">
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-4 sm:px-6 md:grid-cols-2 lg:gap-24">
          <MarkConstruction className="mx-auto w-full max-w-sm" />
          <div>
            <SectionHeading title="A tutor on every question." align="left">
              Stuck on a question? Ask the PrepMonkey tutor about the exact one in front of you. It explains the idea behind it and what each option misses, then gets out of the way.
            </SectionHeading>
            <ul className="mt-8 divide-y border-y">
              {[
                ['Explains the reasoning', 'Not just the answer key: why the right option is right and why the others fall short.'],
                ['Knows your blueprint', 'Answers in terms of the exam and skill you are studying, at your level.'],
                ['Stays out of mocks', 'Timed mocks run like the real exam, with no hints, so your score means something.'],
              ].map(([t, d], i) => (
                <Reveal key={t} delay={i * 0.08} className="flex gap-3.5 py-4">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-ink" strokeWidth={2.5} />
                  <div>
                    <div className="font-medium">{t}</div>
                    <div className="mt-0.5 text-sm text-muted-foreground">{d}</div>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Catalogue */}
      {exams.length > 0 && (
        <section id="catalogue" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-24 sm:px-6 sm:py-32">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <SectionHeading title="What will you prep today?" align="left">
              Every exam starts with a free diagnostic.
            </SectionHeading>
          </div>
          <ExamCatalog exams={exams} />
        </section>
      )}

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-4 pb-12 sm:px-6 sm:pb-16">
        <Reveal>
          <ExamFaq faqs={LANDING_FAQ} id="landing-faq" title="Questions, answered honestly." titleClassName="mb-12 text-center text-4xl tracking-[-0.04em] text-balance sm:text-5xl" />
        </Reveal>
      </section>

      {/* Final CTA. The negative bottom margin cancels the footer's top margin, so the glow runs into it. */}
      <section id="start" className="relative -mb-24 overflow-hidden pt-24 pb-32 sm:pt-32">
        <div aria-hidden className="absolute top-1/2 left-1/2 h-[36rem] w-[56rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,oklch(0.72_0.17_55/0.22),transparent)]" />
        <Reveal className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <div className="relative mx-auto size-36 sm:size-44">
            <div aria-hidden className="absolute inset-3 rounded-full border border-primary/25 bg-background/60" />
            <MascotFace className="relative size-full p-4" title="The PrepMonkey guide" />
          </div>
          <h2 className="mt-8 text-5xl leading-[0.95] font-semibold tracking-[-0.045em] sm:text-7xl">
            Walk in <span className={cn(serif.className, 'text-ember pr-2 font-normal tracking-[-0.02em]')}>ready.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">Create a free account in seconds, or try it as a guest. Your progress follows you when you sign up.</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button asChild variant="premium" size="xl" className="px-7"><Link href="/sign-up">Create free account <ArrowRight data-icon="inline-end" /></Link></Button>
            <GuestButton variant="ghost" size="xl" className="glass px-7">Try it as a guest</GuestButton>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

function SectionHeading({ title, children, align = 'center', className }: {
  title: string; children?: React.ReactNode; align?: 'center' | 'left'; className?: string;
}) {
  return (
    <Reveal className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl', className)}>
      <h2 className="text-4xl leading-[1.02] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{children}</p>}
    </Reveal>
  );
}
