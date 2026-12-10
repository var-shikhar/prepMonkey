import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { league } from '@/lib/leagues';
import type { LeagueView } from '@/server/leagues';
import { timeLeft } from './league-board';

/** Dashboard teaser: your league, your place, and what it takes to move up. */
export function LeagueCard({ current, last }: { current: LeagueView | null; last: LeagueView['last'] }) {
  const tier = current?.tier ?? last?.newTier ?? 0;
  const l = league(tier);
  const me = current?.rows.find((r) => r.me);
  let line: string;
  if (!current || !me) line = 'Earn XP this week to join';
  else if (me.zone === 'up') line = `#${me.rank} of ${current.rows.length} · in the promotion zone 🎉`;
  else if (me.zone === 'down') line = `#${me.rank} of ${current.rows.length} · in the demotion zone`;
  else if (current.promote > 0) {
    const cutoff = current.rows[current.promote - 1];
    const gap = cutoff ? Math.max(1, cutoff.xp - me.xp + 1) : 1;
    line = `#${me.rank} of ${current.rows.length} · ${gap.toLocaleString()} XP to the promotion zone`;
  } else line = `#${me.rank} of ${current.rows.length} in the top league`;
  return (
    <Link href="/leaderboard?scope=league" className="glass group flex items-center gap-4 rounded-3xl p-5 transition hover:border-primary/40">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/12 text-2xl" aria-hidden>{l.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">Weekly league · {l.name}{current ? ` · ${timeLeft(current.week)} left` : ''}</span>
        <span className="block font-heading font-semibold">{line}</span>
        {last && !current && <span className="block text-xs text-muted-foreground">Last week: {last.outcome === 'promoted' ? 'promoted 🎉' : last.outcome === 'demoted' ? 'moved down' : 'stayed'} (#{last.rank} of {last.size})</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
    </Link>
  );
}
