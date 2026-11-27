import { dailyAnswerSchema } from '@/lib/validators';
import { answerDaily, getDaily } from '@/server/daily';
import { notFound } from '@/server/errors';
import { parseBody, route } from '@/server/http';

/** Today's question for an exam (and the learner's answer, once given). */
export const GET = route(async ({ req, user }) => {
  const examId = new URL(req.url).searchParams.get('examId');
  const state = examId ? await getDaily(user.id, examId) : null;
  if (!state) throw notFound('Today’s question');
  return state;
});

export const POST = route(async ({ req, user }) => {
  const { examId, selected } = await parseBody(req, dailyAnswerSchema);
  return answerDaily(user.id, examId, selected);
});
