import { ContributionsQueue, type QueueExam } from '@/components/admin/contributions-queue';
import { listExamsForAdmin } from '@/server/admin/questions';
import { requireRole } from '@/server/session';

export const metadata = { title: 'Contributions' };

export default async function AdminContributionsPage() {
  await requireRole('author', 'admin');
  // Only what the queue shows: codes for labels and skill names for previews and edits.
  const exams: QueueExam[] = (await listExamsForAdmin()).map((ex) => ({
    id: ex.id, code: ex.code, title: ex.title, skills: ex.config.skills.map((s) => ({ id: s.id, name: s.name })),
  }));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Contributions</h1>
        <p className="text-sm text-muted-foreground">
          Resources, questions and interview experiences from learners, oldest first. Approved resources and experiences go live with credit;
          approved questions become drafts in the bank for you to polish and publish. A rejection note is shown to the contributor.
        </p>
      </div>
      <ContributionsQueue exams={exams} />
    </div>
  );
}
