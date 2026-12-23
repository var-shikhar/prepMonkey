import Link from 'next/link';
import { ArrowRight, HeartHandshake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { contributionStats } from '@/server/contributions';

/**
 * A card pointing to the Contribute page. With a `userId` (settings) it also shows how
 * many of the learner's contributions are approved and waiting; without one (Help &
 * feedback) it is just the invitation.
 */
export async function ContributeCallout({ userId }: { userId?: string }) {
  const stats = userId ? await contributionStats(userId) : null;
  return (
    <section className="glass flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6" aria-labelledby="contribute-callout">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary-ink"><HeartHandshake className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <h2 id="contribute-callout" className="font-semibold">{stats ? 'Your contributions' : 'Contribute to PrepMonkey'}</h2>
        {stats ? (
          <p className="text-sm text-muted-foreground">
            {stats.total === 0
              ? 'Share a resource, a question or an interview experience. Approved ones are credited to you.'
              : <><b className="text-foreground tabular-nums">{stats.approved}</b> approved{stats.pending ? <> · <span className="tabular-nums">{stats.pending}</span> in review</> : null} · {stats.total} sent in total</>}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Know a great resource, have a question for the bank, or just finished a real interview? Share it with other learners.</p>
        )}
      </div>
      <Button asChild variant="outline" className="w-full sm:w-auto">
        <Link href={stats && stats.total > 0 ? '/contribute?tab=mine' : '/contribute'}>{stats && stats.total > 0 ? 'See them' : 'Contribute'} <ArrowRight data-icon="inline-end" /></Link>
      </Button>
    </section>
  );
}
