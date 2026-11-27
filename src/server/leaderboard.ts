import 'server-only';
// Per-exam leaderboards: each learner's best finished full mock, this week or all time.
// Registered learners who haven't opted out only. Ties go to the faster finish, then the
// earlier one. Attempts with heavy tab-switching don't count.

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { firstNameInitial, tierForScore, type ScoreTier } from '@/lib/leaderboard';

export type Period = 'week' | 'all';
/** Tab switches plus full-screen exits above this keep an attempt off the boards. */
export const INTEGRITY_LIMIT = 10;

export interface BoardRow {
  rank: number;
  userId: string;
  name: string;
  scaled: number;
  durationMs: number | null;
  finishedAt: string;
  tier: ScoreTier;
  me: boolean;
}

export interface Board {
  examId: string;
  period: Period;
  participants: number;
  top: BoardRow[];
  /** the viewer's row, even when outside the top; null if not on this board */
  me: BoardRow | null;
  scale: { min: number; max: number; passing: number };
}

const SINCE: Record<Period, ReturnType<typeof sql>> = {
  week: sql`AND t.finished_at >= date_trunc('week', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,
  all: sql``,
};

export async function getLeaderboard(examId: string, period: Period, viewerId: string | null, limit = 50): Promise<Board | null> {
  const [examRow] = (await db.execute<{ config: { scale: { min: number; max: number; passing: number } } }>(
    sql`SELECT config FROM exam WHERE id = ${examId} AND is_published`,
  )).rows;
  if (!examRow) return null;
  const scale = examRow.config.scale;

  const res = await db.execute<{ rank: number; user_id: string; name: string; scaled: number; duration_ms: number | null; finished_at: string; total: number }>(sql`
    WITH best AS (
      SELECT DISTINCT ON (t.user_id) t.user_id, u.name, t.scaled, (t.summary->>'durationMs')::float AS duration_ms, t.finished_at
      FROM attempt t
      JOIN "user" u ON u.id = t.user_id AND coalesce(u.is_anonymous, false) = false
      LEFT JOIN profile p ON p.user_id = t.user_id
      WHERE t.exam_id = ${examId} AND t.kind = 'full' AND t.status = 'submitted' AND t.scaled IS NOT NULL
        AND coalesce(p.leaderboard_opt_in, true)
        AND coalesce((t.integrity->>'blurs')::int, 0) + coalesce((t.integrity->>'fullscreenExits')::int, 0) <= ${INTEGRITY_LIMIT}
        ${SINCE[period]}
      ORDER BY t.user_id, t.scaled DESC, duration_ms ASC NULLS LAST, t.finished_at ASC
    ),
    ranked AS (
      SELECT *, row_number() OVER (ORDER BY scaled DESC, duration_ms ASC NULLS LAST, finished_at ASC)::int AS rank,
        count(*) OVER ()::int AS total
      FROM best
    )
    SELECT rank, user_id, name, scaled, duration_ms,
      to_char(finished_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS finished_at, total
    FROM ranked
    WHERE rank <= ${limit} OR user_id = ${viewerId ?? ''}
    ORDER BY rank`);

  const rows = res.rows.map((r): BoardRow => ({
    rank: r.rank, userId: r.user_id, name: firstNameInitial(r.name), scaled: r.scaled, durationMs: r.duration_ms,
    finishedAt: r.finished_at, tier: tierForScore(r.scaled, scale), me: r.user_id === viewerId,
  }));
  return {
    examId, period, scale,
    participants: res.rows[0]?.total ?? 0,
    top: rows.filter((r) => r.rank <= limit),
    me: rows.find((r) => r.me) ?? null,
  };
}

/** The viewer's rank this week and all time on one exam (exam page card, results page). */
export async function getMyRanks(examId: string, userId: string) {
  const [week, all] = await Promise.all([getLeaderboard(examId, 'week', userId, 0), getLeaderboard(examId, 'all', userId, 0)]);
  return {
    week: week ? { rank: week.me?.rank ?? null, of: week.participants } : null,
    all: all ? { rank: all.me?.rank ?? null, of: all.participants, tier: all.me?.tier ?? null } : null,
  };
}

/** Exams worth showing a board for: any with a ranked full mock, plus the viewer's own. */
export async function leaderboardExams(userId: string | null) {
  const res = await db.execute<{ id: string; code: string; title: string; players: number; mine: boolean }>(sql`
    SELECT x.id, x.code, x.title,
      (SELECT count(DISTINCT t.user_id)::int FROM attempt t WHERE t.exam_id = x.id AND t.kind = 'full' AND t.status = 'submitted') AS players,
      EXISTS (SELECT 1 FROM enrollment e WHERE e.exam_id = x.id AND e.user_id = ${userId ?? ''}) AS mine
    FROM exam x WHERE x.is_published ORDER BY x.sort_order, x.code`);
  return res.rows.filter((r) => r.players > 0 || r.mine);
}

// ---------------------------------------------------------------- global

export interface GlobalRow {
  rank: number;
  userId: string;
  name: string;
  /** XP in the period: this week, or all time */
  xp: number;
  /** all-time XP, which sets the level */
  totalXp: number;
  exams: number;
  me: boolean;
}

export interface GlobalBoard { period: Period; participants: number; top: GlobalRow[]; me: GlobalRow | null }

/**
 * One board across every exam, ranked by XP (scores on different exams can't be compared;
 * XP is earned everywhere). This week counts XP since Monday (UTC); all time uses total XP.
 */
export async function getGlobalLeaderboard(period: Period, viewerId: string | null, limit = 50): Promise<GlobalBoard> {
  const xpExpr = period === 'week'
    ? sql`(SELECT coalesce(sum(a.xp), 0)::int FROM activity_day a WHERE a.user_id = u.id AND a.day >= (date_trunc('week', now() AT TIME ZONE 'UTC'))::date)`
    : sql`coalesce(p.xp, 0)`;
  const res = await db.execute<{ rank: number; user_id: string; name: string; xp: number; total_xp: number; exams: number; total: number }>(sql`
    WITH scored AS (
      SELECT u.id AS user_id, u.name, ${xpExpr} AS xp, coalesce(p.xp, 0) AS total_xp,
        (SELECT count(DISTINCT t.exam_id)::int FROM attempt t WHERE t.user_id = u.id) AS exams
      FROM "user" u LEFT JOIN profile p ON p.user_id = u.id
      WHERE coalesce(u.is_anonymous, false) = false AND coalesce(p.leaderboard_opt_in, true)
    ),
    ranked AS (
      SELECT *, row_number() OVER (ORDER BY xp DESC, total_xp DESC, user_id)::int AS rank, count(*) OVER ()::int AS total
      FROM scored WHERE xp > 0
    )
    SELECT * FROM ranked WHERE rank <= ${limit} OR user_id = ${viewerId ?? ''} ORDER BY rank`);
  const rows = res.rows.map((r): GlobalRow => ({
    rank: r.rank, userId: r.user_id, name: firstNameInitial(r.name), xp: r.xp, totalXp: r.total_xp, exams: r.exams, me: r.user_id === viewerId,
  }));
  return { period, participants: res.rows[0]?.total ?? 0, top: rows.filter((r) => r.rank <= limit), me: rows.find((r) => r.me) ?? null };
}
