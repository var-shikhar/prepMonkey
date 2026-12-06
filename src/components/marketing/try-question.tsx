'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, X } from 'lucide-react';
import { RichText } from '@/components/player/rich-text';
import { Button } from '@/components/ui/button';
import type { Question } from '@/lib/engine/types';
import { cn } from '@/lib/utils';

export interface TryItem {
  examId: string;
  examCode: string;
  domain?: string;
  question: Question;
}

const LETTERS = 'ABCDEFGH';

/**
 * One real question from the bank, answerable right on the landing page: pick,
 * check, and read why each option is right or wrong. It is the product itself,
 * not a picture of it. The questions are public samples, so the key is in the props.
 */
export function TryQuestion({ items }: { items: TryItem[] }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState({ right: 0, done: 0 });

  if (!items.length) return null;
  const { examId, examCode, domain, question: q } = items[index];
  const need = q.type === 'multi' ? q.select : 1;
  const keys = q.options.filter((o) => o.correct).map((o) => o.id);
  const right = checked && picked.length === keys.length && picked.every((id) => keys.includes(id));
  const last = index === items.length - 1;

  const pick = (id: string) => {
    if (checked) return;
    if (need === 1) return setPicked([id]);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < need ? [...p, id] : p));
  };
  const check = () => {
    setChecked(true);
    const ok = picked.length === keys.length && picked.every((id) => keys.includes(id));
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), done: s.done + 1 }));
  };
  const next = () => {
    setIndex((i) => (i + 1) % items.length);
    setPicked([]);
    setChecked(false);
  };

  return (
    <div className="rounded-2xl border border-hairline-strong bg-card text-left shadow-[0_1px_0_var(--hairline),0_24px_48px_-32px_oklch(0.3_0.04_50/0.45)]">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3 font-mono text-[0.7rem] tracking-wide text-muted-foreground uppercase">
        <span className="truncate">
          <span className="text-foreground">{examCode}</span>
          {domain && <> · {domain}</>}
        </span>
        <span className="shrink-0 tabular-nums">
          {score.done > 0 ? `${score.right}/${score.done} right` : `Q${index + 1} of ${items.length}`}
        </span>
      </div>

      <div className="space-y-4 p-5">
        <RichText text={q.stem} className="text-[0.95rem] font-medium" />
        {need > 1 && <p className="text-xs text-muted-foreground">Choose {need}.</p>}

        <ul className="space-y-2" role={need === 1 ? 'radiogroup' : 'group'} aria-label="Options">
          {q.options.map((o, i) => {
            const on = picked.includes(o.id);
            const state = !checked ? (on ? 'picked' : 'idle') : o.correct ? 'correct' : on ? 'wrong' : 'dim';
            return (
              <li key={o.id}>
                <button
                  type="button"
                  role={need === 1 ? 'radio' : 'checkbox'}
                  aria-checked={on}
                  disabled={checked}
                  onClick={() => pick(o.id)}
                  className={cn(
                    'flex w-full gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-default',
                    state === 'idle' && 'hover:border-hairline-strong hover:bg-wash',
                    state === 'picked' && 'border-foreground/60 bg-wash',
                    state === 'correct' && 'border-success/60 bg-success/10',
                    state === 'wrong' && 'border-destructive/60 bg-destructive/10',
                    state === 'dim' && 'opacity-60',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-md border font-mono text-xs',
                      state === 'picked' && 'border-foreground bg-foreground text-background',
                      state === 'correct' && 'border-success bg-success text-success-foreground',
                      state === 'wrong' && 'border-destructive bg-destructive text-white',
                    )}
                  >
                    {state === 'correct' ? <Check className="size-3.5" /> : state === 'wrong' ? <X className="size-3.5" /> : LETTERS[i]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <RichText text={o.text} />
                    {checked && o.why && (on || o.correct) && <RichText text={o.why} className="mt-1.5 text-xs text-muted-foreground" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <div aria-live="polite">
          {checked && (
            <div className="space-y-2 border-l-2 border-primary pl-3 text-sm">
              <p className={cn('font-semibold', right ? 'text-success' : 'text-destructive')}>
                {right ? 'Right.' : `Not quite: the answer is ${keys.map((k) => LETTERS[q.options.findIndex((o) => o.id === k)]).join(' and ')}.`}
              </p>
              <RichText text={q.explanation} className="text-muted-foreground" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {!checked ? (
            <Button onClick={check} disabled={picked.length !== need}>Check answer</Button>
          ) : (
            <Button onClick={next} variant="outline">{last ? 'Start over' : 'Try another'} <ArrowRight data-icon="inline-end" /></Button>
          )}
          <Link href={`/exams/${examId}`} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            More {examCode} questions
          </Link>
        </div>
      </div>
    </div>
  );
}
