import type { ContributionStatus } from '@/db/schema';
import { CONTRIBUTION_KINDS, type ContributionKind } from '@/lib/resources';
import { listContributionsForAdmin, pendingContributionCount } from '@/server/contributions';
import { route } from '@/server/http';

const STATUSES: ContributionStatus[] = ['pending', 'approved', 'rejected'];

export const GET = route(async ({ req }) => {
  const params = new URL(req.url).searchParams;
  const kind = Object.keys(CONTRIBUTION_KINDS).find((k) => k === params.get('kind')) as ContributionKind | undefined;
  const status = STATUSES.find((s) => s === (params.get('status') ?? 'pending'));
  const examId = params.get('exam')?.slice(0, 80) || undefined;
  const [rows, pending] = await Promise.all([listContributionsForAdmin({ kind, status, examId }), pendingContributionCount()]);
  return { rows, pending };
}, { roles: ['author', 'admin'] });
