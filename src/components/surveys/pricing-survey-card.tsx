'use client';

import Link from 'next/link';
import { useState } from 'react';
import { X } from 'lucide-react';
import { MascotMood } from '@/components/brand/mascot-mood';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { PRICING_SURVEY_DISMISS_ID } from '@/lib/pricing-survey';

/** Dashboard invitation to the pricing survey; "Not interested" hides it for good. */
export function PricingSurveyCard() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  function dismiss() {
    setHidden(true);
    api.post('/api/announcements', { id: PRICING_SURVEY_DISMISS_ID }).catch(() => {});
  }
  return (
    <section className="glass relative flex items-center gap-4 rounded-3xl p-5">
      <button type="button" onClick={dismiss} aria-label="Not interested" className="absolute top-3 right-3 rounded-full p-1.5 text-muted-foreground hover:bg-wash hover:text-foreground"><X className="size-4" /></button>
      <MascotMood mood="thinking" className="size-12 shrink-0" />
      <div className="min-w-0 flex-1 pr-6">
        <p className="font-heading font-semibold">Would you pay for PrepMonkey Pro?</p>
        <p className="text-sm text-muted-foreground">Help us price it fairly. 30 seconds, five questions.</p>
        <Button asChild size="sm" className="mt-3"><Link href="/survey/pricing">Answer the survey</Link></Button>
      </div>
    </section>
  );
}
