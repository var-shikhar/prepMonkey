'use client';

// The pricing survey form: five short questions, about 30 seconds. Answers can be changed later.

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { MascotSays } from '@/components/brand/mascot-mood';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import {
  BILLING, CURRENCIES, FEATURES, priceLabel, WILLING, type Currency, type PricingAnswers,
} from '@/lib/pricing-survey';
import { cn } from '@/lib/utils';

function Choice({ selected, onClick, children, multi }: { selected: boolean; onClick: () => void; children: React.ReactNode; multi?: boolean }) {
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition-colors',
        selected ? 'border-primary bg-primary/8 font-medium' : 'hover:border-primary/40 hover:bg-wash',
      )}
    >
      <span className={cn('grid size-4 shrink-0 place-items-center border', multi ? 'rounded' : 'rounded-full', selected && 'border-primary bg-primary text-primary-foreground')}>
        {selected && <Check className="size-3" />}
      </span>
      {children}
    </button>
  );
}

function Question({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2.5">
      <legend className="font-medium"><span className="mr-1.5 text-muted-foreground tabular-nums">{n}.</span>{title}</legend>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
      {children}
    </fieldset>
  );
}

export function PricingSurvey({ initial, defaultCurrency, onDone }: { initial: PricingAnswers | null; defaultCurrency: Currency; onDone?: () => void }) {
  const [willing, setWilling] = useState<PricingAnswers['willing'] | null>(initial?.willing ?? null);
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency);
  const [price, setPrice] = useState<number | null>(initial?.price ?? null);
  const [features, setFeatures] = useState<PricingAnswers['features']>(initial?.features ?? []);
  const [billing, setBilling] = useState<PricingAnswers['billing'] | undefined>(initial?.billing);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [done, setDone] = useState(false);

  const send = useMutation({
    mutationFn: () => api.post('/api/surveys/pricing', { willing, currency, price, features, billing, comment: comment.trim() || undefined }),
    onSuccess: () => { setDone(true); toast.success('Thank you! This really helps us price PrepMonkey fairly.'); onDone?.(); },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not send your answers.'),
  });

  if (done) {
    return <MascotSays mood="celebrate" size="lg">Thanks a bunch! 🍌 Your answers shape what Pro includes and what it costs.</MascotSays>;
  }

  const ready = willing !== null && price !== null;
  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (ready) send.mutate(); }}>
      <Question n={1} title="Would you be willing to pay for PrepMonkey Pro?">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
          {WILLING.map((o) => <Choice key={o.id} selected={willing === o.id} onClick={() => setWilling(o.id)}>{o.label}</Choice>)}
        </div>
      </Question>

      <Question n={2} title="What would feel like a fair price per month?">
        <div className="flex items-center gap-1 text-xs" role="radiogroup" aria-label="Currency">
          {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
            <button
              key={c} type="button" role="radio" aria-checked={currency === c}
              onClick={() => { setCurrency(c); setPrice(null); }}
              className={cn('rounded-full border px-2.5 py-0.5', currency === c ? 'border-primary bg-primary/10 font-semibold text-primary' : 'text-muted-foreground')}
            >
              {CURRENCIES[c].symbol} {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Monthly price">
          {CURRENCIES[currency].prices.map((p) => (
            <Choice key={p} selected={price === p} onClick={() => setPrice(p)}>{priceLabel(currency, p)}</Choice>
          ))}
        </div>
      </Question>

      <Question n={3} title="What would make it worth paying for?" hint="Pick any that apply.">
        <div className="grid gap-2 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <Choice key={f.id} multi selected={features.includes(f.id)} onClick={() => setFeatures((cur) => (cur.includes(f.id) ? cur.filter((x) => x !== f.id) : [...cur, f.id]))}>
              {f.label}
            </Choice>
          ))}
        </div>
      </Question>

      <Question n={4} title="How would you prefer to pay?">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
          {BILLING.map((o) => <Choice key={o.id} selected={billing === o.id} onClick={() => setBilling(o.id)}>{o.label}</Choice>)}
        </div>
      </Question>

      <Question n={5} title="Anything else we should know?" hint="Optional.">
        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} placeholder="What would you never pay for? What would you happily pay more for?" aria-label="Anything else" />
      </Question>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="premium" disabled={!ready || send.isPending}>
          {send.isPending && <Spinner />} {initial ? 'Update my answers' : 'Send my answers'}
        </Button>
        {!ready && <span className="text-xs text-muted-foreground">Questions 1 and 2 are needed; the rest are optional.</span>}
      </div>
      <p className="text-xs text-muted-foreground">We only look at answers in total, never at who said what, and nobody is charged for anything.</p>
    </form>
  );
}
