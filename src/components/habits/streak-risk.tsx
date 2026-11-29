'use client';

// Evening nudge when a streak is about to end: the worried monkey and one tap to keep it.
// Dismissing hides it until tomorrow (remembered on this device).

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { MascotMood } from '@/components/brand/mascot-mood';
import { Button } from '@/components/ui/button';

const EVENT = 'pm-risk-dismiss';
const keyFor = (day: string) => `pm-risk-dismissed-${day}`;
const subscribe = (fn: () => void) => { window.addEventListener(EVENT, fn); return () => window.removeEventListener(EVENT, fn); };

export function StreakRisk({ days, day, hoursLeft }: { days: number; day: string; hoursLeft: number }) {
  const dismissed = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(keyFor(day)) === '1'; } catch { return false; }
  }, () => false);
  if (dismissed) return null;

  function dismiss() {
    try { localStorage.setItem(keyFor(day), '1'); } catch { /* ignore */ }
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div role="status" className="border-b border-amber-300/40 bg-amber-50/80 dark:border-amber-400/20 dark:bg-amber-400/10">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 sm:px-6">
        <MascotMood mood="worried" className="size-10 shrink-0" />
        <p className="min-w-0 flex-1 text-sm">
          <strong>Your {days}-day streak ends {hoursLeft <= 1 ? 'within the hour' : `in about ${hoursLeft} hours`}.</strong>{' '}
          <span className="text-muted-foreground">One question keeps it alive.</span>
        </p>
        <Button asChild size="sm" variant="premium" className="shrink-0"><Link href="/dashboard#daily">Keep my streak</Link></Button>
        <button type="button" onClick={dismiss} aria-label="Dismiss for today" className="rounded-full p-1.5 text-muted-foreground hover:bg-wash hover:text-foreground"><X className="size-4" /></button>
      </div>
    </div>
  );
}
