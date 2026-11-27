import { feedbackSummary, listFeedbackForAdmin } from '@/server/feedback';
import { route } from '@/server/http';

const STATUSES = ['open', 'in-progress', 'resolved', 'closed', 'active'] as const;

export const GET = route(async ({ req }) => {
  const params = new URL(req.url).searchParams;
  const kind = params.get('kind') === 'review' ? 'review' : 'ticket';
  const status = STATUSES.find((s) => s === params.get('status'));
  const [rows, summary] = await Promise.all([listFeedbackForAdmin({ kind, status }), feedbackSummary()]);
  return { rows, summary };
}, { roles: ['admin'] });
