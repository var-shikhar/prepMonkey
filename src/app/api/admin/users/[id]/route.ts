import { updateUserSchema } from '@/lib/validators';
import { setInterviewAccess, setUserRole } from '@/server/admin/moderation';
import { parseBody, route } from '@/server/http';

export const PATCH = route<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, updateUserSchema);
  return 'role' in body ? setUserRole(user.id, params.id, body.role) : setInterviewAccess(params.id, body.interviewAccess);
}, { roles: ['admin'] });
