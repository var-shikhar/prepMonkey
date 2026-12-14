import 'server-only';
// Learner analytics for the admin: who signed up, which courses they joined, and
// whether they are still around. Guests are left out everywhere except the guest count.
//
// Every "today" here is the UTC date, whatever the database session's time zone.
// An "active day" is any UTC day on which a learner practised (activity_day), started
// an attempt, or started a mock interview. Everything below builds on that.

import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { guestCounts } from '@/server/guests';
import { PAGE_SIZE, SEGMENTS, type LearnerSort, type Segment } from '@/lib/learner-segments';

export type { Segment } from '@/lib/learner-segments';

const iso = (col: SQL) => sql`to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** Shared CTEs: registered users, their active days and per-user rollups. */
const BASE = sql`
  reg AS (
    SELECT id, name, email, role, created_at FROM "user" WHERE coalesce(is_anonymous, false) = false
  ),
  days AS (
    SELECT a.user_id, a.day FROM activity_day a JOIN reg ON reg.id = a.user_id
    UNION SELECT t.user_id, (t.started_at AT TIME ZONE 'UTC')::date FROM attempt t JOIN reg ON reg.id = t.user_id
    UNION SELECT i.user_id, (i.created_at AT TIME ZONE 'UTC')::date FROM interview i JOIN reg ON reg.id = i.user_id
  ),
  act AS (SELECT user_id, count(*)::int AS days, max(day) AS last_day FROM days GROUP BY user_id),
  stats AS (
    SELECT reg.*, coalesce(act.days, 0) AS active_days, act.last_day,
      CASE
        WHEN act.last_day >= (now() AT TIME ZONE 'UTC')::date - 6 THEN 'active'
        WHEN coalesce(act.days, 0) = 0 AND reg.created_at >= now() - interval '7 days' THEN 'new'
        WHEN coalesce(act.days, 0) = 0 THEN 'never'
        WHEN act.days = 1 THEN 'one-day'
        WHEN act.last_day >= (now() AT TIME ZONE 'UTC')::date - 29 THEN 'lapsing'
        ELSE 'churned'
      END AS segment
    FROM reg LEFT JOIN act ON act.user_id = reg.id
  )`;

export interface LearnerOverview {
  registered: number;
  new7: number;
  new30: number;
  activeToday: number;
  active7: number;
  active30: number;
  guests: { total: number; idle: number };
  segments: Record<Segment, number>;
  funnel: { key: string; label: string; n: number }[];
  daily: { day: string; active: number; signups: number }[];
}

export interface CourseRow {
  examId: string;
  code: string;
  title: string;
  category: string;
  enrolled: number;
  primary: number;
  started: number;
  active7: number;
  attempts30: number;
  finished30: number;
  avgScore: number | null;
  passRate: number | null;
}

export async function getLearnerOverview(): Promise<LearnerOverview> {
  const [totals, segments, funnel, daily, guests] = await Promise.all([
    db.execute<{ registered: number; new7: number; new30: number; today: number; d7: number; d30: number }>(sql`
      WITH ${BASE}
      SELECT
        (SELECT count(*)::int FROM reg) AS registered,
        (SELECT count(*)::int FROM reg WHERE created_at >= now() - interval '7 days') AS new7,
        (SELECT count(*)::int FROM reg WHERE created_at >= now() - interval '30 days') AS new30,
        (SELECT count(DISTINCT user_id)::int FROM days WHERE day = (now() AT TIME ZONE 'UTC')::date) AS today,
        (SELECT count(DISTINCT user_id)::int FROM days WHERE day >= (now() AT TIME ZONE 'UTC')::date - 6) AS d7,
        (SELECT count(DISTINCT user_id)::int FROM days WHERE day >= (now() AT TIME ZONE 'UTC')::date - 29) AS d30`),
    db.execute<{ segment: Segment; n: number }>(sql`WITH ${BASE} SELECT segment, count(*)::int AS n FROM stats GROUP BY segment`),
    db.execute<{ signed: number; onboarded: number; enrolled: number; practised: number; finished: number; returned: number; active: number }>(sql`
      WITH ${BASE}
      SELECT
        (SELECT count(*)::int FROM reg) AS signed,
        (SELECT count(*)::int FROM reg JOIN profile p ON p.user_id = reg.id WHERE p.onboarded_at IS NOT NULL) AS onboarded,
        (SELECT count(DISTINCT e.user_id)::int FROM enrollment e JOIN reg ON reg.id = e.user_id) AS enrolled,
        (SELECT count(*)::int FROM stats WHERE active_days > 0) AS practised,
        (SELECT count(DISTINCT t.user_id)::int FROM attempt t JOIN reg ON reg.id = t.user_id WHERE t.status = 'submitted') AS finished,
        (SELECT count(*)::int FROM stats WHERE active_days >= 2) AS returned,
        (SELECT count(*)::int FROM stats WHERE segment = 'active') AS active`),
    db.execute<{ day: string; active: number; signups: number }>(sql`
      WITH ${BASE}, span AS (SELECT generate_series((now() AT TIME ZONE 'UTC')::date - 29, (now() AT TIME ZONE 'UTC')::date, interval '1 day')::date AS day)
      SELECT to_char(span.day, 'YYYY-MM-DD') AS day,
        (SELECT count(DISTINCT user_id)::int FROM days WHERE days.day = span.day) AS active,
        (SELECT count(*)::int FROM reg WHERE (reg.created_at AT TIME ZONE 'UTC')::date = span.day) AS signups
      FROM span ORDER BY span.day`),
    guestCounts(),
  ]);

  const t = totals.rows[0];
  const f = funnel.rows[0];
  const seg = Object.fromEntries(Object.keys(SEGMENTS).map((k) => [k, 0])) as Record<Segment, number>;
  for (const r of segments.rows) seg[r.segment] = r.n;

  return {
    registered: t?.registered ?? 0,
    new7: t?.new7 ?? 0,
    new30: t?.new30 ?? 0,
    activeToday: t?.today ?? 0,
    active7: t?.d7 ?? 0,
    active30: t?.d30 ?? 0,
    guests,
    segments: seg,
    funnel: [
      { key: 'signed', label: 'Signed up', n: f?.signed ?? 0 },
      { key: 'onboarded', label: 'Finished onboarding', n: f?.onboarded ?? 0 },
      { key: 'enrolled', label: 'Joined a course', n: f?.enrolled ?? 0 },
      { key: 'practised', label: 'Started practising', n: f?.practised ?? 0 },
      { key: 'finished', label: 'Finished an attempt', n: f?.finished ?? 0 },
      { key: 'returned', label: 'Came back another day', n: f?.returned ?? 0 },
      { key: 'active', label: 'Active this week', n: f?.active ?? 0 },
    ],
    daily: daily.rows,
  };
}

export async function getCohorts(): Promise<{ week: string; size: number; retained: (number | null)[] }[]> {
  const cohorts = await db.execute<{ week: string; size: number; w0: number | null; w1: number | null; w2: number | null; w3: number | null; w4: number | null }>(sql`
      WITH ${BASE},
      cohort AS (
        SELECT id, (created_at AT TIME ZONE 'UTC')::date AS joined, date_trunc('week', created_at AT TIME ZONE 'UTC')::date AS week
        FROM reg WHERE created_at >= date_trunc('week', now()) - interval '7 weeks'
      ),
      rel AS (SELECT DISTINCT c.id, c.week, (d.day - c.joined) / 7 AS k FROM cohort c JOIN days d ON d.user_id = c.id AND d.day >= c.joined)
      SELECT to_char(c.week, 'YYYY-MM-DD') AS week, count(*)::int AS size,
        ${sql.join([0, 1, 2, 3, 4].map((k) => sql`
          CASE WHEN c.week + ${7 * k}::int <= (now() AT TIME ZONE 'UTC')::date
            THEN (SELECT count(*)::int FROM rel WHERE rel.week = c.week AND rel.k = ${k}::int) END AS ${sql.raw(`w${k}`)}`), sql`,`)}
      FROM cohort c GROUP BY c.week ORDER BY c.week DESC`);
  return cohorts.rows.map((r) => ({ week: r.week, size: r.size, retained: [r.w0, r.w1, r.w2, r.w3, r.w4] }));
}

export async function getCourseStats(): Promise<CourseRow[]> {
  const courses = await db.execute<{ exam_id: string; code: string; title: string; category: string; enrolled: number; primary_n: number; started: number; active7: number; attempts30: number; finished30: number; avg_score: number | null; pass_rate: number | null }>(sql`
      WITH reg AS (SELECT id FROM "user" WHERE coalesce(is_anonymous, false) = false),
      att AS (SELECT t.* FROM attempt t JOIN reg ON reg.id = t.user_id)
      SELECT x.id AS exam_id, x.code, x.title, x.category,
        (SELECT count(*)::int FROM enrollment e JOIN reg ON reg.id = e.user_id WHERE e.exam_id = x.id) AS enrolled,
        (SELECT count(*)::int FROM profile p JOIN reg ON reg.id = p.user_id WHERE p.primary_exam_id = x.id) AS primary_n,
        (SELECT count(DISTINCT user_id)::int FROM att WHERE att.exam_id = x.id) AS started,
        (SELECT count(DISTINCT user_id)::int FROM att WHERE att.exam_id = x.id AND att.updated_at >= now() - interval '7 days') AS active7,
        (SELECT count(*)::int FROM att WHERE att.exam_id = x.id AND att.started_at >= now() - interval '30 days') AS attempts30,
        (SELECT count(*)::int FROM att WHERE att.exam_id = x.id AND att.started_at >= now() - interval '30 days' AND att.status = 'submitted') AS finished30,
        (SELECT round(avg(scaled))::int FROM att WHERE att.exam_id = x.id AND att.status = 'submitted' AND att.scaled IS NOT NULL AND att.kind IN ('full', 'quick')) AS avg_score,
        (SELECT round(100.0 * avg(CASE WHEN passed THEN 1 ELSE 0 END))::int FROM att WHERE att.exam_id = x.id AND att.status = 'submitted' AND att.passed IS NOT NULL AND att.kind IN ('full', 'quick')) AS pass_rate
      FROM exam x ORDER BY x.sort_order, x.code`);
  return courses.rows.map((r) => ({
    examId: r.exam_id, code: r.code, title: r.title, category: r.category,
    enrolled: r.enrolled, primary: r.primary_n, started: r.started, active7: r.active7,
    attempts30: r.attempts30, finished30: r.finished30, avgScore: r.avg_score, passRate: r.pass_rate,
  }));
}

export interface LearnerRow {
  id: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
  lastActive: string | null;
  lastSeen: string | null;
  activeDays: number;
  attempts: number;
  segment: Segment;
  courses: string[];
}

export async function listLearners(opts: { q?: string; segment?: Segment; exam?: string; sort?: LearnerSort; page?: number }) {
  const where: SQL[] = [sql`true`];
  if (opts.q) where.push(sql`(s.name ILIKE ${`%${opts.q}%`} OR s.email ILIKE ${`%${opts.q}%`})`);
  if (opts.segment) where.push(sql`s.segment = ${opts.segment}`);
  if (opts.exam) where.push(sql`EXISTS (SELECT 1 FROM enrollment e WHERE e.user_id = s.id AND e.exam_id = ${opts.exam})`);
  const order = {
    recent: sql`s.last_day DESC NULLS LAST, s.created_at DESC`,
    joined: sql`s.created_at DESC`,
    days: sql`s.active_days DESC, s.last_day DESC NULLS LAST`,
  }[opts.sort ?? 'recent'];
  const page = Math.max(1, opts.page ?? 1);

  const res = await db.execute<{
    id: string; name: string; email: string; role: string; joined_at: string; last_active: string | null; last_seen: string | null;
    active_days: number; attempts: number; segment: Segment; courses: string[] | null; total: number;
  }>(sql`
    WITH ${BASE}
    SELECT s.id, s.name, s.email, s.role, ${iso(sql`s.created_at`)} AS joined_at,
      to_char(s.last_day, 'YYYY-MM-DD') AS last_active,
      (SELECT ${iso(sql`max(ss.updated_at)`)} FROM session ss WHERE ss.user_id = s.id) AS last_seen,
      s.active_days, s.segment,
      (SELECT count(*)::int FROM attempt t WHERE t.user_id = s.id) AS attempts,
      (SELECT array_agg(x.code ORDER BY x.sort_order) FROM enrollment e JOIN exam x ON x.id = e.exam_id WHERE e.user_id = s.id) AS courses,
      count(*) OVER ()::int AS total
    FROM stats s
    WHERE ${sql.join(where, sql` AND `)}
    ORDER BY ${order}
    LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`);

  return {
    total: res.rows[0]?.total ?? 0,
    page,
    rows: res.rows.map((r): LearnerRow => ({
      id: r.id, name: r.name, email: r.email, role: r.role, joinedAt: r.joined_at, lastActive: r.last_active,
      lastSeen: r.last_seen, activeDays: r.active_days, attempts: r.attempts, segment: r.segment, courses: r.courses ?? [],
    })),
  };
}

export async function getLearnerDetail(userId: string) {
  const [base, courses, recent, heat] = await Promise.all([
    db.execute<{
      id: string; name: string; email: string; email_verified: boolean; role: string; joined_at: string; segment: Segment; active_days: number; last_active: string | null;
      last_seen: string | null; onboarded_at: string | null; focus: string | null; xp: number | null; plan: string | null; timezone: string | null; interviews: number;
    }>(sql`
      WITH ${BASE}
      SELECT s.id, s.name, s.email, (SELECT uu.email_verified FROM "user" uu WHERE uu.id = s.id) AS email_verified,
        s.role, ${iso(sql`s.created_at`)} AS joined_at, s.segment, s.active_days,
        to_char(s.last_day, 'YYYY-MM-DD') AS last_active,
        (SELECT ${iso(sql`max(ss.updated_at)`)} FROM session ss WHERE ss.user_id = s.id) AS last_seen,
        ${iso(sql`p.onboarded_at`)} AS onboarded_at, p.focus, p.xp, p.plan, p.timezone,
        (SELECT count(*)::int FROM interview i WHERE i.user_id = s.id) AS interviews
      FROM stats s LEFT JOIN profile p ON p.user_id = s.id
      WHERE s.id = ${userId}`),
    db.execute<{ exam_id: string; code: string; title: string; enrolled_at: string | null; target_date: string | null; attempts: number; finished: number; best: number | null; last_at: string | null }>(sql`
      WITH ids AS (
        SELECT exam_id FROM enrollment WHERE user_id = ${userId}
        UNION SELECT exam_id FROM attempt WHERE user_id = ${userId}
      )
      SELECT x.id AS exam_id, x.code, x.title,
        ${iso(sql`e.created_at`)} AS enrolled_at, to_char(e.target_date, 'YYYY-MM-DD') AS target_date,
        (SELECT count(*)::int FROM attempt t WHERE t.user_id = ${userId} AND t.exam_id = x.id) AS attempts,
        (SELECT count(*)::int FROM attempt t WHERE t.user_id = ${userId} AND t.exam_id = x.id AND t.status = 'submitted') AS finished,
        (SELECT max(scaled)::int FROM attempt t WHERE t.user_id = ${userId} AND t.exam_id = x.id AND t.status = 'submitted' AND t.kind IN ('full', 'quick')) AS best,
        (SELECT ${iso(sql`max(t.started_at)`)} FROM attempt t WHERE t.user_id = ${userId} AND t.exam_id = x.id) AS last_at
      FROM ids JOIN exam x ON x.id = ids.exam_id
      LEFT JOIN enrollment e ON e.user_id = ${userId} AND e.exam_id = x.id
      ORDER BY last_at DESC NULLS LAST, x.sort_order`),
    db.execute<{ id: string; code: string; kind: string; status: string; started_at: string; scaled: number | null; passed: boolean | null; items: number }>(sql`
      SELECT t.id, x.code, t.kind, t.status, ${iso(sql`t.started_at`)} AS started_at, t.scaled, t.passed, jsonb_array_length(t.item_ids)::int AS items
      FROM attempt t JOIN exam x ON x.id = t.exam_id
      WHERE t.user_id = ${userId} ORDER BY t.started_at DESC LIMIT 15`),
    db.execute<{ day: string; items: number }>(sql`
      SELECT to_char(day, 'YYYY-MM-DD') AS day, items FROM activity_day
      WHERE user_id = ${userId} AND day >= (now() AT TIME ZONE 'UTC')::date - 7 * 12`),
  ]);
  const u = base.rows[0];
  if (!u) return null;
  return {
    user: {
      id: u.id, name: u.name, email: u.email, emailVerified: u.email_verified, role: u.role, joinedAt: u.joined_at, segment: u.segment, activeDays: u.active_days,
      lastActive: u.last_active, lastSeen: u.last_seen, onboardedAt: u.onboarded_at, focus: u.focus, xp: u.xp ?? 0,
      plan: u.plan ?? 'free', timezone: u.timezone ?? 'UTC', interviews: u.interviews,
    },
    courses: courses.rows.map((r) => ({
      examId: r.exam_id, code: r.code, title: r.title, enrolledAt: r.enrolled_at, targetDate: r.target_date,
      attempts: r.attempts, finished: r.finished, best: r.best, lastAt: r.last_at,
    })),
    recent: recent.rows.map((r) => ({ id: r.id, code: r.code, kind: r.kind, status: r.status, startedAt: r.started_at, scaled: r.scaled, passed: r.passed, items: r.items })),
    heatmap: heat.rows,
  };
}

// ---------------------------------------------------------------- one learner's performance

export type Tier = 'top' | 'middle' | 'bottom';
/** Thirds of the field: percentile 0–100, where 100 beats everyone. */
export const tierFor = (percentile: number): Tier => (percentile >= 200 / 3 ? 'top' : percentile >= 100 / 3 ? 'middle' : 'bottom');

export interface CoursePerformance {
  examId: string;
  code: string;
  title: string;
  passing: number;
  scaleMax: number;
  scaleMin: number;
  attempts: { id: string; kind: string; finishedAt: string; scaled: number; passed: boolean | null; percentile: number; tier: Tier; correct: number; items: number; durationMs: number | null }[];
  best: number;
  average: number;
  latest: number;
  passRate: number | null;
  /** where the learner's best score sits among every learner's best on this course */
  standing: { rank: number; of: number; percentile: number; tier: Tier };
  skills: { id: string; name: string; answered: number; accuracy: number }[];
}

/**
 * Scored attempts (full and quick mocks, diagnostics, adaptive tests, challenges, assignments) per
 * course, each placed against every scored attempt on that course, plus the learner's standing
 * (their best against everyone's best) and accuracy by skill. Registered learners only.
 */
export async function getLearnerPerformance(userId: string) {
  const [attempts, standing, skills, overall] = await Promise.all([
    db.execute<{ id: string; exam_id: string; code: string; title: string; config: { scale: { min: number; max: number; passing: number }; skills: { id: string; name: string }[] }; kind: string; finished_at: string; scaled: number; passed: boolean | null; pct: number; correct: number; items: number; duration_ms: number | null }>(sql`
      WITH scored AS (
        SELECT t.id, t.user_id, t.exam_id, t.kind, t.finished_at, t.scaled, t.passed, t.summary,
          -- With nothing to compare against, a lone attempt counts as the top.
          CASE WHEN count(*) OVER (PARTITION BY t.exam_id) = 1 THEN 1 ELSE percent_rank() OVER (PARTITION BY t.exam_id ORDER BY t.scaled) END AS pr
        FROM attempt t JOIN "user" u ON u.id = t.user_id AND coalesce(u.is_anonymous, false) = false
        WHERE t.status = 'submitted' AND t.scaled IS NOT NULL
          AND t.exam_id IN (SELECT exam_id FROM attempt WHERE user_id = ${userId})
      )
      SELECT s.id, s.exam_id, x.code, x.title, x.config, s.kind, ${iso(sql`s.finished_at`)} AS finished_at, s.scaled, s.passed,
        round((100 * s.pr)::numeric, 1)::float AS pct,
        coalesce((s.summary->>'correctCount')::int, 0) AS correct, coalesce((s.summary->>'itemCount')::int, 0) AS items,
        (s.summary->>'durationMs')::float AS duration_ms
      FROM scored s JOIN exam x ON x.id = s.exam_id
      WHERE s.user_id = ${userId}
      ORDER BY s.exam_id, s.finished_at`),
    db.execute<{ exam_id: string; rank: number; of: number; pct: number }>(sql`
      WITH best AS (
        SELECT t.exam_id, t.user_id, max(t.scaled) AS best
        FROM attempt t JOIN "user" u ON u.id = t.user_id AND coalesce(u.is_anonymous, false) = false
        WHERE t.status = 'submitted' AND t.scaled IS NOT NULL
          AND t.exam_id IN (SELECT exam_id FROM attempt WHERE user_id = ${userId})
        GROUP BY t.exam_id, t.user_id
      ),
      ranked AS (
        SELECT exam_id, user_id,
          rank() OVER (PARTITION BY exam_id ORDER BY best DESC)::int AS rank,
          count(*) OVER (PARTITION BY exam_id)::int AS of,
          percent_rank() OVER (PARTITION BY exam_id ORDER BY best) AS pr
        FROM best
      )
      SELECT exam_id, rank, of, round((100 * pr)::numeric, 1)::float AS pct FROM ranked WHERE user_id = ${userId}`),
    db.execute<{ exam_id: string; skill: string; answered: number; correct: number }>(sql`
      SELECT exam_id, skill, count(*)::int AS answered, count(*) FILTER (WHERE correct)::int AS correct
      FROM attempt_item WHERE user_id = ${userId} AND answered
      GROUP BY exam_id, skill`),
    db.execute<{ started: number; finished: number; answered: number; correct: number; minutes: number }>(sql`
      SELECT
        (SELECT count(*)::int FROM attempt WHERE user_id = ${userId}) AS started,
        (SELECT count(*)::int FROM attempt WHERE user_id = ${userId} AND status = 'submitted') AS finished,
        (SELECT count(*)::int FROM attempt_item WHERE user_id = ${userId} AND answered) AS answered,
        (SELECT count(*)::int FROM attempt_item WHERE user_id = ${userId} AND answered AND correct) AS correct,
        (SELECT coalesce(sum(minutes), 0)::int FROM activity_day WHERE user_id = ${userId}) AS minutes`),
  ]);

  const standingBy = new Map(standing.rows.map((r) => [r.exam_id, r]));
  const courses = new Map<string, CoursePerformance>();
  for (const a of attempts.rows) {
    let c = courses.get(a.exam_id);
    if (!c) {
      const s = standingBy.get(a.exam_id);
      // A lone learner has percent_rank 0; with nobody to compare against, call them top.
      const pct = s && s.of > 1 ? s.pct : 100;
      c = {
        examId: a.exam_id, code: a.code, title: a.title,
        passing: a.config.scale.passing, scaleMin: a.config.scale.min, scaleMax: a.config.scale.max,
        attempts: [], best: 0, average: 0, latest: 0, passRate: null,
        standing: { rank: s?.rank ?? 1, of: s?.of ?? 1, percentile: pct, tier: tierFor(pct) },
        skills: skills.rows.filter((k) => k.exam_id === a.exam_id).map((k) => ({
          id: k.skill, name: a.config.skills.find((x) => x.id === k.skill)?.name ?? k.skill,
          answered: k.answered, accuracy: Math.round((100 * k.correct) / k.answered),
        })).sort((x, y) => y.accuracy - x.accuracy),
      };
      courses.set(a.exam_id, c);
    }
    c.attempts.push({
      id: a.id, kind: a.kind, finishedAt: a.finished_at, scaled: a.scaled, passed: a.passed,
      percentile: a.pct, tier: tierFor(a.pct), correct: a.correct, items: a.items, durationMs: a.duration_ms,
    });
  }
  for (const c of courses.values()) {
    const scores = c.attempts.map((a) => a.scaled);
    c.best = Math.max(...scores);
    c.average = Math.round(scores.reduce((s, n) => s + n, 0) / scores.length);
    c.latest = scores.at(-1)!;
    const judged = c.attempts.filter((a) => a.passed !== null);
    c.passRate = judged.length ? Math.round((100 * judged.filter((a) => a.passed).length) / judged.length) : null;
  }

  const o = overall.rows[0]!;
  return {
    overall: {
      started: o.started, finished: o.finished, answered: o.answered, minutes: o.minutes,
      accuracy: o.answered ? Math.round((100 * o.correct) / o.answered) : null,
      completion: o.started ? Math.round((100 * o.finished) / o.started) : null,
    },
    // Busiest course first.
    courses: [...courses.values()].sort((a, b) => b.attempts.length - a.attempts.length),
  };
}
