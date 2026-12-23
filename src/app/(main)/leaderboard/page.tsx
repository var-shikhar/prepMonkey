import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, CalendarDays, Globe, Infinity as InfinityIcon, Sprout, Trophy } from 'lucide-react';
import { ExamSwitcher } from '@/components/admin/exam-switcher';
import { TabNav } from '@/components/admin/tab-nav';
import { Button } from '@/components/ui/button';
import { levelForXp, TIERS, XP_LEVELS, type ScoreTier } from '@/lib/leaderboard';
import { cn } from '@/lib/utils';
import { getGlobalLeaderboard, getLeaderboard, leaderboardExams, type Period } from '@/server/leaderboard';
import { getOrCreateProfile } from '@/server/profile';
import { requireUser } from '@/server/session';
import { LeagueBoard } from '@/components/leagues/league-board';
import { getMyLeague } from '@/server/leagues';

export const metadata: Metadata = { title: 'Leaderboards', robots: { index: false } };

const SCOPES = [
  { key: 'league', label: 'My league', icon: Sprout },
  { key: 'global', label: 'Global', icon: Globe },
  { key: 'exam', label: 'By exam', icon: BookOpen },
] as const;
const PERIODS = [
  { key: 'week', label: 'This week', icon: CalendarDays },
  { key: 'all', label: 'All time', icon: InfinityIcon },
] as const;
type Scope = (typeof SCOPES)[number]['key'];

const minutes = (ms: number | null) => (ms ? `${Math.max(1, Math.round(ms / 60_000))} min` : '—');

