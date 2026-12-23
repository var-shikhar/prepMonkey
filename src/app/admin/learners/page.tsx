import Link from 'next/link';
import { Activity, BookOpen, ChevronLeft, ChevronRight, Repeat, Users } from 'lucide-react';
import { CohortGrid, DailyBars, Funnel, SegmentBadge, SegmentCards } from '@/components/admin/learner-charts';
import { LearnerFilters } from '@/components/admin/learner-filters';
import { TabNav } from '@/components/admin/tab-nav';
import { Button } from '@/components/ui/button';
import { fmtDateUTC as fmtDate, relativeDayUTC as ago } from '@/lib/dates';
import { isSegment, isSort, PAGE_SIZE, type Segment } from '@/lib/learner-segments';
import { getCohorts, getCourseStats, getLearnerOverview, listLearners } from '@/server/admin/learners';
import { examOptions, listExamsForAdmin } from '@/server/admin/questions';
import { GUEST_IDLE_DAYS } from '@/server/guests';
import { requireRole } from '@/server/session';

export const metadata = { title: 'Learners' };

const TABS = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'courses', label: 'Courses', icon: BookOpen },
  { key: 'retention', label: 'Retention', icon: Repeat },
  { key: 'learners', label: 'Learners', icon: Users },
] as const;
type Tab = (typeof TABS)[number]['key'];
type Params = { tab?: string; q?: string; segment?: string; course?: string; sort?: string; page?: string };

/** A link to this page with some parameters changed; filters only travel with the learner list. */
function hrefWith(params: Params, patch: Partial<Params>) {
  const merged: Params = { ...params, ...patch };
  if (merged.tab !== 'learners') { delete merged.q; delete merged.segment; delete merged.course; delete merged.sort; delete merged.page; }
  if (merged.tab === 'overview') delete merged.tab;
  if (!('page' in patch)) delete merged.page;
  const qs = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return `/admin/learners${qs ? `?${qs}` : ''}`;
}

export default async function AdminLearnersPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireRole('admin');
  const params = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'overview';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Learners</h1>
        <p className="text-sm text-muted-foreground">Who signed up, which courses they joined, and who is still practising. Registered accounts only; days are UTC.</p>
      </div>
      <TabNav label="Learner analytics" tabs={[...TABS]} current={tab} hrefFor={(k) => hrefWith(params, { tab: k })} />
      {tab === 'overview' && <OverviewTab />}
      {tab === 'courses' && <CoursesTab params={params} />}
      {tab === 'retention' && <RetentionTab params={params} />}
      {tab === 'learners' && <LearnersTab params={params} />}
    </div>
  );
}

