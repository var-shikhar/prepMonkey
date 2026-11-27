import { ticketUpdateSchema } from '@/lib/validators';
import { updateTicket } from '@/server/feedback';
import { parseBody, route } from '@/server/http';

/** Reply to a ticket and/or change its status. */
export const PATCH = route<{ id: string }>(
  async ({ req, user, params }) => updateTicket(user.id, params.id, await parseBody(req, ticketUpdateSchema)),
  { roles: ['admin'] },
);
