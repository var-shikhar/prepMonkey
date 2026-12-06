import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Check } from 'lucide-react';
import { MascotFace } from '@/components/brand/mascot-face';
import { Reveal } from '@/components/common/reveal';
import { ExamFaq } from '@/components/exam-hub/exam-faq';
import { ExamCatalog } from '@/components/marketing/exam-catalog';
import { FeatureStories } from '@/components/marketing/feature-stories';
import { MarkConstruction } from '@/components/marketing/mark-construction';
import { SubjectMarquee } from '@/components/marketing/subject-marquee';
import { TryQuestion, type TryItem } from '@/components/marketing/try-question';
import { JsonLd } from '@/components/seo/json-ld';
import { Button } from '@/components/ui/button';
import { LANDING_FAQ } from '@/lib/landing-faq';
import { FREE_FEATURES, PRO_FEATURES } from '@/lib/plans';
import { examListLd, faqLd, graph, LANDING_DESCRIPTION, LANDING_TITLE } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { getProPrice } from '@/server/billing';
import { getExam, getSampleQuestions, listExams, type ExamCard } from '@/server/exams';
import { getUser } from '@/server/session';

// No openGraph here: the share card and its title follow from the root layout and this title.
export const metadata: Metadata = {
  title: { absolute: LANDING_TITLE },
  description: LANDING_DESCRIPTION,
  alternates: { canonical: '/' },
};

const CATEGORY_LABEL = { certification: 'Certifications', quiz: 'Subject quizzes', interview: 'Interview prep' } as const;

