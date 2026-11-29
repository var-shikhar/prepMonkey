import { CONTRIBUTION_KINDS, type ContributionKind } from '@/lib/resources';
import { reviewContributionSchema } from '@/lib/validators';
import { reviewContribution } from '@/server/contributions';
import { notFound } from '@/server/errors';
import { parseBody, route } from '@/server/http';

/** Approve (with optional edits) or reject one contribution. */
export const PATCH = route<{ kind: string; id: string }>(async ({ req, user, params }) => {
  if (!(params.kind in CONTRIBUTION_KINDS)) throw notFound('That contribution');
  return reviewContribution(user.id, params.kind as ContributionKind, params.id, await parseBody(req, reviewContributionSchema));
}, { roles: ['author', 'admin'] });
