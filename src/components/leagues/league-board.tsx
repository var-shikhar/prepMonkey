import Link from 'next/link';
import { ArrowDown, ArrowUp, Clock } from 'lucide-react';
import { MascotSays } from '@/components/brand/mascot-mood';
import { Button } from '@/components/ui/button';
import { LEAGUES, league, TOP_TIER, weekEnd } from '@/lib/leagues';
import { cn } from '@/lib/utils';
import type { LeagueView } from '@/server/leagues';

/** "3 days 4 h" / "5 h 20 min" until the league week ends. */
export function timeLeft(week: string, now = Date.now()) {
  const ms = Math.max(0, weekEnd(week).getTime() - now);
  const h = Math.floor(ms / 3_600_000);
  if (h >= 24) return `${Math.floor(h / 24)} day${h >= 48 ? 's' : ''} ${h % 24} h`;
  return `${h} h ${Math.floor((ms % 3_600_000) / 60_000)} min`;
}

/** Last week's result, with the monkey reacting. */
export function LastWeekResult({ last }: { last: NonNullable<LeagueView['last']> }) {
  const from = league(last.tier);
  const to = league(last.newTier);
  const text = last.outcome === 'promoted'
    ? <>You finished <strong>#{last.rank}</strong> of {last.size} and moved up to <strong>{to.emoji} {to.name}</strong>! 🎉</>
    : last.outcome === 'demoted'
      ? <>You finished #{last.rank} of {last.size} and dropped to <strong>{to.emoji} {to.name}</strong>. A strong week brings you right back.</>
      : <>You finished #{last.rank} of {last.size} and stayed in <strong>{from.emoji} {from.name}</strong>.{last.tier < TOP_TIER ? ' The top of the group moves up next week.' : ''}</>;
  return <MascotSays mood={last.outcome === 'promoted' ? 'celebrate' : last.outcome === 'demoted' ? 'oops' : 'happy'}><span className="text-muted-foreground">Last week:</span> {text}</MascotSays>;
}

/** The ladder of tiers with the learner's current one highlighted. */
function Ladder({ tier }: { tier: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-1.5" aria-label="League tiers">
      {LEAGUES.map((l, i) => (
        <li
          key={l.id}
          aria-current={i === tier ? 'step' : undefined}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium',
            i === tier ? 'border-primary/50 bg-primary/10 text-primary-ink' : i < tier ? 'text-muted-foreground' : 'border-dashed text-muted-foreground/70',
          )}
        >
          <span aria-hidden>{l.emoji}</span>{l.name}
        </li>
      ))}
    </ol>
  );
}

export function LeagueBoard({ current, last }: { current: LeagueView | null; last: LeagueView['last'] }) {
  if (!current) {
    return (
      <div className="space-y-4">
        {last && <LastWeekResult last={last} />}
        <div className="rounded-3xl border border-dashed p-10 text-center">
          <div className="text-4xl" aria-hidden>{league(last?.newTier ?? 0).emoji}</div>
          <p className="mt-3 font-heading text-lg font-semibold">Earn XP this week to join the {league(last?.newTier ?? 0).name} league</p>
          <p className="mt-1 text-sm text-muted-foreground">Any practice counts: a drill, a mock, or today’s question. You’ll be grouped with up to 30 learners, and the top of the group moves up on Monday.</p>
          <Button asChild className="mt-4"><Link href="/dashboard#daily">Answer today’s question</Link></Button>
        </div>
      </div>
    );
  }
  const l = league(current.tier);
  const me = current.rows.find((r) => r.me);
  return (
    <div className="space-y-4">
      {current.last && <LastWeekResult last={current.last} />}
      <section className="glass space-y-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">This week’s league</p>
            <h2 className="mt-1 font-heading text-2xl font-semibold tracking-[-0.02em]"><span aria-hidden>{l.emoji}</span> {l.name}</h2>
            {me && <p className="text-sm text-muted-foreground">You’re <strong className="text-foreground">#{me.rank}</strong> of {current.rows.length} with {me.xp.toLocaleString()} XP.</p>}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-wash px-3 py-1 text-sm tabular-nums"><Clock className="size-4 text-muted-foreground" /> Ends in {timeLeft(current.week)}</span>
        </div>
        <Ladder tier={current.tier} />
        <p className="text-xs text-muted-foreground">
          {current.promote > 0 ? `Top ${current.promote} move up` : 'This is the top league'}
          {current.demote > 0 ? ` · bottom ${current.demote} move down` : ''} · ranked by XP earned this week (Monday to Monday, UTC).
        </p>
      </section>

      <ol className="glass divide-y divide-hairline overflow-hidden rounded-3xl" aria-label={`${l.name} league standings`}>
        {current.rows.map((r, i) => {
          const firstDown = r.zone === 'down' && current.rows[i - 1]?.zone !== 'down';
          return (
            <li key={r.userId}>
              {firstDown && <div className="flex items-center gap-2 bg-destructive/5 px-4 py-1.5 text-xs font-medium text-destructive"><ArrowDown className="size-3.5" /> Demotion zone</div>}
              <div className={cn('flex items-center gap-3 px-4 py-3', r.me && 'bg-primary/8', r.zone === 'up' && !r.me && 'bg-success/[0.05]')}>
                <span className="w-8 shrink-0 text-right font-heading font-semibold text-muted-foreground tabular-nums">{r.rank <= 3 && r.xp > 0 ? ['🥇', '🥈', '🥉'][r.rank - 1] : `#${r.rank}`}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{r.name}{r.me && <span className="ml-1 text-sm font-normal text-primary-ink">(you)</span>}</span>
                {r.zone === 'up' && <span className="inline-flex items-center gap-0.5 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"><ArrowUp className="size-3" /> Moving up</span>}
                {r.zone === 'down' && <span className="inline-flex items-center gap-0.5 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"><ArrowDown className="size-3" /> Moving down</span>}
                <span className="min-w-16 text-right font-heading font-semibold tabular-nums">{r.xp.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">XP</span></span>
              </div>
              {r.zone === 'up' && current.rows[i + 1]?.zone !== 'up' && (
                <div className="flex items-center gap-2 bg-success/[0.06] px-4 py-1.5 text-xs font-medium text-success"><ArrowUp className="size-3.5" /> Promotion zone ends here</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
