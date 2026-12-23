import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@/components/common/reveal';
import { PageHeader } from '@/components/layout/page-header';
import { PlanBoard } from '@/components/planner/plan-board';
import { Button } from '@/components/ui/button';
import { getPlanView } from '@/server/goal-plan';
import { requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Goal planner' };

export default async function PlannerPage() {
  const user = await requireUser('/planner');
  const plan = await getPlanView(user.id);
  if (plan) return <PlanBoard plan={plan} />;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <PageHeader
        title="A plan that gets you there."
        description="Tell us the goal, the date and the time you have. You get a day-by-day plan across every subject, and it re-plans with you when a week goes sideways."
      />
      <Reveal delay={0.05}>
        <ul className="divide-y divide-hairline border-y border-hairline">
          {[
            { title: 'Built around your goal', body: 'Certifications, interview subjects or both, at the level you are aiming for.' },
            { title: 'Weekly sprints', body: 'Reading, drills and spaced review each day, with a mini mock closing every week.' },
            { title: 'Recovers with you', body: 'Missed a few days? Preview your options and pick one. Nothing moves without you.' },
          ].map((f) => (
            <li key={f.title} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr] sm:gap-6">
              <p className="font-semibold">{f.title}</p>
              <p className="text-muted-foreground">{f.body}</p>
            </li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={0.1}>
        <div className="glass flex flex-col items-stretch gap-4 rounded-3xl border-primary/25 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-heading text-lg font-semibold">Takes about two minutes</p>
            <p className="text-sm text-muted-foreground">
              You can pause, take a break or start over at any time.
            </p>
          </div>
          <Button asChild variant="premium" size="xl"><Link href="/planner/new">Build my plan <ArrowRight data-icon="inline-end" /></Link></Button>
        </div>
      </Reveal>
    </div>
  );
}
