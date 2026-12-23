import Link from 'next/link';
import { CURRENCIES, PRICING_SURVEY_MIN_DAYS, priceLabel, WILLING, type Currency } from '@/lib/pricing-survey';
import { requireRole } from '@/server/session';
import { pricingResults } from '@/server/surveys';

export const metadata = { title: 'Pricing survey' };

const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0);

/** Labelled horizontal bars: one hue, counts and shares written out so nothing relies on colour. */
function Bars({ rows, total }: { rows: { label: string; n: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(7rem,14rem)_1fr_4.5rem] items-center gap-3 text-sm">
          <span className="truncate">{r.label}</span>
          <span className="h-2.5 rounded-full bg-wash"><span className="block h-full rounded-full bg-primary/85" style={{ width: `${(100 * r.n) / max}%` }} /></span>
          <span className="text-right text-muted-foreground tabular-nums">{r.n} · {pct(r.n, total)}%</span>
        </li>
      ))}
    </ul>
  );
}

export default async function PricingSurveyResults() {
  await requireRole('admin');
  const r = await pricingResults();
  const yes = r.willing.find((w) => w.id === 'yes')?.n ?? 0;
  const maybe = r.willing.find((w) => w.id === 'maybe')?.n ?? 0;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">Pricing survey</h1>
          <p className="text-sm text-muted-foreground">
            Would learners pay for Pro, and how much? Asked of registered learners after {PRICING_SURVEY_MIN_DAYS} days of practice. Totals only; no names.
          </p>
        </div>
        <Link href="/survey/pricing" className="text-sm font-medium text-primary-ink hover:underline">Open the survey</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Responses" value={r.responses.toLocaleString()} />
        <Tile label="Willing to pay" value={`${pct(yes, r.responses)}%`} note={`${yes} said yes`} />
        <Tile label="Maybe" value={`${pct(maybe, r.responses)}%`} note={`${maybe} if the price is right`} />
        <Tile
          label="Typical price (median)"
          value={(['INR', 'USD'] as Currency[]).map((c) => (r.stats[c].median === null ? null : priceLabel(c, r.stats[c].median!))).filter(Boolean).join(' · ') || '—'}
          note="among those who'd pay something"
        />
      </div>

      {r.responses === 0 ? (
        <div className="rounded-3xl border border-dashed p-10 text-center text-sm text-muted-foreground">No answers yet. Learners see the survey on their dashboard after {PRICING_SURVEY_MIN_DAYS} days of practice.</div>
      ) : (
        <>
          <section className="glass space-y-3 rounded-3xl p-5">
            <h2 className="font-semibold">Would you be willing to pay for Pro?</h2>
            <Bars rows={r.willing.map((w) => ({ label: WILLING.find((o) => o.id === w.id)?.label ?? w.id, n: w.n }))} total={r.responses} />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
              <section key={c} className="glass space-y-3 rounded-3xl p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold">Fair monthly price ({CURRENCIES[c].symbol} {c})</h2>
                  <span className="text-xs text-muted-foreground tabular-nums">{r.stats[c].answered} answer{r.stats[c].answered === 1 ? '' : 's'}{r.stats[c].average !== null ? ` · average ${priceLabel(c, r.stats[c].average!).replace('+', '')}` : ''}</span>
                </div>
                {r.stats[c].answered === 0
                  ? <p className="text-sm text-muted-foreground">No answers in {c} yet.</p>
                  : <Bars rows={r.prices[c].map((p) => ({ label: priceLabel(c, p.price), n: p.n }))} total={r.stats[c].answered} />}
              </section>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="glass space-y-3 rounded-3xl p-5">
              <h2 className="font-semibold">What would make it worth paying for</h2>
              <Bars rows={r.features} total={r.responses} />
            </section>
            <section className="glass space-y-3 rounded-3xl p-5">
              <h2 className="font-semibold">How they’d prefer to pay</h2>
              <Bars rows={r.billing} total={r.responses} />
            </section>
          </div>

          <section className="glass space-y-3 rounded-3xl p-5">
            <h2 className="font-semibold">Comments ({r.comments.length})</h2>
            {r.comments.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet.</p> : (
              <ul className="divide-y divide-hairline">
                {r.comments.map((c, i) => (
                  <li key={i} className="space-y-1 py-3 text-sm">
                    <p className="whitespace-pre-line break-words">{c.text}</p>
                    <p className="text-xs text-muted-foreground">{WILLING.find((o) => o.id === c.willing)?.label ?? c.willing}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="glass rounded-3xl p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value}</div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}
