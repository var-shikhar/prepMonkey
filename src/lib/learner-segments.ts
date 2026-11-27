// Learner segments and list options for the admin analytics (shared by server and client).

export const SEGMENTS = {
  active: { label: 'Active', hint: 'Active in the last 7 days' },
  new: { label: 'New, not started', hint: 'Joined in the last 7 days, no practice yet' },
  'one-day': { label: 'Day-one only', hint: 'Practised on a single day, then stopped' },
  lapsing: { label: 'Lapsing', hint: 'Came back more than once, last seen 8–30 days ago' },
  churned: { label: 'Churned', hint: 'Came back more than once, gone for 30+ days' },
  never: { label: 'Never started', hint: 'Joined over a week ago and never practised' },
} as const;
export type Segment = keyof typeof SEGMENTS;
export const isSegment = (s: unknown): s is Segment => typeof s === 'string' && s in SEGMENTS;

export const LEARNER_SORTS = { recent: 'Last active', joined: 'Newest', days: 'Most active days' } as const;
export type LearnerSort = keyof typeof LEARNER_SORTS;
export const PAGE_SIZE = 50;
export const isSort = (s: unknown): s is LearnerSort => typeof s === 'string' && s in LEARNER_SORTS;
