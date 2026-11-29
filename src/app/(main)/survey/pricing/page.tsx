import type { Metadata } from 'next';
import Link from 'next/link';
import { MascotSays } from '@/components/brand/mascot-mood';
import { PricingSurvey } from '@/components/surveys/pricing-survey';
import { Button } from '@/components/ui/button';
import { defaultCurrency, PRICING_SURVEY_MIN_DAYS } from '@/lib/pricing-survey';
import { getOrCreateProfile } from '@/server/profile';
import { requireUser } from '@/server/session';
import { myPricingAnswers, pricingSurveyStatus } from '@/server/surveys';

export const metadata: Metadata = { title: 'Help us price PrepMonkey', robots: { index: false } };

export default async function PricingSurveyPage() {
  const user = await requireUser('/survey/pricing');
  const [prof, mine, status] = user.isAnonymous ? [null, null, null] : await Promise.all([getOrCreateProfile(user.id), myPricingAnswers(user.id), pricingSurveyStatus(user.id)]);
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <div className="space-y-3">
        <h1 className="font-heading text-3xl font-semibold tracking-[-0.03em]">Help us price PrepMonkey</h1>
        <MascotSays mood="thinking">Everything is free today. If we add a paid Pro plan, what would be fair? 30 seconds, five questions.</MascotSays>
      </div>
      {user.isAnonymous || !prof ? (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5 text-sm">
          <span>Create a free account to answer, so each person is counted once.</span>
          <Button asChild><Link href="/sign-up?next=/survey/pricing">Create account</Link></Button>
        </div>
      ) : !status?.eligible ? (
        <div className="glass space-y-3 rounded-3xl p-5 text-sm">
          <p>
            We ask people who have used PrepMonkey for a few days, so the answers reflect real use. You&apos;ve practised on{' '}
            <strong>{status?.activeDays ?? 0} of {PRICING_SURVEY_MIN_DAYS}</strong> days so far. Come back after a few more days of practice!
          </p>
          <Button asChild variant="outline"><Link href="/dashboard#daily">Practise today</Link></Button>
        </div>
      ) : (
        <section className="glass rounded-3xl p-5 sm:p-6">
          {mine && <p className="mb-4 text-sm text-muted-foreground">You answered before. Change anything and send again.</p>}
          <PricingSurvey initial={mine} defaultCurrency={defaultCurrency(prof.timezone)} />
        </section>
      )}
    </div>
  );
}
