import { z } from 'zod';
import type { ResourceKind } from '@/db/schema';
import { RESOURCE_KIND_IDS, safeHttpUrl } from './resources';

const id = z.string().min(1).max(80);
const response = z.array(z.string().max(500)).max(12);

export const startAttemptSchema = z.object({
  examId: id,
  kind: z.enum(['full', 'quick', 'practice', 'mistakes', 'review', 'saved', 'diagnostic', 'adaptive', 'challenge', 'assignment']),
  difficulty: z.string().max(32).optional(),
  pool: z.enum(['bank', 'imported', 'all']).optional(),
  domains: z.array(z.number().int().positive()).max(30).optional(),
  skills: z.array(z.string().max(80)).max(80).optional(),
  count: z.number().int().min(1).max(2000).optional(),
  timed: z.boolean().optional(),
  instant: z.boolean().optional(),
  /** target role level 1–5: questions up to that level */
  role: z.number().int().min(1).max(5).optional(),
  /** drills: only questions reported as asked in real interviews */
  askedOnly: z.boolean().optional(),
  candidateName: z.string().max(80).optional(),
  challengeId: z.string().max(20).optional(),
  assignmentId: z.string().max(40).optional(),
  planTaskId: z.string().max(40).optional(),
});

export const progressPatchSchema = z.object({
  responses: z.record(z.string().max(80), response).optional(),
  flags: z.record(z.string().max(80), z.boolean()).optional(),
  timeSpent: z.record(z.string().max(80), z.number().min(0)).optional(),
  current: z.number().int().min(0).optional(),
  integrity: z.object({ blurs: z.number().int().min(0).max(10_000), fullscreenExits: z.number().int().min(0).max(10_000) }).optional(),
});

export const checkAnswerSchema = z.object({ questionId: id, response });

export const bookmarkSchema = z.object({ questionId: id, note: z.string().max(4000).nullish() });

export const reportSchema = z.object({
  questionId: id,
  reason: z.enum(['wrong-key', 'unclear', 'outdated', 'typo', 'other']),
  message: z.string().max(2000).optional(),
});

export const onboardingSchema = z.object({
  focus: z.enum(['exam', 'interview', 'both']),
  examId: id.optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  dailyGoal: z.number().int().min(5).max(100).optional(),
  timezone: z.string().max(64).optional(),
});

export const enrollSchema = z.object({
  examId: id,
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

export const settingsSchema = z.object({
  dailyGoal: z.number().int().min(5).max(100).optional(),
  timezone: z.string().max(64).optional(),
  leaderboardOptIn: z.boolean().optional(),
});

// ---------------------------------------------------------------- admin

const optionSchema = z.object({
  id: z.string().regex(/^[A-H]$/),
  text: z.string().max(4000),
  correct: z.boolean().optional(),
  why: z.string().max(4000).optional(),
});

export const questionDraftSchema = z.object({
  id: z.string().max(80).default(''),
  domain: z.number().int().default(0),
  skill: z.string().max(80),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  type: z.enum(['single', 'multi', 'truefalse', 'order', 'match', 'fill']),
  select: z.number().int().min(1).max(8).default(1),
  stem: z.string().max(10_000),
  options: z.array(optionSchema).max(8),
  answerOrder: z.array(z.string().max(4)).max(8).optional(),
  prompts: z.array(z.object({ id: z.string().max(10), text: z.string().max(2000), answer: z.string().max(4) })).max(10).optional(),
  accepted: z.array(z.string().max(200)).max(20).optional(),
  explanation: z.string().max(10_000),
  reference: z.string().max(500).nullish(),
  caseId: z.string().max(120).nullish(),
  status: z.enum(['draft', 'review', 'published', 'retired']),
  pool: z.enum(['bank', 'imported']),
});

export const saveQuestionSchema = z.object({ examId: id, draft: questionDraftSchema, note: z.string().max(500).optional() });

// Matches MAX_BULK in server/admin/questions.ts: "select all matching" can cover a whole exam.
export const bulkStatusSchema = z.object({ ids: z.array(id).min(1).max(5000), status: z.enum(['draft', 'review', 'published', 'retired']) });

export const resolveReportsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(200),
  status: z.enum(['resolved', 'dismissed']),
  resolution: z.string().max(1000).optional(),
});

