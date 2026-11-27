import type { Metadata } from 'next';
import Link from 'next/link';
import { CalendarDays, Infinity as InfinityIcon, Trophy } from 'lucide-react';
import { ExamSwitcher } from '@/components/admin/exam-switcher';
import { TabNav } from '@/components/admin/tab-nav';
import { Button } from '@/components/ui/button';
import { TIERS, type ScoreTier } from '@/lib/leaderboard';
import { cn } from '@/lib/utils';
import { getLeaderboard, leaderboardExams, type BoardRow, type Period } from '@/server/leaderboard';
import { getOrCreateProfile } from '@/server/profile';
import { requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Leaderboards', robots: { index: false } };

const PERIODS = [
  { key: 'week', label: 'This week', icon: CalendarDays },
  { key: 'all', label: 'All time', icon: InfinityIcon },
] as const;

const minutes = (ms: number | null) => (ms ? `${Math.max(1, Math.round(ms / 60_000))} min` : '—');

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ exam?: string; period?: string }> }) {
  const user = await requireUser('/leaderboard');
  const [{ exam: examParam, period: periodParam }, exams, prof] = await Promise.all([searchParams, leaderboardExams(user.id), getOrCreateProfile(user.id)]);
  const period: Period = periodParam === 'all' ? 'all' : 'week';
  const exam = exams.find((e) => e.id === examParam) ?? exams.find((e) => e.id === prof.primaryExamId) ?? exams.find((e) => e.mine) ?? exams[0];
  const board = exam ? await getLeaderboard(exam.id, period, user.isAnonymous ? null : user.id) : null;
  const podium = board?.top.slice(0, 3) ?? [];
  const rest = board?.top.slice(3) ?? [];
  const meOutside = board?.me && !board.top.some((r) => r.me) ? board.me : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 font-heading text-3xl font-semibold tracking-[-0.03em]"><Trophy className="size-7 text-primary" /> Leaderboards</h1>
          <p className="mt-1 text-muted-foreground">Best full mock score on each exam. The weekly board starts fresh every Monday (UTC).</p>
        </div>
        {exam && <ExamSwitcher exams={exams.map(({ id, code, title }) => ({ id, code, title }))} value={exam.id} />}
      </div>

      {exam && <TabNav label="Period" tabs={[...PERIODS]} current={period} hrefFor={(k) => `/leaderboard?exam=${exam.id}${k === 'all' ? '&period=all' : ''}`} />}

      {user.isAnonymous && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm">
          <span>Guests aren&apos;t ranked. Create a free account to get on the board.</span>
          <Button asChild size="sm"><Link href="/sign-up">Create account</Link></Button>
        </div>
      )}
      {!user.isAnonymous && !prof.leaderboardOptIn && (
        <div className="glass rounded-2xl px-4 py-3 text-sm">You&apos;re hidden from leaderboards. <Link href="/settings" className="text-primary underline-offset-2 hover:underline">Show me again</Link></div>
      )}

      {!exam || !board ? (
        <Empty title="No boards yet" body="Leaderboards appear once someone finishes a full mock exam." href="/explore" cta="Find an exam" />
      ) : board.participants === 0 ? (
        <Empty
          title={period === 'week' ? `No one is on the ${exam.code} board this week yet` : `No one is on the ${exam.code} board yet`}
          body="Finish a full mock exam to take the top spot."
          href={`/exams/${exam.id}`}
          cta="Take a full mock"
        />
      ) : (
        <>
          <p className="text-sm text-muted-foreground tabular-nums">{board.participants.toLocaleString()} learner{board.participants === 1 ? '' : 's'} on the {exam.code} board {period === 'week' ? 'this week' : 'all time'}</p>

          <ol className="grid grid-cols-3 items-end gap-2 sm:gap-3" aria-label="Top three">
            {podium.map((r) => (
              <li key={r.userId} className={cn('glass relative min-w-0 rounded-2xl p-3 text-center sm:rounded-3xl sm:p-5', r.rank === 1 && 'border-banana/60 bg-banana/10 sm:-translate-y-2', r.me && 'ring-2 ring-primary/50')}>
                <div className="text-2xl sm:text-3xl" aria-hidden>{['🥇', '🥈', '🥉'][r.rank - 1]}</div>
                <div className="mt-1 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">#{r.rank}</div>
                <div className="mt-1 truncate font-heading text-sm font-semibold sm:text-lg">{r.name}{r.me && <span className="ml-1 text-sm font-normal text-primary">(you)</span>}</div>
                <div className="font-heading text-2xl font-semibold tabular-nums sm:text-3xl">{r.scaled}</div>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground"><TierChip tier={r.tier} /> <span className="max-sm:hidden">{minutes(r.durationMs)}</span></div>
              </li>
            ))}
          </ol>

          {(rest.length > 0 || meOutside) && (
            <ol className="glass divide-y divide-hairline overflow-hidden rounded-3xl" aria-label="Rankings">
              {rest.map((r) => <Row key={r.userId} r={r} />)}
              {meOutside && (
                <>
                  <li aria-hidden className="py-1 text-center text-muted-foreground">⋯</li>
                  <Row r={meOutside} />
                </>
              )}
            </ol>
          )}
          {!board.me && !user.isAnonymous && prof.leaderboardOptIn && (
            <p className="text-sm text-muted-foreground">You&apos;re not on this board yet. <Link href={`/exams/${exam.id}`} className="text-primary underline-offset-2 hover:underline">Finish a full mock</Link> to join.</p>
          )}
        </>
      )}

      <section className="rounded-3xl border p-5 text-sm">
        <h2 className="mb-2 font-semibold">How tiers work</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(['platinum', 'gold', 'silver', 'bronze'] as ScoreTier[]).map((t) => (
            <li key={t} className="flex items-center gap-2"><TierChip tier={t} /> <span className="text-muted-foreground">{TIERS[t].hint}</span></li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Only finished full mocks count. Names are shown as first name and last initial; you can hide yourself in <Link href="/settings" className="underline-offset-2 hover:underline">Settings</Link>.
          Attempts with a lot of tab switching don&apos;t count.
        </p>
      </section>
    </div>
  );
}

function TierChip({ tier }: { tier: ScoreTier }) {
  return <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2 py-0.5 text-xs font-medium whitespace-nowrap text-foreground"><span aria-hidden>{TIERS[tier].emoji}</span>{TIERS[tier].label}</span>;
}

function Row({ r }: { r: BoardRow }) {
  return (
    <li className={cn('flex items-center gap-3 px-4 py-3', r.me && 'bg-primary/8')}>
      <span className="w-10 shrink-0 text-right font-heading font-semibold text-muted-foreground tabular-nums">#{r.rank}</span>
      <span className="min-w-0 flex-1 truncate font-medium">{r.name}{r.me && <span className="ml-1 text-sm font-normal text-primary">(you)</span>}</span>
      <TierChip tier={r.tier} />
      <span className="hidden w-16 text-right text-xs text-muted-foreground sm:block">{minutes(r.durationMs)}</span>
      <span className="w-12 text-right font-heading text-lg font-semibold tabular-nums">{r.scaled}</span>
    </li>
  );
}

function Empty({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="rounded-3xl border border-dashed p-10 text-center">
      <Trophy className="mx-auto size-9 text-primary" />
      <p className="mt-3 font-heading text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Button asChild className="mt-4"><Link href={href}>{cta}</Link></Button>
    </div>
  );
}
