import { describe, expect, test } from 'vitest';
import { isComboMilestone, reactionLine, sessionHeadline } from '@/lib/cheers';

describe('monkey reactions', () => {
  test('a line per moment, stable for the same question', () => {
    expect(reactionLine(true, 1, 'q1')).toBe(reactionLine(true, 1, 'q1'));
    expect(reactionLine(false, 0, 'q1')).toMatch(/\S/);
    expect(reactionLine(true, 3, 'q9')).toMatch(/^3 in a row/);
    expect(reactionLine(true, 5, 'q9')).toMatch(/^5 in a row/);
    expect(reactionLine(true, 12, 'q9')).toMatch(/^12 in a row/);
  });

  test('combo milestones', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 14, 15].filter(isComboMilestone)).toEqual([3, 5, 10, 15]);
  });

  test('finishing always earns a smile', () => {
    expect(sessionHeadline({ scored: true, passed: true, percent: 72 }).mood).toBe('celebrate');
    expect(sessionHeadline({ scored: false, passed: null, percent: 95 }).mood).toBe('celebrate');
    expect(sessionHeadline({ scored: false, passed: null, percent: 10 }).mood).toBe('happy');
  });
});