export const importSchema = z.object({
  examId: id,
  format: z.enum(['csv', 'json']),
  text: z.string().max(5_000_000),
  setName: z.string().regex(/^[a-z0-9-]{1,40}$/i).optional(),
  pool: z.enum(['bank', 'imported']).default('imported'),
  status: z.enum(['draft', 'review', 'published']).default('draft'),
  overwrite: z.boolean().default(false),
});

export const setRoleSchema = z.object({ role: z.enum(['learner', 'author', 'admin']) });
/** One change per request: a new role, or AI interviews on/off. */
export const updateUserSchema = z.union([setRoleSchema, z.object({ interviewAccess: z.boolean() })]);
export const examVisibilitySchema = z.object({ published: z.boolean() });

// ---------------------------------------------------------------- AI

export const interviewSetupSchema = z.object({
  role: z.string().max(40),
  level: z.string().max(20),
  focus: z.enum(['technical', 'behavioral', 'mixed']),
  questionTarget: z.number().int().min(2).max(10).default(5),
});

export const interviewAnswerSchema = z.object({ answer: z.string().min(1).max(4000) });

export const tutorSchema = z.object({
  questionId: id,
  attemptId: z.string().max(40).optional(),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(4000) })).min(1).max(30),
});

export const generateSchema = z.object({
  examId: id,
  skillId: z.string().max(80),
  count: z.number().int().min(1).max(10),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  types: z.array(z.enum(['single', 'multi', 'truefalse'])).min(1),
  source: z.string().max(20_000).optional(),
  instructions: z.string().max(1000).optional(),
});

export const createChallengeSchema = z.object({ attemptId: z.string().uuid() });

export const teamCreateSchema = z.object({ name: z.string().min(2).max(80) });
export const teamJoinSchema = z.object({ code: z.string().min(4).max(20) });
export const assignmentSchema = z.object({
  examId: id,
  title: z.string().max(120),
  kind: z.enum(['full', 'quick', 'practice']),
  difficulty: z.string().max(32),
  dueAt: z.string().max(40).nullish(),
});
export const memberRoleSchema = z.object({ role: z.enum(['instructor', 'member']) });

// ---------------------------------------------------------------- goal planner

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const planSetupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  subjects: z.array(z.object({
    examId: id,
    familiarity: z.enum(['new', 'basic', 'intermediate', 'strong']),
    targetLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
  })).min(1).max(8),
  /** minutes per weekday, Sunday first */
  availability: z.array(z.number().int().min(0).max(600)).length(7).refine((a) => a.some((m) => m >= 15), 'Pick at least one day with 15 minutes or more.'),
  startDate: day,
  targetDate: day,
}).refine((p) => p.targetDate > p.startDate, { message: 'The target date must be after the start date.', path: ['targetDate'] });

export const planRecoverySchema = z.object({ option: z.enum(['push', 'catch_up', 'trim']) });

export const planStateSchema = z.object({
  action: z.enum(['pause', 'resume', 'drop']),
  /** pause only: a vacation that ends by itself on this day */
  until: day.nullish(),
});


// ---------------------------------------------------------------- feedback & support

const feedbackContext = z.object({
  attemptId: z.string().max(80).optional(),
  examId: z.string().max(80).optional(),
  path: z.string().max(300).optional(),
}).optional();

