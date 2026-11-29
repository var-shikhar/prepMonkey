import type { Metadata } from 'next';
import { ContributeCallout } from '@/components/community/contribute-callout';
import { SupportCenter } from '@/components/feedback/support-center';
import { myFeedback } from '@/server/feedback';
import { requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Help & feedback', robots: { index: false } };

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser('/support');
  const [{ tab }, mine] = await Promise.all([searchParams, myFeedback(user.id)]);
  const defaultTab = tab === 'feedback' || tab === 'mine' ? tab : 'ticket';
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-[-0.03em]">Help &amp; feedback</h1>
        <p className="mt-1 text-muted-foreground">Stuck, found a bug, or have an idea? Tell us. A real person reads every message.</p>
      </div>
      <SupportCenter initial={mine} isGuest={Boolean(user.isAnonymous)} defaultTab={defaultTab} />
      <ContributeCallout />
    </div>
  );
}