export default async function LandingPage() {
  const user = await getUser();
  if (user) redirect('/dashboard');
  const [exams, proPrice] = await Promise.all([listExams(), getProPrice()]);
  const totalQuestions = exams.reduce((a, e) => a + e.questionCount, 0);
  const tryItems = await pickTryItems(exams);

  return (
    <div className="relative overflow-x-clip">
      <JsonLd data={graph(examListLd(exams), faqLd(LANDING_FAQ))} />

      {/* Hero: the pitch on the left, a real question to answer on the right. */}
      <section className="mx-auto grid max-w-6xl items-start gap-12 px-4 pt-14 pb-20 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-24 lg:pb-28">
        <Reveal className="lg:pt-6">
          <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">
            Mock exams · Certifications · Tech interviews
          </p>
          <h1 className="mt-5 text-[2.9rem] leading-[0.98] font-semibold tracking-[-0.045em] text-balance sm:text-6xl lg:text-[4.6rem]">
            Prep like it&apos;s <span className="text-primary">exam day.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Mocks that follow the official blueprint, an explanation for every option, and a readiness score that tells you when to book.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="xl" className="px-6">
              <Link href="/sign-up">Start practising free <ArrowRight data-icon="inline-end" /></Link>
            </Button>
            <Button asChild variant="outline" size="xl" className="px-6">
              <Link href="#catalogue">Browse exams</Link>
            </Button>
          </div>
          <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t pt-6">
            <HeroFact label="questions">{totalQuestions.toLocaleString('en-IN')}</HeroFact>
            <HeroFact label="exams and subjects">{exams.length}</HeroFact>
            <HeroFact label="to start">Free</HeroFact>
          </dl>
        </Reveal>
        {tryItems.length > 0 && (
          <Reveal delay={0.08}>
            <p className="mb-3 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Try one.</span> No account needed.
            </p>
            <TryQuestion items={tryItems} />
          </Reveal>
        )}
      </section>

      {/* Everything you can practise */}
      {exams.length > 0 && (
        <section aria-labelledby="practise-for" className="border-t pt-16 pb-12 sm:pt-20">
          <div className="mx-auto mb-12 flex max-w-6xl flex-wrap items-end justify-between gap-6 px-4 sm:px-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">Practise for</p>
              <h2 id="practise-for" className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
                {exams.length} exams and subjects, <span className="text-muted-foreground">one place.</span>
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map((c) => {
                const n = exams.filter((e) => e.category === c).length;
                return n > 0 && (
                  <span key={c} className="rounded-full border px-3.5 py-1.5 text-sm">
                    <span className="font-semibold">{n}</span> <span className="text-muted-foreground">{CATEGORY_LABEL[c]}</span>
                  </span>
                );
              })}
            </div>
          </div>
          <SubjectMarquee
            items={exams.map((e) => ({ href: `/exams/${e.id}`, label: e.title, code: e.code, kind: { certification: 'Certification', quiz: 'Quiz', interview: 'Interview prep' }[e.category], accent: e.meta.accent }))}
          />
        </section>
      )}


      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-16 py-20 sm:py-24 lg:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="How it works" title="From first question to exam day.">
            PrepMonkey always shows you one next step, so your time goes into practising, not planning.
          </SectionHeading>
        </div>
        <div className="mx-auto mt-12 max-w-6xl px-4 sm:px-6">
          <FeatureStories />
        </div>
      </section>

      {/* The guide */}
      <section id="guide" className="relative scroll-mt-16 border-y bg-section-alt py-20 sm:py-24 lg:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-16 px-4 sm:px-6 md:grid-cols-2 lg:gap-24">
          <MarkConstruction className="mx-auto w-full max-w-sm" />
          <div>
            <SectionHeading eyebrow="Your guide" title="A tutor on every question." align="left">
              Stuck on a question? Ask the PrepMonkey tutor about the exact one in front of you. It explains the idea behind it and what each option misses, then gets out of the way.
            </SectionHeading>
            <ul className="mt-8 divide-y border-y">
              {[
                ['Explains the reasoning', 'Not just the answer key: why the right option is right and why the others fall short.'],
                ['Knows your blueprint', 'Answers in terms of the exam and skill you are studying, at your level.'],
                ['Stays out of mocks', 'Timed mocks run like the real exam, with no hints, so your score means something.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4 py-4">
                  <span className="mt-0.5 font-mono text-xs text-primary">0{i + 1}</span>
                  <div>
                    <div className="font-medium">{t}</div>
                    <div className="mt-0.5 text-sm text-muted-foreground">{d}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Catalogue */}
      {exams.length > 0 && (
        <section id="catalogue" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-20 sm:py-24 lg:py-28 sm:px-6">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
            <SectionHeading eyebrow="Catalogue" title="What will you prep today?" align="left">
              Every exam starts with a free diagnostic.
            </SectionHeading>
          </div>
          <ExamCatalog exams={exams} />
        </section>
      )}

      {/* Plans */}
      <section id="plans" className="mx-auto max-w-5xl scroll-mt-16 px-4 py-20 sm:py-24 lg:py-28 sm:px-6">
        <SectionHeading eyebrow="Pricing" title="Free to start. Pro when it counts." className="mb-14 sm:mb-16">
          Every exam, drill and explanation is free. Upgrade for unlimited full mocks and more AI coaching.
        </SectionHeading>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col rounded-2xl border bg-card p-8">
            <h3 className="text-lg font-semibold">Free</h3>
            <p className="mt-1 text-sm text-muted-foreground">Everything you need to practise properly.</p>
            <ul className="mt-7 flex-1 space-y-3 text-sm">
              {FREE_FEATURES.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{f}</li>)}
            </ul>
            <Button asChild variant="outline" size="xl" className="mt-8 w-full"><Link href="/sign-up">Start free</Link></Button>
          </div>
          <div className="relative rounded-2xl border-2 border-primary bg-card">
            <div className="relative flex h-full flex-col p-8">
              <h3 className="relative flex items-center gap-2 text-lg font-semibold">Pro <span className="rounded-full bg-primary/12 px-2 py-0.5 text-xs font-medium text-primary">For exam month</span></h3>
              <p className="relative mt-1 text-sm text-muted-foreground">Practise without limits.</p>
              {proPrice && (
                <p className="relative mt-5 font-heading text-4xl font-semibold tracking-[-0.03em]">
                  {formatPrice(proPrice)}<span className="ml-1 text-sm font-normal text-muted-foreground">/ {proPrice.interval}</span>
                </p>
              )}
              <ul className="relative mt-7 flex-1 space-y-3 text-sm">
                {PRO_FEATURES.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{f}</li>)}
              </ul>
              <Button asChild size="xl" className="relative mt-8 w-full"><Link href="/sign-up?next=/pricing">Start free, upgrade any time <ArrowRight data-icon="inline-end" /></Link></Button>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-20 sm:py-24 lg:py-28 sm:px-6">
        <ExamFaq faqs={LANDING_FAQ} id="landing-faq" title="Questions, answered honestly." titleClassName="mb-10 text-4xl tracking-[-0.04em] text-balance sm:text-5xl" />
      </section>

      {/* Final CTA */}
      <section id="start" className="-mb-24 border-t bg-section-alt">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-4 py-20 sm:px-6 sm:py-24 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-6">
            <MascotFace className="size-20 shrink-0 sm:size-24" title="The PrepMonkey guide" />
            <div>
              <h2 className="text-4xl leading-[1] font-semibold tracking-[-0.045em] sm:text-5xl">Walk in ready.</h2>
              <p className="mt-3 max-w-md text-muted-foreground">Start with a free 15-question diagnostic, or try it as a guest. Your progress follows you when you sign up.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="xl" className="px-6"><Link href="/sign-up">Create free account <ArrowRight data-icon="inline-end" /></Link></Button>
            <Button asChild variant="outline" size="xl" className="px-6"><Link href="/sign-in">Sign in</Link></Button>
          </div>
        </div>
      </section>
    </div>
  );
}

