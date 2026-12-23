import { BookOpen, ExternalLink, FileText, GraduationCap, Library, PlaySquare, ScrollText, Users, Wrench } from 'lucide-react';
import type { ResourceKind } from '@/db/schema';
import { hostOf, linkRel, RESOURCE_KINDS, type PublicResource } from '@/lib/resources';
import { cn } from '@/lib/utils';

const KIND_ICON: Record<ResourceKind, React.ComponentType<{ className?: string }>> = {
  docs: BookOpen, article: FileText, video: PlaySquare, course: GraduationCap, cheatsheet: ScrollText, tool: Wrench, book: Library,
};

/** Who stands behind a link: the official docs, our editors, or a learner (with credit). */
export function ResourceCredit({ item, className }: { item: Pick<PublicResource, 'origin' | 'sharedBy'>; className?: string }) {
  if (item.origin === 'community') {
    return (
      <span className={cn('inline-flex items-center gap-1 text-muted-foreground', className)}>
        <Users className="size-3" /><span><span className="font-medium text-foreground/80">Community resource</span> · Shared by {item.sharedBy ?? 'a community member'}</span>
      </span>
    );
  }
  return <span className={cn('text-muted-foreground', className)}>{item.origin === 'official' ? 'Official docs' : 'Editor’s pick'}</span>;
}

/**
 * A list of external learning links. Every link opens in a new tab; community links
 * are user content, so they carry rel="nofollow ugc" as well as noopener noreferrer.
 */
export function ResourceLinks({ items, dense = false, className }: { items: PublicResource[]; dense?: boolean; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn(dense ? 'space-y-1.5' : 'grid gap-2 sm:grid-cols-2', className)}>
      {items.map((r) => {
        const Icon = KIND_ICON[r.kind] ?? FileText;
        return (
          <li key={r.id ?? r.url} className="min-w-0">
            <a
              href={r.url}
              target="_blank"
              rel={linkRel(r.origin)}
              className={cn(
                'group flex h-full min-w-0 items-start gap-3 transition-colors',
                dense ? 'rounded-xl px-2 py-1.5 hover:bg-wash' : 'glass rounded-2xl px-4 py-3 hover:border-primary/40',
              )}
            >
              <span className={cn('grid shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-ink', dense ? 'mt-0.5 size-6' : 'mt-0.5 size-8')}>
                <Icon className={dense ? 'size-3.5' : 'size-4'} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start gap-1.5">
                  <span className="min-w-0 text-sm font-medium break-words group-hover:underline">{r.title}</span>
                  <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="sr-only">(opens in a new tab)</span>
                </span>
                {r.description && !dense && <span className="mt-0.5 block text-xs text-muted-foreground">{r.description}</span>}
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.7rem]">
                  <span className="font-medium text-muted-foreground">{RESOURCE_KINDS[r.kind]}</span>
                  <span className="text-muted-foreground/60" aria-hidden>·</span>
                  <span className="truncate text-muted-foreground">{hostOf(r.url)}</span>
                  <span className="text-muted-foreground/60" aria-hidden>·</span>
                  <ResourceCredit item={r} />
                </span>
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
