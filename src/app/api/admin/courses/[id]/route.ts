import { examVisibilitySchema } from '@/lib/validators';
import { setCourseVisibility } from '@/server/admin/courses';
import { parseBody, route } from '@/server/http';

/** Hide or show a course. Admins only: it changes what every learner can open. */
export const PATCH = route<{ id: string }>(async ({ req, params }) => {
  const { published } = await parseBody(req, examVisibilitySchema);
  return setCourseVisibility(params.id, published);
}, { roles: ['admin'] });
