// What the monkey says. Lines are picked by a stable hash of a key (usually the question id),
// so a given moment always gets the same line: no flicker between renders, no randomness.

const CORRECT = ['Nailed it!', 'Spot on.', 'Banana-tastic! 🍌', 'That’s the one.', 'Sharp thinking.', 'Exactly right.'];
const WRONG = [
  'Not quite. Here’s the trick:',
  'Close! This one’s worth a second look.',
  'Every miss is a lesson. Read this:',
  'Tricky one. Let’s learn it together.',
  'Almost! Here’s what you need to know.',
];

function hash(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = (lines: string[], key: string) => lines[hash(key) % lines.length]!;

/** The reaction to a checked answer, given how many in a row are now right. */
export function reactionLine(correct: boolean, combo: number, key: string): string {
  if (!correct) return pick(WRONG, key);
  if (combo >= 10) return `${combo} in a row! Absolute legend. 🏆`;
  if (combo >= 5) return `${combo} in a row! Unstoppable. 🔥`;
  if (combo >= 3) return `${combo} in a row! You’re on fire. 🔥`;
  return pick(CORRECT, key);
}

/** Combo milestones worth a little extra celebration. */
export const isComboMilestone = (combo: number) => combo === 3 || combo === 5 || combo === 10 || (combo > 10 && combo % 5 === 0);

/** The session-complete headline for a finished attempt. */
export function sessionHeadline(o: { scored: boolean; passed: boolean | null; percent: number }): { title: string; mood: 'celebrate' | 'happy' } {
  if (o.scored && o.passed) return { title: 'You passed! 🎉', mood: 'celebrate' };
  if (o.percent >= 90) return { title: 'Outstanding session!', mood: 'celebrate' };
  if (o.percent >= 70) return { title: 'Great work!', mood: 'happy' };
  if (o.percent >= 40) return { title: 'Good effort. Keep going!', mood: 'happy' };
  // Finishing always earns a smile; the score is for the results page.
  return { title: 'Session done. Every one makes you sharper.', mood: 'happy' };
}
