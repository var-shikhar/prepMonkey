import { pricingSurveySchema } from '@/lib/pricing-survey';
import { parseBody, route } from '@/server/http';
import { myPricingAnswers, submitPricingSurvey } from '@/server/surveys';

/** The learner's own answers (to prefill the form). */
export const GET = route(async ({ user }) => ({ answers: await myPricingAnswers(user.id) }));

export const POST = route(async ({ req, user }) => submitPricingSurvey(user.id, await parseBody(req, pricingSurveySchema)));
