// The first-week quest: five small steps that turn a first visit into a habit.
// Pure, so the dashboard checklist and the "Week one" badge agree on what "done" means.

export interface QuestFacts {
  diagnostic: boolean;
  answered: number;
  dailyAnswers: number;
  mocks: number;
  bestStreak: number;
}

export interface QuestStep { id: string; label: string; hint: string; done: boolean }

/** Days after sign-up that the quest stays on the dashboard (unless finished sooner). */
export const QUEST_DAYS = 21;

export function questSteps(f: QuestFacts): QuestStep[] {
  return [
    { id: 'diagnostic', label: 'Take the free diagnostic', hint: 'Find your weak spots in about 15 minutes.', done: f.diagnostic },
    { id: 'ten', label: 'Answer 10 questions', hint: `${Math.min(f.answered, 10)} of 10 so far.`, done: f.answered >= 10 },
    { id: 'daily', label: 'Answer a question of the day', hint: 'One question, every day, the same for everyone.', done: f.dailyAnswers > 0 },
    { id: 'mock', label: 'Finish a mock exam', hint: 'A quick mock takes about 20 minutes.', done: f.mocks > 0 },
    { id: 'streak', label: 'Practise 3 days in a row', hint: f.bestStreak >= 3 ? 'Done!' : `Best so far: ${f.bestStreak} day${f.bestStreak === 1 ? '' : 's'}.`, done: f.bestStreak >= 3 },
  ];
}

export const questComplete = (f: QuestFacts) => questSteps(f).every((s) => s.done);