export const feedbackSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('review'),
    rating: z.number().int().min(1).max(5),
    liked: z.string().trim().max(2000).optional(),
    improve: z.string().trim().max(2000).optional(),
    anonymous: z.boolean().optional(),
    context: feedbackContext,
  }),
  z.object({
    kind: z.literal('ticket'),
    category: z.enum(['bug', 'question', 'idea', 'billing', 'other']),
    subject: z.string().trim().min(3, 'Add a short subject.').max(140),
    message: z.string().trim().min(10, 'Tell us a little more (10+ characters).').max(5000),
    anonymous: z.boolean().optional(),
    context: feedbackContext,
  }),
]);
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const ticketUpdateSchema = z.object({
  status: z.enum(['open', 'in-progress', 'resolved', 'closed']).optional(),
  reply: z.string().trim().max(5000).optional(),
}).refine((v) => v.status !== undefined || v.reply !== undefined, 'Nothing to update.');

// ---------------------------------------------------------------- habits

export const dailyAnswerSchema = z.object({
  examId: id,
  selected: z.array(z.string().max(8)).min(1).max(8),
});

export const announcementSchema = z.object({ id: z.string().min(1).max(64) });

// ---------------------------------------------------------------- community contributions

const httpUrl = z.string().trim().max(2000)
  .refine((u) => safeHttpUrl(u) !== null, 'Use a full web address starting with https://')
  .transform((u) => safeHttpUrl(u)!);
const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
/** A list typed one entry per line; blank lines are dropped before the length check. */
const lines = (min: number, max: number, each: number, what: string) => z.array(z.string().trim().max(each))
  .transform((a) => a.filter(Boolean))
  .pipe(z.array(z.string()).min(min, `Add at least ${min} ${what}.`).max(max, `At most ${max} ${what}.`));

export const resourceFields = z.object({
  resourceKind: z.enum(RESOURCE_KIND_IDS as [ResourceKind, ...ResourceKind[]]),
  title: z.string().trim().min(3, 'Give it a title (3+ characters).').max(140),
  url: httpUrl,
  description: optionalText(500),
  skillId: z.string().max(80).nullish(),
});

export const questionFields = z.object({
  skillId: z.string().min(1, 'Choose a skill.').max(80),
  type: z.enum(['single', 'multi', 'truefalse']),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  stem: z.string().trim().min(20, 'Write the question in at least 20 characters.').max(4000),
  options: z.array(z.object({
    text: z.string().trim().min(1, 'Every option needs text.').max(1000),
    correct: z.boolean(),
    why: z.string().trim().max(1000).default(''),
  })).min(2).max(6),
  explanation: z.string().trim().min(20, 'Explain the answer in at least 20 characters.').max(4000),
  reference: optionalText(500),
});

export const experienceFields = z.object({
  company: optionalText(80),
  role: z.string().trim().min(2, 'Which role was it?').max(80),
  level: z.string().trim().min(2, 'Which level was it?').max(40),
  rounds: lines(1, 10, 500, 'rounds'),
  questions: lines(1, 25, 500, 'questions'),
  outcome: z.enum(['offer', 'rejected', 'pending', 'withdrew', 'unknown']),
  tips: optionalText(3000),
});

const contributionBase = { examId: id, anonymous: z.boolean().optional() };

export const contributionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('resource'), ...contributionBase, questionId: z.string().max(80).nullish(), ...resourceFields.shape }),
  z.object({ kind: z.literal('question'), ...contributionBase, ...questionFields.shape }),
  z.object({ kind: z.literal('experience'), ...contributionBase, ...experienceFields.shape }),
]);
export type ContributionInput = z.infer<typeof contributionSchema>;

export const reviewContributionSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(1000).optional(),
  /** approve with edits: the reviewer's corrected fields for this kind, validated again on the server */
  edits: z.record(z.string(), z.unknown()).optional(),
}).refine((v) => v.action !== 'reject' || (v.note?.length ?? 0) >= 3, { message: 'Add a short note so the contributor knows why.', path: ['note'] });
export type ReviewContributionInput = z.infer<typeof reviewContributionSchema>;
