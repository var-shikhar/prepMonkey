'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Check, ChevronDown, Flame, Sun, X } from 'lucide-react';
import { toast } from 'sonner';
import { BadgeCelebration } from '@/components/achievements/badge-celebration';
import { RichText } from '@/components/player/rich-text';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import type { BadgeDef } from '@/lib/badges';
import type { PublicQuestion, RevealedQuestion } from '@/lib/engine/sanitize';
import { cn } from '@/lib/utils';

export interface DailyView {
  examId: string;
  examCode: string;
  day: string;
  question: PublicQuestion;
  result: null | { selected: string[]; correct: boolean; revealed: RevealedQuestion; stats: { answered: number; percentCorrect: number | null } };
  run: number;
}

// A clock that ticks once a minute; null on the server so the first render matches.
const subscribeMinute = (onChange: () => void) => { const t = setInterval(onChange, 60_000); return () => clearInterval(t); };
const currentMinute = () => Math.floor(Date.now() / 60_000);

/** Hours and minutes until the next UTC midnight, when a new question appears. */
function useUntilTomorrow() {
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, () => null);
  if (minute === null) return null;
  const now = minute * 60_000;
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.round((next.getTime() - now) / 60_000));
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
}

export function DailyQuestion({ initial }: { initial: DailyView }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [chosen, setChosen] = useState<string[]>([]);
  const [badges, setBadges] = useState<BadgeDef[]>([]);
  const until = useUntilTomorrow();
  const q = state.question;
  const multi = q.type === 'multi';
  const done = state.result;
  // Answered on an earlier visit: start closed so it doesn't push the rest of Home down.
  // Answered just now: stay open so the explanation can be read, then close it by hand.
  const [open, setOpen] = useState(!initial.result);

  const send = useMutation({
    mutationFn: () => api.post<DailyView & { badges: BadgeDef[] }>('/api/daily', { examId: state.examId, selected: chosen }),
    onSuccess: (res) => {
      setState(res);
      setBadges(res.badges);
      toast.success(res.result?.correct ? 'Correct! Streak kept for today.' : 'Not quite, but it still counts for your streak.');
      router.refresh(); // header streak, XP and quest
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not send your answer.'),
  });

  function toggle(id: string) {
    if (done) return;
    setChosen((c) => (multi ? (c.includes(id) ? c.filter((x) => x !== id) : c.length < q.select ? [...c, id] : c) : [id]));
  }

  const revealed = new Map(done?.revealed.options.map((o) => [o.id, o]) ?? []);
  const ready = multi ? chosen.length === q.select : chosen.length === 1;

  return (
    <Collapsible asChild open={open} onOpenChange={setOpen}>
      <section id="daily" className="glass scroll-mt-24 rounded-3xl">
        <CollapsibleTrigger className="group flex w-full items-center gap-3 rounded-3xl p-5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-6">
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-primary-ink uppercase">
                <Sun className="size-4" /> Question of the day · {state.examCode}
              </span>
              {done && (
                <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', done.correct ? 'bg-success/12 text-success' : 'bg-wash text-muted-foreground')}>
                  {done.correct ? <Check className="size-3.5" /> : <X className="size-3.5" />} {done.correct ? 'Correct' : 'Answered'}
                </span>
              )}
              {state.run > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary-ink">
                  <Flame className="size-3.5" /> {state.run} days in a row
                </span>
              )}
            </span>
            {!open && (
              <span className="block text-xs text-muted-foreground">
                {done ? `Done for today${until ? ` · next question in ${until}` : ''} · tap to review` : 'One question, a few seconds · counts toward your streak'}
              </span>
            )}
          </span>
          <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
          <span className="sr-only">{open ? 'Hide' : 'Show'} the question of the day</span>
        </CollapsibleTrigger>

        <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down motion-reduce:animate-none">
          <div className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6">
            <RichText text={q.stem} className="text-[0.95rem]" />
            {multi && !done && <p className="text-xs text-muted-foreground">Choose {q.select}.</p>}

            <ul className="space-y-2" role={multi ? 'group' : 'radiogroup'} aria-label="Answer options">
              {q.options.map((o) => {
                const r = revealed.get(o.id);
                const picked = done ? done.selected.includes(o.id) : chosen.includes(o.id);
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      role={multi ? 'checkbox' : 'radio'}
                      aria-checked={picked}
                      disabled={Boolean(done) || send.isPending}
                      onClick={() => toggle(o.id)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors',
                        !done && (picked ? 'border-primary bg-primary/8' : 'hover:border-primary/40 hover:bg-wash'),
                        done && r?.correct && 'border-success/60 bg-success/10',
                        done && picked && !r?.correct && 'border-destructive/50 bg-destructive/8',
                        done && !picked && !r?.correct && 'opacity-70',
                      )}
                    >
                      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[0.65rem]', picked && !done && 'border-primary bg-primary text-primary-foreground', multi && 'rounded-md')}>
                        {done ? (r?.correct ? <Check className="size-3.5 text-success" /> : picked ? <X className="size-3.5 text-destructive" /> : null) : picked ? <Check className="size-3" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <RichText text={o.text} />
                        {done && r?.why && (picked || r.correct) && <span className="mt-1 block text-xs text-muted-foreground">{r.why}</span>}
                      </span>
                      {done && (r?.correct || picked) && <span className="sr-only">{r?.correct ? 'Correct answer' : 'Your answer, incorrect'}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>

            {done ? (
              <div className="space-y-3">
                <div className={cn('rounded-2xl px-4 py-3 text-sm', done.correct ? 'bg-success/10' : 'bg-wash')}>
                  <p className="font-semibold">{done.correct ? 'You got it.' : 'Not this time.'}</p>
                  <RichText text={done.revealed.explanation} className="mt-1 text-muted-foreground" />
                </div>
                <p className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {done.stats.percentCorrect === null ? 'You were the first today.' : `${done.stats.percentCorrect}% of ${done.stats.answered} learner${done.stats.answered === 1 ? '' : 's'} got this right today.`}
                  </span>
                  {until && <span>New question in {until}</span>}
                </p>
                <BadgeCelebration badges={badges} compact />
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Close</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Counts toward your streak · +5 bonus XP</p>
                <Button onClick={() => send.mutate()} disabled={!ready || send.isPending}>
                  {send.isPending && <Spinner />} Check answer
                </Button>
              </div>
            )}
          </div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
}
