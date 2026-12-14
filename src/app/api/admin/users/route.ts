import { countUsersByEmail, listUsers, parseEmailFilter } from '@/server/admin/moderation';
import { route } from '@/server/http';

/** ?q= searches name and email; ?email=verified|unverified filters by whether the address is confirmed. */
export const GET = route(async ({ req }) => {
  const params = new URL(req.url).searchParams;
  const q = params.get('q') ?? undefined;
  const [users, counts] = await Promise.all([listUsers(q, parseEmailFilter(params.get('email'))), countUsersByEmail(q)]);
  return { users, counts };
}, { roles: ['admin'] });
