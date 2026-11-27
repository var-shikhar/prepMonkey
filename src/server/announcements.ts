import 'server-only';
// One-time "What's new" popups. Each has an id; once a learner closes it, it is
// remembered on their profile (so it doesn't come back on another device).

import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { profile } from '@/db/schema';

/** The announcement currently running; bump the id to show a new one. */
export const CURRENT_ANNOUNCEMENT = 'leaderboards-2026-11';

export async function markSeen(userId: string, id: string) {
  await db.insert(profile).values({ userId, seenAnnouncements: [id] }).onConflictDoUpdate({
    target: profile.userId,
    set: {
      seenAnnouncements: sql`CASE WHEN ${profile.seenAnnouncements} ? ${id} THEN ${profile.seenAnnouncements}
        ELSE ${profile.seenAnnouncements} || jsonb_build_array(${id}::text) END`,
    },
  });
  return { ok: true as const };
}
