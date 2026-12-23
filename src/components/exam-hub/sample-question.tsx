'use client';

import { useState } from 'react';
import { Check, CheckCircle2, ChevronDown, RotateCcw, X, XCircle } from 'lucide-react';
import { RichText } from '@/components/player/rich-text';
import { Button } from '@/components/ui/button';
import type { Question } from '@/lib/engine/types';
import { cn } from '@/lib/utils';

const LETTERS = 'ABCDEFGH';

/**
 * A public sample question people can answer in place. One pick (or the last of
 * "choose two") marks it and opens the explanation. The answer and explanation
 * are in the server HTML either way, for crawlers and answer engines.
 */
export function SampleQuestion({ q, index, domain }: { q: Question; index: number; domain?: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const multi = q.type === 'multi';
  const need = multi ? q.select : 1;
  const done = picked.length >= need;

  const options = q.options.map((o, i) => ({ ...o, letter: LETTERS[i] ?? String(i + 1) }));
  const correct = options.filter((o) => o.correct);
  const wrong = options.filter((o) => !o.correct && o.why);
  const right = done && picked.every((id) => correct.some((o) => o.id === id));
  // Most multi-answer stems already say how many to choose.
  const saysHowMany = /\b(choose|select|pick)\s+(two|three|four|\d)\b/i.test(q.stem);

  function pick(id: string) {
    if (done) return;
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
    setPicked(next);
    if (next.length >= need) setOpen(true);
  }

  // Arrow keys would normally select a radio, and here a pick is final: move focus only, Space picks.
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step || multi) return;
    e.preventDefault();
    const inputs = [...(e.currentTarget.closest('fieldset')?.querySelectorAll('input') ?? [])];
    inputs[(inputs.indexOf(e.currentTarget) + step + inputs.length) % inputs.length]?.focus();
  }

  return (
    <li className="glass space-y-4 rounded-3xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-heading text-sm font-semibold text-foreground">Question {index + 1}</span>
        {domain && <span className="rounded-full bg-secondary px-2.5 py-0.5">{domain}</span>}
      </div>
      <RichText text={q.stem} className="font-medium" />
      {multi && !saysHowMany && <p className="text-sm text-muted-foreground">Choose {q.select}.</p>}
      <fieldset aria-label={`Answer options for question ${index + 1}`} className="min-w-0 space-y-2">
        {options.map((o) => {
          const mine = picked.includes(o.id);
          const isKey = done && o.correct;
          const isMiss = done && mine && !o.correct;
          return (
            <label
              key={o.id}
              className={cn(
                'relative flex min-h-11 items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
                !done && 'cursor-pointer hover:border-primary/40 hover:bg-primary/[0.04]',
                mine && !done && 'border-primary bg-primary/[0.07]',
                isKey && 'border-success/60 bg-success/[0.08]',
                isMiss && 'border-destructive/60 bg-destructive/[0.07]',
              )}
            >
              {/* aria-disabled rather than disabled once marked, so keyboard focus stays put. */}
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={`sample-${q.id}`}
                checked={mine}
                aria-disabled={done || undefined}
                onChange={() => pick(o.id)}
                onKeyDown={onKeyDown}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-lg border text-xs font-semibold',
                  mine && !done && 'border-primary bg-primary text-primary-foreground',
                  isKey && 'border-success bg-success text-success-foreground',
                  isMiss && 'border-destructive bg-destructive text-white',
                )}
              >
                {isKey ? <Check className="size-3.5" /> : isMiss ? <X className="size-3.5" /> : o.letter}
              </span>
              <RichText text={o.text} className="min-w-0 flex-1 space-y-2 pt-0.5" />
              {done && mine && <span className="shrink-0 pt-0.5 text-xs text-muted-foreground">Your answer</span>}
            </label>
          );
        })}
      </fieldset>

      <div role="status" className={cn(!done && 'sr-only')}>
        {done && (
          <div className="flex items-center justify-between gap-3">
            <p className={cn('text-sm font-semibold', right ? 'text-success' : 'text-destructive')}>
              {right ? 'Correct.' : `Not quite. The answer is ${correct.map((o) => o.letter).join(' and ')}.`}
            </p>
            <Button variant="ghost" size="sm" className="h-9" onClick={() => { setPicked([]); setOpen(false); }}><RotateCcw /> Try again</Button>
          </div>
        )}
      </div>

      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group rounded-xl bg-wash px-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          {done ? 'Explanation' : 'Show the answer and explanation'}
          <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 pb-4 text-sm animate-in fade-in">
          <p className="flex items-center gap-2 font-semibold text-success">
            <CheckCircle2 aria-hidden className="size-4 shrink-0" />
            Answer: {correct.map((o) => o.letter).join(' and ')}
          </p>
          <RichText text={q.explanation} className="text-muted-foreground" />
          {wrong.length > 0 && (
            <div className="space-y-2">
              <p className="font-semibold">Why the other options are wrong</p>
              <ul className="space-y-2">
                {wrong.map((o) => (
                  <li key={o.id} className="flex gap-2">
                    <XCircle aria-hidden className="mt-1 size-4 shrink-0 text-destructive/70" />
                    <RichText text={`**${o.letter}.** ${o.why}`} className="min-w-0 flex-1 text-muted-foreground" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
