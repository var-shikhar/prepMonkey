import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';

/** Guests with no sign-in and no activity for this many days are deleted. */
export const GUEST_IDLE_DAYS = 7;

/**
 * Guests idle for GUEST_IDLE_DAYS: created before the cutoff, no session used since
 * (Better Auth refreshes session.updated_at about once a day while it is in use), and
 * no activity since. Guests who own a team or a team assignment are kept, because
 * deleting them would delete those for the other members too.
 */
const idleGuests = (days: number) => sql`
  u.is_anonymous = true
  AND u.created_at < now() - make_interval(days => ${days}::int)
  AND NOT EXISTS (SELECT 1 FROM session s WHERE s.user_id = u.id AND s.updated_at >= now() - make_interval(days => ${days}::int))
  AND NOT EXISTS (SELECT 1 FROM activity_day a WHERE a.user_id = u.id AND a.day >= ((now() - make_interval(days => ${days}::int)) AT TIME ZONE 'UTC')::date)
  AND NOT EXISTS (SELECT 1 FROM organization o WHERE o.created_by = u.id)
  AND NOT EXISTS (SELECT 1 FROM assignment t WHERE t.created_by = u.id)`;

/** Deletes idle guests; their attempts, profile, activity and sessions cascade away. */
export async function purgeIdleGuests(days = GUEST_IDLE_DAYS): Promise<number> {
  const res = await db.execute(sql`DELETE FROM "user" u WHERE ${idleGuests(days)} RETURNING u.id`);
  return res.rows.length;
}

export async function guestCounts(days = GUEST_IDLE_DAYS) {
  const res = await db.execute<{ total: number; idle: number }>(sql`
    SELECT count(*)::int AS total, count(*) FILTER (WHERE ${idleGuests(days)})::int AS idle
    FROM "user" u WHERE u.is_anonymous = true`);
  return res.rows[0] ?? { total: 0, idle: 0 };
}
