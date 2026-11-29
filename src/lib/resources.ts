// Learning resources and community contributions: the parts shared by the
// server, the content validator and the UI (kinds, labels, URL safety, attribution).

import type { ContributionStatus, InterviewOutcome, ResourceKind } from '@/db/schema';
import { firstNameInitial } from './leaderboard';

export const RESOURCE_KINDS: Record<ResourceKind, string> = {
  docs: 'Docs',
  article: 'Article',
  video: 'Video',
  course: 'Course',
  cheatsheet: 'Cheat sheet',
  tool: 'Tool',
  book: 'Book',
};
export const RESOURCE_KIND_IDS = Object.keys(RESOURCE_KINDS) as ResourceKind[];

export const OUTCOMES: Record<InterviewOutcome, string> = {
  offer: 'Got an offer',
  rejected: 'Not selected',
  pending: 'Still waiting',
  withdrew: 'Withdrew',
  unknown: 'Not shared',
};

export const CONTRIBUTION_STATUS: Record<ContributionStatus, string> = {
  pending: 'In review',
  approved: 'Approved',
  rejected: 'Not accepted',
};

export type ContributionKind = 'resource' | 'question' | 'experience';
export const CONTRIBUTION_KINDS: Record<ContributionKind, string> = {
  resource: 'Resource',
  question: 'Question',
  experience: 'Interview experience',
};

/**
 * The URL as a normalised absolute http(s) string, or null for anything else
 * (javascript:, data:, relative paths, credentials in the URL, bad hosts).
 */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  // Control characters and whitespace inside a URL are a classic way to smuggle a scheme past checks.
  if (!text || text.length > 2000 || /[\u0000- \u007f]/.test(text)) return null;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  // A dotted host name or an IPv6 literal; rules out "http://localhost" and bare words.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname) && !url.hostname.startsWith('[')) return null;
  return url.toString();
}

/** A key for spotting the same page twice: no scheme, no www., no trailing slash, no fragment. */
export function urlKey(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, '');
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${path}${u.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/** The host shown next to a link, e.g. "developer.mozilla.org". */
export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Public credit for a contribution: "First L.", or a neutral line when anonymous or the account is gone. */
export function sharedBy(name: string | null | undefined, anonymous: boolean): string {
  if (anonymous || !name?.trim()) return 'a community member';
  return firstNameInitial(name);
}

/** A resource as the learner sees it, wherever it came from. */
export interface PublicResource {
  /** database id for community items; curated items from content have none */
  id: string | null;
  kind: ResourceKind;
  title: string;
  url: string;
  description: string | null;
  /** official = the study note's docs or the question's reference link; curated = our editors; community = learners */
  origin: 'official' | 'curated' | 'community';
  /** community items only */
  sharedBy: string | null;
  skillId: string | null;
}

export interface PublicExperience {
  id: string;
  company: string | null;
  role: string;
  level: string;
  rounds: string[];
  questions: string[];
  outcome: InterviewOutcome;
  tips: string | null;
  sharedBy: string;
  createdAt: string;
}

/** rel for an external link: community links are user content, so they pass no ranking and no referrer. */
export const linkRel = (origin: PublicResource['origin']) => (origin === 'community' ? 'nofollow ugc noopener noreferrer' : 'noopener noreferrer');