const formatPrice = (p: { amount: number; currency: string }) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: p.currency, maximumFractionDigits: p.amount % 1 ? 2 : 0 }).format(p.amount);

function SectionHeading({ eyebrow, title, children, align = 'center', className }: {
  eyebrow: string; title: string; children?: React.ReactNode; align?: 'center' | 'left'; className?: string;
}) {
  return (
    <div className={cn(align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl', className)}>
      <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-4 text-4xl leading-[1.02] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{children}</p>}
    </div>
  );
}

function HeroFact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="font-heading text-2xl font-semibold tracking-[-0.03em] tabular-nums">{children}</dd>
      <dd className="mt-0.5 text-xs text-muted-foreground">{label}</dd>
    </div>
  );
}

const TRY_COUNT = 5;

/**
 * Short, plain multiple-choice samples for the hero, one per exam, certifications
 * first. Short because the card sits beside the headline; no code blocks, so it
 * reads at a glance on a phone. Built from the cached sample-question reads.
 */
async function pickTryItems(exams: ExamCard[]): Promise<TryItem[]> {
  const order = { certification: 0, quiz: 1, interview: 2 } as const;
  const candidates = [...exams].filter((e) => e.questionCount > 0).sort((a, b) => order[a.category] - order[b.category]).slice(0, TRY_COUNT + 3);
  const picked = await Promise.all(candidates.map(async (e): Promise<TryItem | null> => {
    const [ex, samples] = await Promise.all([getExam(e.id), getSampleQuestions(e.id)]);
    const fits = samples
      .filter((q) => (q.type === 'single' || q.type === 'truefalse') && q.options.every((o) => o.why || o.correct))
      .filter((q) => !q.stem.includes('```') && q.stem.length <= 240 && q.options.every((o) => o.text.length <= 120))
      .sort((a, b) => a.stem.length - b.stem.length)[0];
    if (!fits) return null;
    const domain = ex?.config.domains.find((d) => d.id === fits.domain)?.name;
    return { examId: e.id, examCode: e.code, domain, question: fits };
  }));
  return picked.filter((x): x is TryItem => x !== null).slice(0, TRY_COUNT);
}
