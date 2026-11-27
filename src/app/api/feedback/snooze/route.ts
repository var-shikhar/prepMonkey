import { snoozeReviewPrompt } from '@/server/feedback';
import { route } from '@/server/http';

/** "Not now" on the review prompt. */
export const POST = route(async ({ user }) => snoozeReviewPrompt(user.id));
