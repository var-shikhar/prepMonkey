import { contributionSchema } from '@/lib/validators';
import { myContributions, submitContribution } from '@/server/contributions';
import { parseBody, route } from '@/server/http';

/** The signed-in learner's own contributions, with status and the reviewer's note. */
export const GET = route(async ({ user }) => myContributions(user.id));

/** Share a resource, a question or an interview experience. Registered accounts only, rate-limited per hour. */
export const POST = route(async ({ req, user }) => submitContribution(user, await parseBody(req, contributionSchema)));
