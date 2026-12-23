// One learner's scored performance per course: standing among all learners, score trend
// against the pass mark, every scored attempt with its tier, and accuracy by skill.
// Server components; tiers always carry a text label, never colour alone.

import Link from 'next/link';
import { Trophy } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { KINDS } from '@/lib/attempt-kinds';
import { fmtDateUTC } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { CoursePerformance, Tier } from '@/server/admin/learners';

const TIER: Record<Tier, { label: string; tone: string }> = {
  top: { label: 'Top third', tone: 'bg-success/15 text-success' },
  middle: { label: 'Middle third', tone: 'bg-secondary text-secondary-foreground' },
  bottom: { label: 'Bottom third', tone: 'bg-warning/20 text-warning-foreground dark:text-warning' },
};

export function TierBadge({ tier, className }: { tier: Tier; className?: string }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', TIER[tier].tone, className)}>{TIER[tier].label}</span>;
}

const ordinal = (n: number) => {
  const r = Math.round(n);
  const s = r % 100 >= 11 && r % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[r % 10] ?? 'th';
  return `${r}${s}`;
};
const minutes = (ms: number | null) => (ms ? `${Math.max(1, Math.round(ms / 60_000))} min` : '—');

export function CoursePerformanceCard({ c }: { c: CoursePerformance }) {
  const weakest = [...c.skills].filter((s) => s.answered >= 3).sort((a, b) => a.accuracy - b.accuracy).slice(0, 3).map((s) => s.id);
  return (
    <section className="glass space-y-5 rounded-3xl p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="truncate font-semibold"><span>{c.code}</span> <span className="font-normal text-muted-foreground">{c.title}</span></h3>
          <p className="text-xs text-muted-foreground">{c.attempts.length} scored attempt{c.attempts.length === 1 ? '' : 's'} · pass mark {c.passing}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 rounded-2xl border bg-wash/50 px-3 py-2">
          <Trophy className="size-4 text-primary-ink" />
          <div className="text-sm leading-tight">
            <div className="flex items-center gap-2"><span className="font-semibold tabular-nums">#{c.standing.rank} of {c.standing.of}</span><TierBadge tier={c.standing.tier} /></div>
            <div className="text-xs text-muted-foreground">{c.standing.of > 1 ? `Best score beats ${Math.round(c.standing.percentile)}% of learners` : 'Only learner with a score so far'}</div>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ['Best', c.best], ['Average', c.average], ['Latest', c.latest],
          ['Pass rate', c.passRate === null ? '—' : `${c.passRate}%`], ['Attempts', c.attempts.length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-wash/60 px-3 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-heading text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h4 className="mb-2 text-sm font-medium">Score trend</h4>
          <ScoreTrend c={c} />
        </div>
        <div>
          <h4 className="mb-2 text-sm font-medium">Accuracy by skill</h4>
          {c.skills.length === 0 ? <p className="text-sm text-muted-foreground">No answered questions yet.</p> : (
            <ul className="space-y-2">
              {c.skills.map((s) => (
                <li key={s.id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate">{s.name}{weakest.includes(s.id) && c.skills.length > 3 && <span className="ml-1.5 rounded-full bg-warning/20 px-1.5 text-[0.65rem] font-medium text-warning-foreground dark:text-warning">Needs work</span>}</span>
                    <span className="shrink-0 tabular-nums"><span className="font-medium">{s.accuracy}%</span> <span className="text-muted-foreground">of {s.answered}</span></span>
                  </div>
                  <div className="h-1.5 rounded-full bg-wash"><div className="h-full rounded-full bg-primary/85" style={{ width: `${s.accuracy}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="py-2 pr-2 text-left font-medium">#</th>
              <th className="px-2 py-2 text-left font-medium">Finished</th>
              <th className="px-2 py-2 text-left font-medium">Type</th>
              <th className="px-2 py-2 text-right font-medium">Score</th>
              <th className="px-2 py-2 text-left font-medium">Result</th>
              <th className="px-2 py-2 text-left font-medium">Against all attempts</th>
              <th className="px-2 py-2 text-right font-medium">Correct</th>
              <th className="py-2 pl-2 text-right font-medium">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {[...c.attempts].reverse().map((a, i) => (
              <tr key={a.id}>
                <td className="py-2 pr-2 text-muted-foreground tabular-nums">{c.attempts.length - i}</td>
                <td className="px-2 py-2 whitespace-nowrap">{fmtDateUTC(a.finishedAt)}</td>
                <td className="px-2 py-2 whitespace-nowrap">{KINDS[a.kind as keyof typeof KINDS]?.label ?? a.kind}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">{a.scaled}</td>
                <td className="px-2 py-2">{a.passed === null ? <span className="text-muted-foreground">—</span> : a.passed ? <span className="text-success">Pass</span> : <span className="text-muted-foreground">Below pass</span>}</td>
                <td className="px-2 py-2 whitespace-nowrap"><TierBadge tier={a.tier} /> <span className="ml-1 text-xs text-muted-foreground">{ordinal(a.percentile)} percentile</span></td>
                <td className="px-2 py-2 text-right tabular-nums">{a.items ? `${a.correct}/${a.items}` : '—'}</td>
                <td className="py-2 pl-2 text-right whitespace-nowrap text-muted-foreground">{minutes(a.durationMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Tiers split every scored attempt on {c.code} (all learners) into thirds. The rank compares each learner&apos;s best score. <Link href={`/admin/learners?tab=courses`} className="underline-offset-2 hover:underline">Course stats</Link>
      </p>
    </section>
  );
}

/** Scores in order, one series, with the pass mark as a dashed reference line. */
function ScoreTrend({ c }: { c: CoursePerformance }) {
  const W = 480, H = 160, P = { l: 36, r: 12, t: 10, b: 22 };
  const lo = Math.min(c.scaleMin, ...c.attempts.map((a) => a.scaled));
  const hi = Math.max(c.scaleMax, ...c.attempts.map((a) => a.scaled));
  const x = (i: number) => P.l + (c.attempts.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (c.attempts.length - 1));
  const y = (v: number) => P.t + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - P.t - P.b);
  const path = c.attempts.map((a, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(a.scaled).toFixed(1)}`).join(' ');
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Scores over ${c.attempts.length} attempts: ${c.attempts.map((a) => a.scaled).join(', ')}. Pass mark ${c.passing}.`}>
        {[lo, hi].map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="stroke-hairline" strokeWidth={1} />
            <text x={P.l - 6} y={y(v) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">{v}</text>
          </g>
        ))}
        <line x1={P.l} x2={W - P.r} y1={y(c.passing)} y2={y(c.passing)} className="stroke-muted-foreground/60" strokeDasharray="4 4" strokeWidth={1} />
        <text x={W - P.r} y={y(c.passing) - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">Pass {c.passing}</text>
        <path d={path} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {/* HTML markers on top of the SVG so each one gets a real tooltip and keyboard focus. */}
      {c.attempts.map((a, i) => (
        <Tooltip key={a.id}>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Attempt ${i + 1}: ${a.scaled}`}
              className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ left: `${(100 * x(i)) / W}%`, top: `${(100 * y(a.scaled)) / H}%` }}
            >
              <span className={cn('absolute inset-1.5 rounded-full border-2 border-card', a.passed ? 'bg-success' : 'bg-primary')} />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            Attempt {i + 1} · <span className="tabular-nums">{a.scaled}</span>{a.passed !== null && (a.passed ? " · Pass" : " · Below pass")} · {fmtDateUTC(a.finishedAt)}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