async function OverviewTab() {
  const o = await getLearnerOverview();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Registered" value={o.registered} note={`+${o.new7} this week · +${o.new30} in 30 days`} />
        <Stat label="Active today" value={o.activeToday} note={pctNote(o.activeToday, o.registered)} />
        <Stat label="Active, 7 days" value={o.active7} note={pctNote(o.active7, o.registered)} />
        <Stat label="Active, 30 days" value={o.active30} note={pctNote(o.active30, o.registered)} />
        <Stat label="Guest accounts" value={o.guests.total} note={`${o.guests.idle} idle for ${GUEST_IDLE_DAYS}+ days`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="glass space-y-6 rounded-3xl p-5">
          <div>
            <h2 className="font-semibold">Active learners per day</h2>
            <p className="mb-3 text-xs text-muted-foreground">Learners who practised, started an attempt or an interview. Last 30 days.</p>
            <DailyBars data={o.daily.map((d) => ({ day: d.day, value: d.active }))} unit={['learner', 'learners']} label="Active learners per day" />
          </div>
          <div>
            <h2 className="font-semibold">Sign-ups per day</h2>
            <p className="mb-3 text-xs text-muted-foreground">New registered accounts. A guest who signs up counts on the day they sign up.</p>
            <DailyBars data={o.daily.map((d) => ({ day: d.day, value: d.signups }))} unit={['sign-up', 'sign-ups']} label="Sign-ups per day" />
          </div>
        </section>
        <section className="glass rounded-3xl p-5">
          <h2 className="font-semibold">From sign-up to habit</h2>
          <p className="mb-4 text-xs text-muted-foreground">Share of all registered learners who reached each step.</p>
          <Funnel steps={o.funnel} />
          <p className="mt-5 text-xs text-muted-foreground">
            Who dropped off where? See <Link href="/admin/learners?tab=retention" className="text-primary-ink underline-offset-2 hover:underline">Retention</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}

async function CoursesTab({ params }: { params: Params }) {
  const courses = (await getCourseStats()).sort((a, b) => b.enrolled - a.enrolled || b.started - a.started);
  const active = courses.filter((c) => c.enrolled + c.started > 0);
  const idle = courses.length - active.length;
  return (
    <section className="glass rounded-3xl p-5">
      <p className="mb-3 text-xs text-muted-foreground">Joined = added the course (first attempt, onboarding or “Add to my exams”). Main = picked as their main course. Avg score and pass rate come from finished full and quick mocks. Pick a course to see its learners.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 text-left font-medium">Course</th>
              {['Joined', 'Main', 'Started', 'Active 7d', 'Attempts 30d', 'Finished 30d', 'Avg score', 'Pass rate'].map((h) => <th key={h} className="px-2 py-2 text-right font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {active.map((c) => (
              <tr key={c.examId} className="hover:bg-wash/60">
                <td className="py-2 pr-3">
                  <Link href={hrefWith(params, { tab: 'learners', course: c.examId })} className="hover:underline"><span className="font-semibold">{c.code}</span> <span className="text-muted-foreground">{c.title}</span></Link>
                </td>
                {[c.enrolled, c.primary, c.started, c.active7, c.attempts30, c.finished30].map((n, i) => <td key={i} className="px-2 py-2 text-right tabular-nums">{n.toLocaleString()}</td>)}
                <td className="px-2 py-2 text-right tabular-nums">{c.avgScore ?? '—'}</td>
                <td className="px-2 py-2 text-right tabular-nums">{c.passRate === null ? '—' : `${c.passRate}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {idle > 0 && <p className="mt-3 text-xs text-muted-foreground">{idle} course{idle === 1 ? ' has' : 's have'} no learners yet and {idle === 1 ? 'is' : 'are'} hidden.</p>}
    </section>
  );
}

async function RetentionTab({ params }: { params: Params }) {
  const [o, cohorts] = await Promise.all([getLearnerOverview(), getCohorts()]);
  return (
    <div className="space-y-4">
      <section className="space-y-3">
        <div>
          <h2 className="font-semibold">Where learners are now</h2>
          <p className="text-xs text-muted-foreground">Every registered learner is in exactly one group. Pick one to see who is in it.</p>
        </div>
        <SegmentCards counts={o.segments} total={o.registered} hrefFor={(s?: Segment) => hrefWith(params, { tab: 'learners', segment: s })} />
      </section>
      <section className="glass rounded-3xl p-5">
        <h2 className="font-semibold">Do they come back?</h2>
        <p className="mb-3 text-xs text-muted-foreground">Weekly sign-up cohorts, last 8 weeks.</p>
        <CohortGrid cohorts={cohorts} />
      </section>
    </div>
  );
}

async function LearnersTab({ params }: { params: Params }) {
  const segment = isSegment(params.segment) ? params.segment : undefined;
  const sort = isSort(params.sort) ? params.sort : undefined;
  const page = Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1);
  const [list, exams] = await Promise.all([
    listLearners({ q: params.q?.trim() || undefined, segment, exam: params.course || undefined, sort, page }),
    listExamsForAdmin(),
  ]);
  const pages = Math.max(1, Math.ceil(list.total / PAGE_SIZE));
  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1"><LearnerFilters exams={examOptions(exams)} /></div>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{list.total.toLocaleString()} learner{list.total === 1 ? '' : 's'}</span>
      </div>
      <div className="glass overflow-x-auto rounded-3xl">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="border-b bg-wash text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Learner</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 font-medium">Courses</th>
              <th className="px-3 py-2.5 font-medium">Joined</th>
              <th className="px-3 py-2.5 font-medium">Last active</th>
              <th className="px-3 py-2.5 text-right font-medium">Active days</th>
              <th className="px-4 py-2.5 text-right font-medium">Attempts</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">No learners match these filters.</td></tr>
            ) : list.rows.map((r) => (
              <tr key={r.id} className="hover:bg-wash/60">
                <td className="max-w-64 px-4 py-2.5">
                  <Link href={`/admin/learners/${r.id}`} className="block truncate font-medium hover:underline">{r.name}</Link>
                  <span className="block truncate text-xs text-muted-foreground">{r.email}</span>
                </td>
                <td className="px-3 py-2.5"><SegmentBadge segment={r.segment} /></td>
                <td className="max-w-48 px-3 py-2.5 text-xs">{r.courses.length ? r.courses.join(', ') : <span className="text-muted-foreground">—</span>}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-muted-foreground">{fmtDate(r.joinedAt)}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">{r.lastActive ? ago(r.lastActive) : <span className="text-muted-foreground">Never</span>}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.activeDays}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{r.attempts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="flex items-center justify-end gap-2" aria-label="Pages">
          <span className="mr-1 text-sm text-muted-foreground tabular-nums">Page {list.page} of {pages}</span>
          <Button asChild variant="outline" size="sm" disabled={list.page <= 1}>
            {list.page <= 1 ? <span aria-disabled><ChevronLeft /> Previous</span> : <Link href={hrefWith(params, { page: String(list.page - 1) })} scroll={false}><ChevronLeft /> Previous</Link>}
          </Button>
          <Button asChild variant="outline" size="sm" disabled={list.page >= pages}>
            {list.page >= pages ? <span aria-disabled>Next <ChevronRight /></span> : <Link href={hrefWith(params, { page: String(list.page + 1) })} scroll={false}>Next <ChevronRight /></Link>}
          </Button>
        </nav>
      )}
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="glass rounded-3xl p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">{value.toLocaleString()}</div>
      {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

const pctNote = (n: number, of: number) => `${of ? Math.round((100 * n) / of) : 0}% of registered`;
