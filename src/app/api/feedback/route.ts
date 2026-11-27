import { feedbackSchema } from '@/lib/validators';
import { myFeedback, submitFeedback } from '@/server/feedback';
import { parseBody, route } from '@/server/http';

/** The signed-in learner's (or guest's) own reviews and tickets, with replies. */
export const GET = route(async ({ user }) => myFeedback(user.id));

export const POST = route(async ({ req, user }) => submitFeedback(user, await parseBody(req, feedbackSchema)));
