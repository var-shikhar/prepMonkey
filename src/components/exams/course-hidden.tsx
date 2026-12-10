import Link from 'next/link';
import { ArrowRight, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Shown to learners enrolled in a course an admin has hidden. Nothing of theirs is deleted;
 * the course just can't be opened until it returns, so we point them to the catalog instead.
 */
export function CourseHiddenNotice({ courses, className }: { courses: { code: string; title: string }[]; className?: string }) {
  if (!courses.length) return null;
  const one = courses.length === 1 ? courses[0] : null;
  return (
    <section role="status" className={cn('glass flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6', className)}>
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl border border-hairline-strong bg-wash text-muted-foreground"><EyeOff className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {one ? <>{one.title} ({one.code}) is unavailable for now</> : <>{courses.length} of your courses are unavailable for now</>}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {one ? 'It' : <>{courses.map((c) => c.code).join(', ')}</>} {one ? 'has' : 'have'} been taken down while we work on {one ? 'it' : 'them'}.
          Your answers, scores and certificates are kept. Until then, pick a similar course from the catalog.
        </p>
      </div>
      <Button asChild variant="outline" className="shrink-0"><Link href="/explore">Find a course <ArrowRight data-icon="inline-end" /></Link></Button>
    </section>
  );
}
