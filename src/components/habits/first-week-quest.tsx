import Link from 'next/link';
import { Check, ChevronRight, Sprout } from 'lucide-react';
import type { QuestStep } from '@/lib/quest';
import { cn } from '@/lib/utils';

/** Five small steps for a new learner; finishing them earns the "Week one" badge. */
export function FirstWeekQuest({ steps, done, total, examId }: { steps: QuestStep[]; done: number; total: number; examId: string | null }) {
  const hub = examId ? `/exams/${examId}` : '/explore';
  const href: Record<string, string | null> = { diagnostic: hub, ten: hub, daily: '#daily', mock: hub, streak: null };
  const next = steps.find((s) => !s.done);
  return (
    <section className="glass space-y-4 rounded-3xl p-5 sm:p-6" aria-labelledby="quest-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-primary-ink uppercase"><Sprout className="size-4" /> First-week quest</p>
          <h2 id="quest-title" className="mt-1 font-heading text-lg font-semibold tracking-[-0.02em]">{done} of {total} done. Finish all five for the 🌱 Week one badge.</h2>
        </div>
      </div>
      <div className="flex gap-1.5" aria-hidden>
        {steps.map((s) => <span key={s.id} className={cn('h-1.5 flex-1 rounded-full', s.done ? 'bg-primary' : 'bg-wash')} />)}
      </div>
      <ol className="divide-y divide-hairline">
        {steps.map((s, i) => {
          const link = !s.done ? href[s.id] : null;
          const body = (
            <>
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold', s.done ? 'border-primary bg-primary text-primary-foreground' : s === next ? 'border-primary text-primary-ink' : 'text-muted-foreground')}>
                {s.done ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm font-medium', s.done && 'text-muted-foreground line-through decoration-muted-foreground/50')}>{s.label}</span>
                {!s.done && <span className="block text-xs text-muted-foreground">{s.hint}</span>}
              </span>
              {link && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
              <span className="sr-only">{s.done ? '(done)' : '(to do)'}</span>
            </>
          );
          return (
            <li key={s.id}>
              {link ? (
                <Link href={link} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-wash">{body}</Link>
              ) : (
                <div className="flex items-center gap-3 py-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
