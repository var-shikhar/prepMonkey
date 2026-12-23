import { FeedbackInbox } from '@/components/admin/feedback-inbox';
import { requireRole } from '@/server/session';

export const metadata = { title: 'Feedback' };

export default async function AdminFeedbackPage() {
  await requireRole('admin');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Feedback</h1>
        <p className="text-sm text-muted-foreground">Support tickets and product reviews from learners and guests. Replies appear on the learner&apos;s Help &amp; feedback page. Pricing answers are on the <a href="/admin/pricing-survey" className="text-primary-ink hover:underline">pricing survey</a> page.</p>
      </div>
      <FeedbackInbox />
    </div>
  );
}
