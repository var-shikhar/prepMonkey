import { notFound } from '@/server/errors';
import { route } from '@/server/http';
import { getQuestionResources } from '@/server/resources';
import { isStaff } from '@/server/session';

/** Further reading for one question, shown after it is answered: `?question=<id>`. */
export const GET = route(async ({ req, user }) => {
  const questionId = new URL(req.url).searchParams.get('question')?.slice(0, 80);
  const found = questionId ? await getQuestionResources(questionId, { staff: isStaff(user) }) : null;
  if (!found) throw notFound('That question');
  return found;
});