/** One row shape for both boards, so podium and list render the same way. */
interface Entry { key: string; rank: number; name: string; me: boolean; value: number; unit?: string; chip: React.ReactNode; detail: string }

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ scope?: string; exam?: string; period?: string }> }) {
  const user = await requireUser('/leaderboard');
  const [{ scope: scopeParam, exam: examParam, period: periodParam }, exams, prof] = await Promise.all([searchParams, leaderboardExams(user.id), getOrCreateProfile(user.id)]);
  // A link to a specific exam opens that exam's board; otherwise your league (guests: the global board).
  const scope: Scope = scopeParam === 'exam' || (!scopeParam && examParam) ? 'exam'
    : scopeParam === 'global' || user.isAnonymous ? 'global' : 'league';
  const period: Period = periodParam === 'all' ? 'all' : 'week';
  const viewer = user.isAnonymous ? null : user.id;
  const exam = exams.find((e) => e.id === examParam) ?? exams.find((e) => e.id === prof.primaryExamId) ?? exams.find((e) => e.mine) ?? exams[0];

  const href = (patch: { scope?: Scope; period?: Period }) => {
    const s = patch.scope ?? scope;
    const p = patch.period ?? period;
    const qs = new URLSearchParams();
    if (s === 'exam') { qs.set('scope', 'exam'); if (exam) qs.set('exam', exam.id); }
    if (s === 'global') qs.set('scope', 'global');
    if (p === 'all' && s !== 'league') qs.set('period', 'all');
    const q = qs.toString();
    return `/leaderboard${q ? `?${q}` : ''}`;
  };

  let entries: Entry[] = [];
  let me: Entry | null = null;
  let participants = 0;
  let emptyTitle = '';
  let emptyHref = '/explore';
  let emptyCta = 'Find an exam';
  let caption = '';

  const leagueView = scope === 'league' && viewer ? await getMyLeague(viewer).catch(() => null) : null;
  if (scope === 'global') {
    const g = await getGlobalLeaderboard(period, viewer);
    const toEntry = (r: (typeof g.top)[number]): Entry => {
      const level = levelForXp(r.totalXp);
      return {
        key: r.userId, rank: r.rank, name: r.name, me: r.me, value: r.xp, unit: 'XP',
        chip: <Chip emoji={level.emoji} label={level.label} />,
        detail: `${r.exams} exam${r.exams === 1 ? '' : 's'}`,
      };
    };
    entries = g.top.map(toEntry);
    me = g.me ? toEntry(g.me) : null;
    participants = g.participants;
    caption = `${participants.toLocaleString()} learner${participants === 1 ? '' : 's'} earned XP ${period === 'week' ? 'this week' : 'so far'}, across every exam`;
    emptyTitle = period === 'week' ? 'No XP earned this week yet' : 'No one has earned XP yet';
    emptyHref = '/dashboard#daily';
    emptyCta = 'Answer today’s question';
  } else if (scope === 'exam' && exam) {
    const b = await getLeaderboard(exam.id, period, viewer);
    if (b) {
      const toEntry = (r: (typeof b.top)[number]): Entry => ({
        key: r.userId, rank: r.rank, name: r.name, me: r.me, value: r.scaled,
        chip: <Chip emoji={TIERS[r.tier].emoji} label={TIERS[r.tier].label} />,
        detail: minutes(r.durationMs),
      });
      entries = b.top.map(toEntry);
      me = b.me ? toEntry(b.me) : null;
      participants = b.participants;
    }
    caption = `${participants.toLocaleString()} learner${participants === 1 ? '' : 's'} on the ${exam.code} board ${period === 'week' ? 'this week' : 'all time'}`;
    emptyTitle = period === 'week' ? `No one is on the ${exam.code} board this week yet` : `No one is on the ${exam.code} board yet`;
    emptyHref = `/exams/${exam.id}`;
    emptyCta = 'Take a full mock';
  }

  const podium = entries.slice(0, 3);
  const rest = entries.slice(3);
  const meOutside = me && !entries.some((e) => e.me) ? me : null;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-3xl font-semibold tracking-[-0.03em]"><Trophy className="size-7 text-primary-ink" /> Leaderboards</h1>
        <p className="mt-1 text-muted-foreground">
          {scope === 'league'
            ? 'Your weekly group of up to 30 learners. Earn XP to climb; the top moves up a league every Monday.'
            : scope === 'global'
            ? 'Everyone, across every exam, ranked by XP from practice, mocks and the daily question.'
            : 'Best full mock score on one exam.'}{' '}
          Weekly boards start fresh every Monday (UTC).
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <TabNav label="Board" tabs={[...SCOPES]} current={scope} hrefFor={(k) => href({ scope: k })} />
        {scope !== 'league' && <TabNav label="Period" tabs={[...PERIODS]} current={period} hrefFor={(k) => href({ period: k })} />}
        {scope === 'exam' && exam && (
          <div className="sm:ml-auto"><ExamSwitcher exams={exams.map(({ id, code, title }) => ({ id, code, title }))} value={exam.id} /></div>
        )}
      </div>

      {user.isAnonymous && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm">
          <span>Guests aren&apos;t ranked. Create a free account to get on the board.</span>
          <Button asChild size="sm"><Link href="/sign-up">Create account</Link></Button>
        </div>
      )}
      {!user.isAnonymous && !prof.leaderboardOptIn && (
        <div className="glass rounded-2xl px-4 py-3 text-sm">You&apos;re hidden from leaderboards. <Link href="/settings" className="text-primary-ink underline-offset-2 hover:underline">Show me again</Link></div>
      )}

      {scope === 'league' ? (
        <LeagueBoard current={leagueView?.current ?? null} last={leagueView?.last ?? null} />
      ) : scope === 'exam' && !exam ? (
        <Empty title="No exam boards yet" body="Exam boards appear once someone finishes a full mock exam." href="/explore" cta="Find an exam" />
      ) : participants === 0 ? (
        <Empty title={emptyTitle} body={scope === 'global' ? 'Any practice earns XP and puts you on the board.' : 'Finish a full mock exam to take the top spot.'} href={emptyHref} cta={emptyCta} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground tabular-nums">{caption}</p>
          <ol className="grid grid-cols-3 items-end gap-2 sm:gap-3" aria-label="Top three">
            {podium.map((e) => (
              <li key={e.key} className={cn('glass relative min-w-0 rounded-2xl p-3 text-center sm:rounded-3xl sm:p-5', e.rank === 1 && 'border-banana/60 bg-banana/10 sm:-translate-y-2', e.me && 'ring-2 ring-primary/50')}>
                <div className="text-2xl sm:text-3xl" aria-hidden>{['🥇', '🥈', '🥉'][e.rank - 1]}</div>
                <div className="mt-1 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">#{e.rank}</div>
                <div className="mt-1 truncate font-heading text-sm font-semibold sm:text-lg">{e.name}{e.me && <span className="ml-1 text-sm font-normal text-primary-ink">(you)</span>}</div>
                <div className="font-heading text-2xl font-semibold tabular-nums sm:text-3xl">{e.value.toLocaleString()}{e.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{e.unit}</span>}</div>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground">{e.chip} <span className="max-sm:hidden">{e.detail}</span></div>
              </li>
            ))}
          </ol>
          {(rest.length > 0 || meOutside) && (
            <ol className="glass divide-y divide-hairline overflow-hidden rounded-3xl" aria-label="Rankings">
              {rest.map((e) => <Row key={e.key} e={e} />)}
              {meOutside && (
                <>
                  <li aria-hidden className="py-1 text-center text-muted-foreground">⋯</li>
                  <Row e={meOutside} />
                </>
              )}
            </ol>
          )}
          {!me && !user.isAnonymous && prof.leaderboardOptIn && (
            <p className="text-sm text-muted-foreground">
              You&apos;re not on this board yet.{' '}
              {scope === 'global'
                ? <Link href="/dashboard#daily" className="text-primary-ink underline-offset-2 hover:underline">Answer today&apos;s question</Link>
                : <Link href={`/exams/${exam!.id}`} className="text-primary-ink underline-offset-2 hover:underline">Finish a full mock</Link>} to join.
            </p>
          )}
        </>
      )}

      {scope !== 'league' && (
        <section className="rounded-3xl border p-5 text-sm">
          {scope === 'global' ? (
            <>
              <h2 className="mb-2 font-semibold">Levels</h2>
              <p className="mb-3 text-muted-foreground">Your level comes from all the XP you have ever earned.</p>
              <ul className="flex flex-wrap gap-2">
                {XP_LEVELS.map((l) => <li key={l.label}><Chip emoji={l.emoji} label={`${l.label} · ${l.min.toLocaleString()}+ XP`} /></li>)}
              </ul>
            </>
          ) : (
            <>
              <h2 className="mb-2 font-semibold">How tiers work</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {(['platinum', 'gold', 'silver', 'bronze'] as ScoreTier[]).map((t) => (
                  <li key={t} className="flex items-center gap-2"><Chip emoji={TIERS[t].emoji} label={TIERS[t].label} /> <span className="text-muted-foreground">{TIERS[t].hint}</span></li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {scope === 'exam' && 'Only finished full mocks count; attempts with a lot of tab switching don’t. '}
            Names are shown as first name and last initial; you can hide yourself in <Link href="/settings" className="underline-offset-2 hover:underline">Settings</Link>.
          </p>
        </section>
      )}
    </div>
  );
}

function Chip({ emoji, label }: { emoji: string; label: string }) {
  return <span className="inline-flex items-center gap-1 rounded-full bg-wash px-2 py-0.5 text-xs font-medium whitespace-nowrap text-foreground"><span aria-hidden>{emoji}</span>{label}</span>;
}

function Row({ e }: { e: Entry }) {
  return (
    <li className={cn('flex items-center gap-3 px-4 py-3', e.me && 'bg-primary/8')}>
      <span className="w-10 shrink-0 text-right font-heading font-semibold text-muted-foreground tabular-nums">#{e.rank}</span>
      <span className="min-w-0 flex-1 truncate font-medium">{e.name}{e.me && <span className="ml-1 text-sm font-normal text-primary-ink">(you)</span>}</span>
      {e.chip}
      <span className="hidden w-16 text-right text-xs text-muted-foreground sm:block">{e.detail}</span>
      <span className="min-w-12 text-right font-heading text-lg font-semibold tabular-nums">{e.value.toLocaleString()}{e.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{e.unit}</span>}</span>
    </li>
  );
}

function Empty({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="rounded-3xl border border-dashed p-10 text-center">
      <Trophy className="mx-auto size-9 text-primary-ink" />
      <p className="mt-3 font-heading text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <Button asChild className="mt-4"><Link href={href}>{cta}</Link></Button>
    </div>
  );
}
