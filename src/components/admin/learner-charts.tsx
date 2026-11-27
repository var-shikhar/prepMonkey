// Small, dependency-free charts for the learner analytics page. Server components:
// each bar or cell carries its own tooltip and an accessible label, and every chart
// sits next to the numbers it draws, so nothing depends on colour alone.

import Link from 'next/link';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SEGMENTS, type Segment } from '@/lib/learner-segments';
import { cn } from '@/lib/utils';

const shortDay = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0);

/** One series of daily bars (single hue, baseline-anchored, rounded data end). */
export function DailyBars({ data, unit, label }: { data: { day: string; value: number }[]; unit: [string, string]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const peak = data.reduce((best, d) => (d.value > best.value ? d : best), data[0] ?? { day: '', value: 0 });
  return (
    <figure className="space-y-2">
      <div className="relative h-32 border-b border-hairline" role="img" aria-label={`${label}: ${total} over ${data.length} days, peak ${peak.value} on ${peak.day ? shortDay(peak.day) : '—'}`}>
        {/* Recessive guide at the peak value. */}
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-hairline" />
        <span className="absolute -top-2 right-0 bg-card px-1 text-[0.65rem] text-muted-foreground tabular-nums">{max}</span>
        <div className="absolute inset-0 flex items-end gap-[2px] pt-2">
          {data.map((d) => (
            <Tooltip key={d.day}>
              <TooltipTrigger asChild>
                {/* The hit target is the full column; the visible bar is only the value. */}
                <button type="button" className="group flex h-full flex-1 items-end focus-visible:outline-none" aria-label={`${shortDay(d.day)}: ${d.value} ${d.value === 1 ? unit[0] : unit[1]}`}>
                  <span
                    className="block w-full rounded-t-[4px] bg-primary/85 transition-colors group-hover:bg-primary group-focus-visible:bg-primary"
                    style={{ height: d.value ? `max(3px, ${(100 * d.value) / max}%)` : 0 }}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent><span className="tabular-nums">{d.value}</span> {d.value === 1 ? unit[0] : unit[1]} · {shortDay(d.day)}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </div>
      <figcaption className="flex justify-between text-[0.7rem] text-muted-foreground">
        <span>{data[0] ? shortDay(data[0].day) : ''}</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

/** Each step as a share of sign-ups, with the drop from the step before. */
export function Funnel({ steps }: { steps: { key: string; label: string; n: number }[] }) {
  const top = steps[0]?.n ?? 0;
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1]!.n : s.n;
        const drop = prev ? 100 - pct(s.n, prev) : 0;
        return (
          <li key={s.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{s.label}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-semibold">{s.n.toLocaleString()}</span>
                <span className="ml-1.5 text-xs text-muted-foreground">{pct(s.n, top)}%</span>
                {i > 0 && drop > 0 && <span className="ml-1.5 text-xs text-muted-foreground">−{drop}% from above</span>}
              </span>
            </div>
            <div className="h-2 rounded-full bg-wash">
              <div className="h-full rounded-full bg-primary/85" style={{ width: `${pct(s.n, top)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Weekly sign-up cohorts × weeks since joining; one hue, darker = more retained. */
export function CohortGrid({ cohorts }: { cohorts: { week: string; size: number; retained: (number | null)[] }[] }) {
  if (!cohorts.length) return <p className="text-sm text-muted-foreground">No sign-ups in the last 8 weeks.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-1.5 pr-3 text-left font-medium">Week joined</th>
            <th className="px-2 py-1.5 text-right font-medium">Learners</th>
            {['Week 0', 'Week 1', 'Week 2', 'Week 3', 'Week 4'].map((w) => <th key={w} className="px-1 py-1.5 text-center font-medium">{w}</th>)}
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.week}>
              <td className="py-1 pr-3 whitespace-nowrap">{shortDay(c.week)}</td>
              <td className="px-2 py-1 text-right tabular-nums">{c.size}</td>
              {c.retained.map((n, k) => {
                const p = n === null ? null : pct(n, c.size);
                return (
                  <td key={k} className="p-[2px]">
                    {p === null ? (
                      <span className="block rounded-md py-1.5 text-center text-xs text-muted-foreground/60">·</span>
                    ) : (
                      <span
                        className={cn('block rounded-md py-1.5 text-center text-xs tabular-nums', p >= 55 ? 'text-primary-foreground' : 'text-foreground')}
                        style={{ background: `color-mix(in oklch, var(--primary) ${Math.max(6, p)}%, var(--wash))` }}
                        title={`${n} of ${c.size} active in week ${k}`}
                      >
                        {p}%
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted-foreground">Share of each week&apos;s sign-ups who were active k weeks after joining. A dot means that week hasn&apos;t happened yet.</p>
    </div>
  );
}

const SEGMENT_TONE: Record<Segment, string> = {
  active: 'bg-success/15 text-success',
  new: 'bg-secondary text-secondary-foreground',
  'one-day': 'bg-warning/20 text-warning-foreground dark:text-warning',
  lapsing: 'bg-warning/20 text-warning-foreground dark:text-warning',
  churned: 'bg-destructive/10 text-destructive',
  never: 'bg-wash text-muted-foreground',
};

export function SegmentBadge({ segment }: { segment: Segment }) {
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', SEGMENT_TONE[segment])}>{SEGMENTS[segment].label}</span>;
}

/** The six segments as filter cards; the current one is highlighted. */
export function SegmentCards({ counts, total, current, hrefFor }: { counts: Record<Segment, number>; total: number; current?: Segment; hrefFor: (s?: Segment) => string }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
      {(Object.keys(SEGMENTS) as Segment[]).map((s) => {
        const on = current === s;
        return (
          <Link
            key={s}
            href={hrefFor(on ? undefined : s)}
            scroll={false}
            aria-current={on ? 'true' : undefined}
            className={cn('glass rounded-2xl p-3 transition-colors hover:border-primary/40', on && 'border-primary/60 ring-1 ring-primary/40')}
          >
            <SegmentBadge segment={s} />
            <div className="mt-2 font-heading text-xl font-semibold tabular-nums">
              {counts[s].toLocaleString()} <span className="text-xs font-normal text-muted-foreground">{pct(counts[s], total)}%</span>
            </div>
            <div className="text-xs leading-snug text-muted-foreground">{SEGMENTS[s].hint}</div>
          </Link>
        );
      })}
    </div>
  );
}
