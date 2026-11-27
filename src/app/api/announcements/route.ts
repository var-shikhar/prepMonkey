import { announcementSchema } from '@/lib/validators';
import { markSeen } from '@/server/announcements';
import { parseBody, route } from '@/server/http';

/** Mark a "What's new" popup as seen. */
export const POST = route(async ({ req, user }) => markSeen(user.id, (await parseBody(req, announcementSchema)).id));
