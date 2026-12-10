import { getCourseImpact } from '@/server/admin/courses';
import { route } from '@/server/http';

export const GET = route<{ id: string }>(async ({ params }) => getCourseImpact(params.id), { roles: ['admin'] });
