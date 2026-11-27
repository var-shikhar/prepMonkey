// Day keys and streak arithmetic (pure, shared by server code and tests).

/** YYYY-MM-DD for `at` in the given IANA time zone. */
export function dayKey(at: Date, timeZone = 'UTC'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

export function previousDay(day: string): string {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/** Streak freezes held at most; one is earned for every 7-day streak. */
export const MAX_FREEZES = 2;
export const FREEZE_EVERY = 7;

export interface StreakOptions {
  /** days a freeze already covered: they keep a streak alive but don't add to it */
  frozen?: string[];
  /** freezes held: a recent gap this size or smaller still counts as unbroken (they are spent on the next practice) */
  spare?: number;
}

/**
 * Consecutive active days ending today, or yesterday so a streak survives until midnight.
 * Frozen days bridge gaps without counting. `pending` is how many held freezes the most
 * recent gap would use up.
 */
export function computeStreak(days: string[], today: string, opts: StreakOptions = {}): { current: number; best: number; activeToday: boolean; pending: number } {
  const set = new Set(days);
  const frozen = new Set(opts.frozen ?? []);
  const activeToday = set.has(today);
  let cursor = activeToday ? today : previousDay(today);
  let current = 0;
  let pending = 0;
  let spare = opts.spare ?? 0;
  let leading = true;
  for (;;) {
    if (set.has(cursor)) { current += 1; leading = false; }
    else if (frozen.has(cursor)) { /* covered: keeps going */ }
    else if (leading && spare > 0) { spare -= 1; pending += 1; }
    else break;
    cursor = previousDay(cursor);
  }
  if (current === 0) pending = 0;

  let best = 0;
  let run = 0;
  let last: string | null = null;
  for (const d of [...new Set([...set, ...frozen])].sort()) {
    const continues = last !== null && previousDay(d) === last;
    if (!continues) run = 0;
    if (set.has(d)) run += 1;
    best = Math.max(best, run);
    last = d;
  }
  return { current, best: Math.max(best, current), activeToday, pending };
}

/**
 * Days missed between the last practised-or-frozen day and today, oldest first, when a
 * streak was running. Freezes are spent on these when the learner practises again.
 */
export function missedDays(lastDay: string | null, today: string): string[] {
  if (!lastDay || lastDay >= today) return [];
  const out: string[] = [];
  let cursor = previousDay(today);
  while (cursor > lastDay) { out.unshift(cursor); cursor = previousDay(cursor); }
  return out;
}
