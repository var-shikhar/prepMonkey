// Weekly leagues (shared by server and client).
//
// Every week (Monday 00:00 UTC to Monday 00:00 UTC) each learner who earns XP joins a group
// of up to COHORT_SIZE learners at their tier. XP earned that week decides the order. When the
// week ends, the top of each group moves up a tier and the bottom moves down; small groups
// use smaller zones so nobody is demoted from a group of three.

export const LEAGUES = [
  { id: 'twig', name: 'Twig', emoji: '🌱' },
  { id: 'branch', name: 'Branch', emoji: '🌿' },
  { id: 'vine', name: 'Vine', emoji: '🍃' },
  { id: 'canopy', name: 'Canopy', emoji: '🌳' },
  { id: 'treetop', name: 'Treetop', emoji: '🍌' },
  { id: 'summit', name: 'Summit', emoji: '👑' },
] as const;
export const TOP_TIER = LEAGUES.length - 1;
export const COHORT_SIZE = 30;

export type Outcome = 'promoted' | 'demoted' | 'stayed';

export const league = (tier: number) => LEAGUES[Math.max(0, Math.min(TOP_TIER, tier))]!;

/** How many move up and down in a group of `size` at `tier`. */
export function zones(size: number, tier: number): { promote: number; demote: number } {
  const promote = tier >= TOP_TIER || size === 0 ? 0 : Math.min(7, Math.max(1, Math.round(size * 0.25)));
  // Demotion only in groups big enough for it to feel fair, and never out of the first tier.
  const demote = tier === 0 || size < 10 ? 0 : Math.min(5, Math.round(size * 0.17));
  return { promote, demote };
}

/** A learner's result for the week, from their final rank (1-based) in a group of `size`. */
export function outcomeFor(rank: number, size: number, tier: number, xp: number): Outcome {
  const z = zones(size, tier);
  if (xp > 0 && rank <= z.promote) return 'promoted';
  if (z.demote > 0 && rank > size - z.demote) return 'demoted';
  return 'stayed';
}

export const nextTier = (tier: number, outcome: Outcome | null) =>
  Math.max(0, Math.min(TOP_TIER, tier + (outcome === 'promoted' ? 1 : outcome === 'demoted' ? -1 : 0)));

/** The Monday (UTC) that starts the week containing `at`, as YYYY-MM-DD. */
export function weekStart(at = new Date()): string {
  const d = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** When this week's league ends (next Monday 00:00 UTC). */
export const weekEnd = (week: string) => new Date(`${addDays(week, 7)}T00:00:00Z`);
