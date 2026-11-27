// Leaderboard tiers (shared by server and client).
//
// Below the pass mark is Bronze; the room between the pass mark and a perfect score is
// split into thirds: Silver, Gold, Platinum. So a tier always means the same thing on a
// given exam, however many people are on the board.

export type ScoreTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export const TIERS: Record<ScoreTier, { label: string; emoji: string; hint: string }> = {
  platinum: { label: 'Platinum', emoji: '💎', hint: 'Top third of the range above the pass mark' },
  gold: { label: 'Gold', emoji: '🥇', hint: 'Middle third above the pass mark' },
  silver: { label: 'Silver', emoji: '🥈', hint: 'Passed' },
  bronze: { label: 'Bronze', emoji: '🥉', hint: 'Below the pass mark, for now' },
};

export function tierForScore(scaled: number, scale: { max: number; passing: number }): ScoreTier {
  if (scaled < scale.passing) return 'bronze';
  const headroom = Math.max(1, scale.max - scale.passing);
  const f = (scaled - scale.passing) / headroom;
  return f >= 2 / 3 ? 'platinum' : f >= 1 / 3 ? 'gold' : 'silver';
}

/** "Ada L." style names keep leaderboards friendly without exposing full names. */
export function firstNameInitial(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

/** XP levels for the global board: XP is earned on every exam, so it compares across them. */
export const XP_LEVELS = [
  { min: 0, label: 'Novice', emoji: '🌱' },
  { min: 100, label: 'Apprentice', emoji: '📘' },
  { min: 500, label: 'Practitioner', emoji: '🛠️' },
  { min: 1500, label: 'Expert', emoji: '🎯' },
  { min: 4000, label: 'Master', emoji: '👑' },
] as const;
export type XpLevel = (typeof XP_LEVELS)[number];

export function levelForXp(xp: number): XpLevel {
  return [...XP_LEVELS].reverse().find((l) => xp >= l.min) ?? XP_LEVELS[0];
}
