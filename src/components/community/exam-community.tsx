import Link from 'next/link';
import { ArrowRight, Briefcase, Compass, HeartHandshake, MessagesSquare, Users } from 'lucide-react';
import { Reveal } from '@/components/common/reveal';
import { ResourceLinks } from '@/components/resources/resource-links';
import { Button } from '@/components/ui/button';
import { OUTCOMES, type PublicExperience, type PublicResource } from '@/lib/resources';
import { cn } from '@/lib/utils';
import { getExamResources, getInterviewExperiences } from '@/server/resources';

/**
 * The exam page's community half: the best resources per skill, approved interview
 * experiences, and an invitation to contribute. Public data only, so it renders in
 * the first HTML along with the rest of the catalogue page.
 */
export async function ExamCommunity({ examId, code, interview }: { examId: string; code: string; interview?: boolean }) {
  const [resources, experiences] = await Promise.all([getExamResources(examId), getInterviewExperiences(examId)]);
  const contribute = `/contribute?exam=${encodeURIComponent(examId)}`;
  const showExperiences = experiences.length > 0 || interview;

  return (
    <>
      {(resources.bySkill.length > 0 || resources.general.length > 0) && (
        <Reveal>
          <section className="space-y-4" aria-labelledby="exam-resources">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="exam-resources" className="flex items-center gap-2 font-heading text-xl font-semibold tracking-[-0.02em] sm:text-2xl"><Compass className="size-5 text-primary" /> Resources</h2>
                <p className="text-sm text-muted-foreground">The best reading for each {code} topic: official docs, editors&apos; picks and links shared by learners.</p>
              </div>
              <Link href={`${contribute}&kind=resource`} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">Suggest a resource <ArrowRight className="size-3.5" /></Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {resources.general.length > 0 && (
                <div className="glass min-w-0 rounded-3xl p-4 sm:p-5">
                  <h3 className="mb-2 text-sm font-semibold">For the whole exam</h3>
                  <ResourceLinks items={resources.general} dense />
                </div>
              )}
              {resources.bySkill.slice(0, VISIBLE_SKILLS).map((s) => <SkillCard key={s.skillId} examId={examId} s={s} />)}
            </div>
            {/* The rest stay in the HTML (crawlers and find-in-page see them) but fold away on a long page. */}
            {resources.bySkill.length > VISIBLE_SKILLS && (
              <details className="group">
                <summary className="cursor-pointer list-none text-sm font-medium text-primary marker:hidden [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Show resources for {resources.bySkill.length - VISIBLE_SKILLS} more topic{resources.bySkill.length - VISIBLE_SKILLS === 1 ? '' : 's'}</span>
                  <span className="hidden group-open:inline">Show fewer topics</span>
                </summary>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {resources.bySkill.slice(VISIBLE_SKILLS).map((s) => <SkillCard key={s.skillId} examId={examId} s={s} />)}
                </div>
              </details>
            )}
          </section>
        </Reveal>
      )}

      {showExperiences && (
        <Reveal>
          <section className="space-y-4" aria-labelledby="exam-experiences">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="exam-experiences" className="flex items-center gap-2 font-heading text-xl font-semibold tracking-[-0.02em] sm:text-2xl"><MessagesSquare className="size-5 text-primary" /> Interview experiences</h2>
                <p className="text-sm text-muted-foreground">Real {code} interviews, written up by learners and checked by our team.</p>
              </div>
              <Link href={`${contribute}&kind=experience`} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">Share yours <ArrowRight className="size-3.5" /></Link>
            </div>
            {experiences.length > 0 ? (
              <ul className="grid gap-3 md:grid-cols-2">{experiences.map((e) => <ExperienceCard key={e.id} e={e} />)}</ul>
            ) : (
              <p className="glass rounded-3xl px-5 py-4 text-sm text-muted-foreground">No experiences shared yet. Interviewed for a role that tested {code}? Your rounds and questions could help someone prepare.</p>
            )}
          </section>
        </Reveal>
      )}

      <Reveal>
        <section className="glass flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><HeartHandshake className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-lg font-semibold">Help other {code} learners</h2>
            <p className="text-sm text-muted-foreground">Share a resource, write a question or describe an interview. Our team reviews every contribution and credits you by name.</p>
          </div>
          <Button asChild variant="ghost" size="lg" className="glass w-full sm:w-auto"><Link href={contribute}>Contribute <ArrowRight data-icon="inline-end" /></Link></Button>
        </section>
      </Reveal>
    </>
  );
}

const VISIBLE_SKILLS = 4;

function SkillCard({ examId, s }: { examId: string; s: { skillId: string; skillName: string; items: PublicResource[] } }) {
  return (
    <div className="glass min-w-0 rounded-3xl p-4 sm:p-5">
      <h3 className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
        <span className="min-w-0">{s.skillName}</span>
        <Link href={`/exams/${examId}/study/${s.skillId}`} className="shrink-0 text-xs font-medium text-primary hover:underline">Study notes</Link>
      </h3>
      <ResourceLinks items={s.items} dense />
    </div>
  );
}

const OUTCOME_TONE: Record<PublicExperience['outcome'], string> = {
  offer: 'bg-success/15 text-success', rejected: 'bg-destructive/10 text-destructive', pending: 'bg-warning/20 text-warning-foreground dark:text-warning',
  withdrew: 'bg-wash text-muted-foreground', unknown: 'bg-wash text-muted-foreground',
};

function ExperienceCard({ e }: { e: PublicExperience }) {
  return (
    <li className="glass flex min-w-0 flex-col gap-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 font-semibold break-words"><Briefcase className="size-4 shrink-0 text-primary" />{e.level} {e.role}</h3>
          {e.company && <p className="text-sm text-muted-foreground">{e.company}</p>}
        </div>
        {e.outcome !== 'unknown' && <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', OUTCOME_TONE[e.outcome])}>{OUTCOMES[e.outcome]}</span>}
      </div>
      <div>
        <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{e.rounds.length} round{e.rounds.length === 1 ? '' : 's'}</h4>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm">{e.rounds.map((r, i) => <li key={i} className="break-words">{r}</li>)}</ol>
      </div>
      <details className="group text-sm">
        <summary className="cursor-pointer list-none font-medium text-primary marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Show {e.questions.length} question{e.questions.length === 1 ? '' : 's'} asked{e.tips ? ' and tips' : ''}</span>
          <span className="hidden group-open:inline">Hide details</span>
        </summary>
        <ul className="mt-2 list-disc space-y-0.5 pl-5">{e.questions.map((q, i) => <li key={i} className="break-words">{q}</li>)}</ul>
        {e.tips && <p className="mt-2 rounded-2xl bg-wash px-3 py-2 whitespace-pre-line break-words"><span className="font-medium">Tips: </span>{e.tips}</p>}
      </details>
      <p className="mt-auto flex items-center gap-1 text-xs text-muted-foreground"><Users className="size-3" /><span className="font-medium text-foreground/80">Community experience</span> · Shared by {e.sharedBy}</p>
    </li>
  );
}
