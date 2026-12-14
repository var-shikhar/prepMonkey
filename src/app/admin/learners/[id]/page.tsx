import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, CalendarDays, History, LineChart } from 'lucide-react';
import { EmailStatus } from '@/components/admin/email-status';
import { SegmentBadge } from '@/components/admin/learner-charts';
import { CoursePerformanceCard } from '@/components/admin/learner-performance';
import { TabNav } from '@/components/admin/tab-nav';
import { ActivityHeatmap } from '@/components/dashboard/activity-heatmap';
import { Button } from '@/components/ui/button';
import { KINDS } from '@/lib/attempt-kinds';
import { fmtDateUTC, relativeDayUTC } from '@/lib/dates';
import { SEGMENTS } from '@/lib/learner-segments';
import { getLearnerDetail, getLearnerPerformance } from '@/server/admin/learners';
import { requireRole } from '@/server/session';

export const metadata = { title: 'Learner' };

const STATUS: Record<string, string> = { active: 'In progress', submitted: 'Finished', expired: 'Timed out', abandoned: 'Abandoned' };
const TABS = [
  { key: 'performance', label: 'Performance', icon: LineChart },
  { key: 'activity', label: 'Activity & courses', icon: CalendarDays },
  { key: 'history', label: 'History', icon: History },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default async function AdminLearnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireRole('admin');
  const [{ id }, { tab: tabParam }] = await Promise.all([params, searchParams]);
  const tab: Tab = TABS.some((t) => t.key === tabParam) ? (tabParam as Tab) : 'performance';
  const [d, perf] = await Promise.all([getLearnerDetail(id), tab === 'performance' ? getLearnerPerformance(id) : null]);
  if (!d) notFound();
  const { user: u } = d;

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href="/admin/learners?tab=learners"><ArrowLeft /> All learners</Link></Button>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-[-0.03em]">{u.name}</h1>
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <span className="truncate">{u.email}</span>
            <EmailStatus verified={u.emailVerified} />
            <span className="shrink-0">· {u.role} · {u.plan === 'pro' ? 'Pro' : 'Free'} plan</span>
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm"><SegmentBadge segment={u.segment} /><span className="text-muted-foreground">{SEGMENTS[u.segment].hint}</span></div>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Fact label="Joined" value={fmtDateUTC(u.joinedAt)} note={u.onboardedAt ? `Onboarded ${fmtDateUTC(u.onboardedAt)}${u.focus ? ` · ${u.focus}` : ''}` : 'Not onboarded yet'} />
        <Fact label="Last active" value={u.lastActive ? relativeDayUTC(u.lastActive) : 'Never'} note={`${u.activeDays} active day${u.activeDays === 1 ? '' : 's'} in total`} />
        <Fact label="Last signed in" value={u.lastSeen ? relativeDayUTC(u.lastSeen.slice(0, 10)) : '—'} note={`${u.interviews} mock interview${u.interviews === 1 ? '' : 's'}`} />
        <Fact label="XP" value={u.xp.toLocaleString()} note={`${d.courses.length} course${d.courses.length === 1 ? '' : 's'}`} />
      </dl>

      <TabNav label="Learner details" tabs={[...TABS]} current={tab} hrefFor={(k) => `/admin/learners/${id}${k === 'performance' ? '' : `?tab=${k}`}`} />

      {tab === 'performance' && perf && (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-2 rounded-3xl border p-3 sm:grid-cols-5">
            <Mini label="Attempts started" value={perf.overall.started} />
            <Mini label="Finished" value={perf.overall.finished} note={perf.overall.completion === null ? undefined : `${perf.overall.completion}% completion`} />
            <Mini label="Questions answered" value={perf.overall.answered} />
            <Mini label="Accuracy" value={perf.overall.accuracy === null ? '—' : `${perf.overall.accuracy}%`} />
            <Mini label="Time practising" value={perf.overall.minutes >= 60 ? `${Math.floor(perf.overall.minutes / 60)} h ${perf.overall.minutes % 60} m` : `${perf.overall.minutes} min`} />
          </dl>
          {perf.courses.length === 0 ? (
            <div className="rounded-3xl border border-dashed p-10 text-center text-sm text-muted-foreground">No scored attempts yet. Mocks, diagnostics and challenges show up here once finished.</div>
          ) : perf.courses.map((c) => <CoursePerformanceCard key={c.examId} c={c} />)}
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-4">
          <section className="glass rounded-3xl p-5">
            <h2 className="mb-3 font-semibold">Practice, last 12 weeks</h2>
            {/* The heatmap's squares grow with its width; keep them dashboard-sized. */}
            <div className="max-w-md"><ActivityHeatmap days={d.heatmap} timeZone="UTC" /></div>
          </section>
          <section className="glass rounded-3xl p-5">
            <h2 className="mb-3 font-semibold">Courses</h2>
            {d.courses.length === 0 ? <p className="text-sm text-muted-foreground">Hasn&apos;t joined a course yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 text-left font-medium">Course</th>
                      <th className="px-2 py-2 text-left font-medium">Joined</th>
                      <th className="px-2 py-2 text-left font-medium">Exam date</th>
                      <th className="px-2 py-2 text-right font-medium">Attempts</th>
                      <th className="px-2 py-2 text-right font-medium">Finished</th>
                      <th className="px-2 py-2 text-right font-medium">Best mock</th>
                      <th className="py-2 pl-2 text-right font-medium">Last attempt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {d.courses.map((c) => (
                      <tr key={c.examId}>
                        <td className="py-2 pr-3"><span className="font-semibold">{c.code}</span> <span className="text-muted-foreground">{c.title}</span></td>
                        <td className="px-2 py-2 whitespace-nowrap">{c.enrolledAt ? fmtDateUTC(c.enrolledAt) : <span className="text-muted-foreground">Not added</span>}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{c.targetDate ? fmtDateUTC(c.targetDate) : '—'}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{c.attempts}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{c.finished}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{c.best ?? '—'}</td>
                        <td className="py-2 pl-2 text-right whitespace-nowrap">{c.lastAt ? relativeDayUTC(c.lastAt.slice(0, 10)) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'history' && (
        <section className="glass rounded-3xl p-5">
          <h2 className="mb-1 font-semibold">Recent attempts</h2>
          <p className="mb-3 text-xs text-muted-foreground">The last 15, of every kind (drills included).</p>
          {d.recent.length === 0 ? <p className="text-sm text-muted-foreground">No attempts yet.</p> : (
            <ul className="divide-y text-sm">
              {d.recent.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate"><span className="font-semibold">{a.code}</span> {KINDS[a.kind as keyof typeof KINDS]?.label ?? a.kind} <span className="text-muted-foreground">· {a.items} questions · {STATUS[a.status] ?? a.status}</span></span>
                  <span className="shrink-0 text-right tabular-nums">
                    {a.scaled !== null && <span className="mr-2 font-medium">{a.scaled}{a.passed !== null && <span className="ml-1 text-xs text-muted-foreground">{a.passed ? 'pass' : 'below pass'}</span>}</span>}
                    <span className="text-muted-foreground">{fmtDateUTC(a.startedAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="glass rounded-3xl p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
      {note && <dd className="mt-0.5 truncate text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

function Mini({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className="px-2 py-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-heading text-lg font-semibold tabular-nums">{typeof value === 'number' ? value.toLocaleString() : value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}
