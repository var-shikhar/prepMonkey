import Link from 'next/link';
import { Compass, Plus } from 'lucide-react';
import { getSkillResources } from '@/server/resources';
import { ResourceLinks } from './resource-links';

/** The study page's "Further reading": editors' picks and approved community links for one skill. */
export async function SkillResources({ examId, skillId, skillName }: { examId: string; skillId: string; skillName: string }) {
  const items = await getSkillResources(examId, skillId);
  const suggest = `/contribute?kind=resource&exam=${encodeURIComponent(examId)}&skill=${encodeURIComponent(skillId)}`;
  return (
    <section className="space-y-3" aria-labelledby="further-reading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="further-reading" className="flex items-center gap-2 font-heading text-xl font-semibold tracking-[-0.02em]">
          <Compass className="size-5 text-primary-ink" /> Further reading
        </h2>
        <Link href={suggest} className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink hover:underline"><Plus className="size-3.5" /> Suggest a resource</Link>
      </div>
      {items.length > 0 ? (
        <ResourceLinks items={items} />
      ) : (
        <p className="glass rounded-2xl px-4 py-3 text-sm text-muted-foreground">
          No extra reading for {skillName} yet. Found a guide, video or cheat sheet that made it click? <Link href={suggest} className="font-medium text-primary-ink hover:underline">Share it</Link> and help the next learner.
        </p>
      )}
    </section>
  );
}
