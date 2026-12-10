// Database schema (Drizzle, Postgres/Neon). Column names are snake_case in
// the database; `casing: 'snake_case'` maps them from these camelCase keys.

import { sql } from 'drizzle-orm';
import {
  boolean, date, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { AskedInInterviews, ExamConfig, MatchPrompt, QuestionOption, RoleLevel } from '@/lib/engine/types';
import type { Familiarity, GoalTaskKind } from '@/lib/goal-plan';

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

// ---------------------------------------------------------------- auth (Better Auth)

export type Role = 'learner' | 'author' | 'admin';

export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: text().$type<Role>().notNull().default('learner'),
  isAnonymous: boolean().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable('session', {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  ipAddress: text(),
  userAgent: text(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.userId)]);

export const account = pgTable('account', {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp({ withTimezone: true }),
  refreshTokenExpiresAt: timestamp({ withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.userId)]);

export const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.identifier)]);

// ---------------------------------------------------------------- learner profile

export const profile = pgTable('profile', {
  userId: text().primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  /** what the learner said they're preparing for during onboarding */
  focus: text().$type<'exam' | 'interview' | 'both'>(),
  primaryExamId: text(),
  onboardedAt: timestamp({ withTimezone: true }),
  xp: integer().notNull().default(0),
  dailyGoal: integer().notNull().default(10),
  timezone: text().notNull().default('UTC'),
  /** show on public leaderboards */
  leaderboardOptIn: boolean().notNull().default(true),
  plan: text().$type<'free' | 'pro'>().notNull().default('free'),
  /** "Not now" on the feedback prompt hides it until a week after this */
  feedbackSnoozedAt: timestamp({ withTimezone: true }),
  /** streak freezes held (earned one per 7-day streak, at most MAX_FREEZES) */
  streakFreezes: integer().notNull().default(0),
  /** one-time announcements ("What's new" popups) this learner has seen */
  seenAnnouncements: jsonb().$type<string[]>().notNull().default([]),
  /** AI mock interviews are granted per learner from the admin Users page; admins always have them */
  interviewAccess: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------- content

export type ExamCategory = 'certification' | 'quiz' | 'interview';

export interface ExamMeta {
  tagline?: string;
  description?: string;
  tags?: string[];
  level?: string;
  /** accent for the exam's card, as a CSS color */
  accent?: string;
}

export const exam = pgTable('exam', {
  id: text().primaryKey(),
  code: text().notNull(),
  title: text().notNull(),
  vendor: text(),
  category: text().$type<ExamCategory>().notNull().default('certification'),
  config: jsonb().$type<ExamConfig>().notNull(),
  meta: jsonb().$type<ExamMeta>().notNull().default({}),
  /** false = hidden by an admin: off the catalog and closed to learners, with all their data kept */
  isPublished: boolean().notNull().default(true),
  /** free exams need no Pro plan for full mocks */
  isFree: boolean().notNull().default(true),
  sortOrder: integer().notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type QuestionStatus = 'draft' | 'review' | 'published' | 'retired';
/** bank = reviewed items used in scored mocks; imported = third-party practice pool */
export type QuestionPool = 'bank' | 'imported';

export const question = pgTable('question', {
  id: text().primaryKey(),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  pool: text().$type<QuestionPool>().notNull().default('bank'),
  status: text().$type<QuestionStatus>().notNull().default('published'),
  domain: integer().notNull(),
  skill: text().notNull(),
  difficulty: integer().$type<1 | 2 | 3 | 4>().notNull(),
  type: text().$type<'single' | 'multi' | 'truefalse' | 'order' | 'match' | 'fill'>().notNull(),
  select: integer().notNull().default(1),
  stem: text().notNull(),
  options: jsonb().$type<QuestionOption[]>().notNull().default([]),
  answerOrder: jsonb().$type<string[]>(),
  prompts: jsonb().$type<MatchPrompt[]>(),
  accepted: jsonb().$type<string[]>(),
  explanation: text().notNull(),
  reference: text(),
  caseId: text(),
  /** where the item came from: seed file, admin editor, AI draft, CSV import */
  source: text().notNull().default('seed'),
  /** free-text origin note, e.g. 'Official Exam Guide sample 1' */
  provenance: text(),
  /** 1 fresher, 2 junior, 3 mid, 4 senior, 5 staff/lead; null when not yet tagged */
  roleLevel: integer().$type<RoleLevel>(),
  /** evidence that this question is asked in real interviews; null for concept checks */
  asked: jsonb().$type<AskedInInterviews>(),
  version: integer().notNull().default(1),
  createdBy: text().references(() => user.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index().on(t.examId, t.status, t.pool),
  index().on(t.examId, t.skill),
]);

export const questionRevision = pgTable('question_revision', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  version: integer().notNull(),
  data: jsonb().notNull(),
  editedBy: text().references(() => user.id, { onDelete: 'set null' }),
  note: text(),
  createdAt: createdAt(),
}, (t) => [index().on(t.questionId)]);

export const caseStudy = pgTable('case_study', {
  id: text().primaryKey(),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  scenario: text().notNull(),
  createdAt: createdAt(),
});

export type ResourceKind = 'docs' | 'article' | 'video' | 'course' | 'cheatsheet' | 'tool' | 'book';

export interface CuratedResource {
  kind: ResourceKind;
  title: string;
  url: string;
  /** one line on why it is worth the learner's time */
  description?: string;
}

export interface StudyNote {
  summary: string;
  points: string[];
  traps?: string[];
  docs?: { title: string; url: string }[];
  /** curated further reading beyond the official docs (articles, guides, videos, cheat sheets) */
  resources?: CuratedResource[];
  /** 'ai' when generated on demand for the goal planner and not yet reviewed */
  source?: 'ai';
}

export const studyNote = pgTable('study_note', {
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  skillId: text().notNull(),
  content: jsonb().$type<StudyNote>().notNull(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.examId, t.skillId] })]);

// ---------------------------------------------------------------- attempts

export type AttemptKind = 'full' | 'quick' | 'practice' | 'mistakes' | 'review' | 'saved' | 'adaptive' | 'diagnostic' | 'challenge' | 'assignment';
export type AttemptStatus = 'active' | 'submitted' | 'expired' | 'abandoned';

export interface AttemptSettings {
  domains?: number[] | null;
  skills?: string[] | null;
  count?: number;
  timed?: boolean;
  /** show the answer after each item */
  instant?: boolean;
  candidateName?: string;
  /** target role level (1–5) the questions were drawn up to */
  role?: number | null;
  /** only questions reported as asked in real interviews */
  askedOnly?: boolean;
  /** adaptive tests: running ability estimate and planned length */
  adaptive?: { theta: number; target: number };
  /** started from a goal-planner task; finishing the attempt ticks it off */
  planTaskId?: string;
}

export interface AttemptSummary {
  scaled: number;
  passed: boolean;
  rawWeighted: number;
  correctCount: number;
  itemCount: number;
  answeredCount: number;
  byDomain: { id: number; name: string; total: number; correct: number; percent: number | null }[];
  bySkill: { id: string; name: string; total: number; correct: number; percent: number | null }[];
  durationMs: number;
  /** the timer ran out and the attempt submitted itself */
  timedOut?: boolean;
  /** adaptive tests: final ability estimate on a -2.5..2.5 scale */
  ability?: number;
}

export interface IntegrityLog {
  blurs: number;
  fullscreenExits: number;
  events: { t: number; kind: 'blur' | 'focus' | 'fullscreen-exit' | 'paste' }[];
}

export const attempt = pgTable('attempt', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  kind: text().$type<AttemptKind>().notNull(),
  difficulty: text().notNull().default('standard'),
  pool: text().$type<'bank' | 'imported' | 'all'>().notNull().default('bank'),
  settings: jsonb().$type<AttemptSettings>().notNull().default({}),
  seed: integer().notNull(),
  itemIds: jsonb().$type<string[]>().notNull(),
  optionOrder: jsonb().$type<Record<string, string[]>>().notNull(),
  responses: jsonb().$type<Record<string, string[]>>().notNull().default({}),
  flags: jsonb().$type<Record<string, boolean>>().notNull().default({}),
  /** instant-feedback drills: items whose answer has been revealed */
  checked: jsonb().$type<Record<string, boolean>>().notNull().default({}),
  timeSpent: jsonb().$type<Record<string, number>>().notNull().default({}),
  current: integer().notNull().default(0),
  status: text().$type<AttemptStatus>().notNull().default('active'),
  minutes: integer(),
  startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  deadline: timestamp({ withTimezone: true }),
  finishedAt: timestamp({ withTimezone: true }),
  scaled: integer(),
  passed: boolean(),
  summary: jsonb().$type<AttemptSummary>(),
  integrity: jsonb().$type<IntegrityLog>(),
  challengeId: text(),
  assignmentId: text(),
  updatedAt: updatedAt(),
}, (t) => [
  index().on(t.userId, t.status),
  index().on(t.userId, t.examId, t.finishedAt),
  index().on(t.challengeId),
  index().on(t.assignmentId),
  // leaderboards: best finished full mock per learner per exam
  index().on(t.examId, t.kind, t.status, t.finishedAt),
]);

/** One row per item per finished attempt: feeds analytics, retry-mistakes and item analysis. */
export const attemptItem = pgTable('attempt_item', {
  attemptId: text().notNull().references(() => attempt.id, { onDelete: 'cascade' }),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull(),
  position: integer().notNull(),
  domain: integer().notNull(),
  skill: text().notNull(),
  difficulty: integer().notNull(),
  correct: boolean().notNull(),
  answered: boolean().notNull(),
  selected: jsonb().$type<string[]>().notNull().default([]),
  timeMs: integer().notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.attemptId, t.questionId] }),
  index().on(t.userId, t.examId, t.skill),
  index().on(t.questionId),
]);

// ---------------------------------------------------------------- study tools

/** Spaced-repetition schedule (SM-2 style) for items a learner got wrong or saved for review. */
export const reviewCard = pgTable('review_card', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  examId: text().notNull(),
  due: timestamp({ withTimezone: true }).notNull().defaultNow(),
  intervalDays: real().notNull().default(0),
  ease: real().notNull().default(2.5),
  reps: integer().notNull().default(0),
  lapses: integer().notNull().default(0),
  lastReviewedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.questionId] }), index().on(t.userId, t.examId, t.due)]);

export const bookmark = pgTable('bookmark', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  examId: text().notNull(),
  note: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.questionId] }), index().on(t.userId, t.examId)]);

export const enrollment = pgTable('enrollment', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  targetDate: date(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.examId] })]);

export interface StudyPlanDay { date: string; tasks: { kind: 'drill' | 'review' | 'mock' | 'study'; label: string; skill?: string; count?: number; done?: boolean }[] }

export const studyPlan = pgTable('study_plan', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  days: jsonb().$type<StudyPlanDay[]>().notNull(),
  generatedBy: text().$type<'rules' | 'ai'>().notNull().default('rules'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.examId] })]);

/** Goal planner (Pro): one plan spans several subjects and is laid out day by day in goal_task. */
export interface GoalSubject { examId: string; familiarity: Familiarity; targetLevel: RoleLevel | null }
export type GoalPlanStatus = 'active' | 'paused' | 'completed' | 'dropped';
export interface GoalPlanNotice { kind: 'rebalanced' | 'resumed' | 'recovered'; day: string; message: string }
export interface GoalCoachReview { headline: string; wentWell: string[]; focus: string[]; tip: string }
/** AI coach's review of the sprint that a mini mock just closed; written when the learner next opens the plan. */
export interface GoalCoach { sprint: number; day: string; attemptId: string; status: 'pending' | 'ready' | 'failed'; review?: GoalCoachReview }

export const goalPlan = pgTable('goal_plan', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  subjects: jsonb().$type<GoalSubject[]>().notNull(),
  /** study minutes per weekday, Sunday first */
  availability: jsonb().$type<number[]>().notNull(),
  startDate: date().notNull(),
  targetDate: date().notNull(),
  status: text().$type<GoalPlanStatus>().notNull().default('active'),
  pausedAt: timestamp({ withTimezone: true }),
  /** vacation: the plan resumes by itself on this day */
  pausedUntil: date(),
  /** paused by us after days without activity, not by the learner */
  autoPaused: boolean().notNull().default(false),
  /** the last change we made on the learner's behalf, shown once on the plan */
  notice: jsonb().$type<GoalPlanNotice>(),
  coach: jsonb().$type<GoalCoach>(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.userId, t.status)]);

export type GoalTaskStatus = 'pending' | 'done' | 'skipped';

export const goalTask = pgTable('goal_task', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  planId: text().notNull().references(() => goalPlan.id, { onDelete: 'cascade' }),
  day: date().notNull(),
  position: integer().notNull(),
  kind: text().$type<GoalTaskKind>().notNull(),
  examId: text().notNull(),
  skillId: text(),
  count: integer(),
  role: integer(),
  minutes: integer().notNull(),
  label: text().notNull(),
  detail: text().notNull(),
  priority: real().notNull().default(0),
  status: text().$type<GoalTaskStatus>().notNull().default('pending'),
  doneAt: timestamp({ withTimezone: true }),
  attemptId: text(),
  /** carried over from a missed day by a recovery */
  carried: boolean().notNull().default(false),
}, (t) => [index().on(t.planId, t.day)]);

// ---------------------------------------------------------------- quality

export const questionReport = pgTable('question_report', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  examId: text().notNull(),
  userId: text().references(() => user.id, { onDelete: 'set null' }),
  reason: text().$type<'wrong-key' | 'unclear' | 'outdated' | 'typo' | 'other'>().notNull(),
  message: text(),
  status: text().$type<'open' | 'resolved' | 'dismissed'>().notNull().default('open'),
  resolution: text(),
  resolvedBy: text().references(() => user.id, { onDelete: 'set null' }),
  resolvedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index().on(t.status), index().on(t.questionId)]);

// ---------------------------------------------------------------- achievements

export const certificate = pgTable('certificate', {
  /** public verification code */
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  attemptId: text().notNull().references(() => attempt.id, { onDelete: 'cascade' }),
  examId: text().notNull(),
  candidateName: text().notNull(),
  scaled: integer().notNull(),
  difficulty: text().notNull(),
  issuedAt: createdAt(),
}, (t) => [uniqueIndex().on(t.attemptId)]);

/** Daily activity roll-up: streaks, heatmap, XP history. `day` is in the learner's timezone. */
export const activityDay = pgTable('activity_day', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  day: date().notNull(),
  xp: integer().notNull().default(0),
  items: integer().notNull().default(0),
  correct: integer().notNull().default(0),
  minutes: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

export const userBadge = pgTable('user_badge', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  badge: text().notNull(),
  earnedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.badge] })]);

// ---------------------------------------------------------------- interviews

export interface InterviewTurn {
  role: 'interviewer' | 'candidate';
  content: string;
  at: string;
  /** interviewer turns: a new main question, a follow-up on the last answer, or the closing message */
  kind?: 'question' | 'follow_up' | 'wrap_up';
}
export interface InterviewSource { title: string; url: string }

export interface InterviewReport {
  overall: number;
  summary: string;
  rubric: { criterion: string; score: number; evidence: string; improve: string }[];
  strengths: string[];
  improvements: string[];
  /** the bank questions that were actually asked, with where to check a good answer */
  references?: { question: string; sources: InterviewSource[] }[];
}

/**
 * Real interview questions for the AI interviewer, seeded from content/interview-prompts/*.json.
 * Each carries what a strong answer covers and sources to check it against, so the interviewer
 * can probe gaps and the report can point the candidate to the right reading.
 */
export const interviewPrompt = pgTable('interview_prompt', {
  id: text().primaryKey(),
  subject: text().notNull(),
  /** interview roles (INTERVIEW_ROLES ids) this question is asked for */
  roles: jsonb().$type<string[]>().notNull(),
  q: text().notNull(),
  topic: text().notNull(),
  roleLevel: integer().notNull(),
  frequency: text().$type<'very-common' | 'common' | 'occasional'>().notNull(),
  format: text().notNull(),
  keyPoints: jsonb().$type<string[]>().notNull().default([]),
  followUps: jsonb().$type<string[]>().notNull().default([]),
  sources: jsonb().$type<InterviewSource[]>().notNull().default([]),
  /** where candidates reported being asked it */
  evidence: jsonb().$type<{ url: string; note?: string }[]>().notNull().default([]),
  active: boolean().notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const interview = pgTable('interview', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text().notNull(),
  level: text().notNull(),
  focus: text().notNull(),
  questionTarget: integer().notNull().default(5),
  status: text().$type<'active' | 'completed' | 'abandoned'>().notNull().default('active'),
  turns: jsonb().$type<InterviewTurn[]>().notNull().default([]),
  report: jsonb().$type<InterviewReport>(),
  /** bank questions shortlisted for this interview (interview_prompt ids), fixed at start */
  promptIds: jsonb().$type<string[]>().notNull().default([]),
  createdAt: createdAt(),
  finishedAt: timestamp({ withTimezone: true }),
}, (t) => [index().on(t.userId, t.createdAt)]);

// ---------------------------------------------------------------- social

/** A fixed form anyone with the link can take; results form a mini leaderboard. */
export const challenge = pgTable('challenge', {
  id: text().primaryKey(),
  creatorId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  difficulty: text().notNull().default('standard'),
  minutes: integer(),
  itemIds: jsonb().$type<string[]>().notNull(),
  optionOrder: jsonb().$type<Record<string, string[]>>().notNull(),
  createdAt: createdAt(),
  expiresAt: timestamp({ withTimezone: true }),
});

export const organization = pgTable('organization', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  name: text().notNull(),
  inviteCode: text().notNull().unique(),
  createdBy: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

export const orgMember = pgTable('org_member', {
  orgId: text().notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text().$type<'owner' | 'instructor' | 'member'>().notNull().default('member'),
  joinedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.orgId, t.userId] }), index().on(t.userId)]);

export const assignment = pgTable('assignment', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  orgId: text().notNull().references(() => organization.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  kind: text().$type<'full' | 'quick' | 'practice'>().notNull().default('quick'),
  difficulty: text().notNull().default('standard'),
  dueAt: timestamp({ withTimezone: true }),
  createdBy: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [index().on(t.orgId)]);

// ---------------------------------------------------------------- billing & limits

export const subscription = pgTable('subscription', {
  userId: text().primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  stripeCustomerId: text(),
  stripeSubscriptionId: text(),
  status: text().notNull(),
  currentPeriodEnd: timestamp({ withTimezone: true }),
  updatedAt: updatedAt(),
});

export const aiUsage = pgTable('ai_usage', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  day: date().notNull(),
  requests: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

// ---------------------------------------------------------------- feedback & support

export type FeedbackKind = 'review' | 'ticket';
export type TicketCategory = 'bug' | 'question' | 'idea' | 'billing' | 'other';
export type FeedbackStatus = 'open' | 'in-progress' | 'resolved' | 'closed';
export interface FeedbackContext { attemptId?: string; examId?: string; path?: string }

/**
 * Product reviews (rating + what works + what to improve) and support tickets.
 * Rows outlive the account (user_id is set null), so guest feedback survives the guest purge.
 * `anonymous` hides the sender from admins; the user link stays so we never re-ask and
 * replies still reach the sender.
 */
export const feedback = pgTable('feedback', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  userId: text().references(() => user.id, { onDelete: 'set null' }),
  kind: text().$type<FeedbackKind>().notNull(),
  anonymous: boolean().notNull().default(false),
  fromGuest: boolean().notNull().default(false),
  /** reviews: 1–5 */
  rating: integer(),
  liked: text(),
  improve: text(),
  /** tickets */
  category: text().$type<TicketCategory>(),
  subject: text(),
  message: text(),
  context: jsonb().$type<FeedbackContext>().notNull().default({}),
  status: text().$type<FeedbackStatus>().notNull().default('open'),
  reply: text(),
  repliedBy: text().references(() => user.id, { onDelete: 'set null' }),
  repliedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index().on(t.kind, t.status, t.createdAt), index().on(t.userId)]);

// ---------------------------------------------------------------- habits

/** Days a streak freeze covered: they keep a streak alive without counting as practice. */
export const streakFreeze = pgTable('streak_freeze', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  day: date().notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

/** Question of the day: one answer per learner per exam per (UTC) day. */
export const dailyAnswer = pgTable('daily_answer', {
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  day: date().notNull(),
  questionId: text().notNull().references(() => question.id, { onDelete: 'cascade' }),
  selected: jsonb().$type<string[]>().notNull().default([]),
  correct: boolean().notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.examId, t.day] }), index().on(t.examId, t.day)]);

// ---------------------------------------------------------------- community contributions

/**
 * Learner contributions wait for review by an admin or author. Rows outlive the account
 * (contributor_id is set null), and approved items then show as "a community member".
 * `anonymous` hides the contributor's name on public pages only; reviewers still see who sent it.
 */
export type ContributionStatus = 'pending' | 'approved' | 'rejected';
export type ResourceOrigin = 'curated' | 'community';

const reviewColumns = () => ({
  contributorId: text().references(() => user.id, { onDelete: 'set null' }),
  anonymous: boolean().notNull().default(false),
  status: text().$type<ContributionStatus>().notNull().default('pending'),
  reviewNote: text(),
  reviewedBy: text().references(() => user.id, { onDelete: 'set null' }),
  reviewedAt: timestamp({ withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Learning resources for an exam, optionally narrowed to a skill or a single question. Only http(s) URLs. */
export const resource = pgTable('resource', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  skillId: text(),
  questionId: text().references(() => question.id, { onDelete: 'cascade' }),
  kind: text().$type<ResourceKind>().notNull(),
  title: text().notNull(),
  url: text().notNull(),
  description: text(),
  origin: text().$type<ResourceOrigin>().notNull().default('community'),
  ...reviewColumns(),
}, (t) => [
  index().on(t.examId, t.status),
  index().on(t.questionId),
  index().on(t.contributorId),
  index().on(t.status, t.createdAt),
]);

/** What a learner typed into the question form, in the bank's question format (ids assigned, validated). */
export interface ContributedQuestion {
  type: 'single' | 'multi' | 'truefalse';
  difficulty: 1 | 2 | 3 | 4;
  select: number;
  stem: string;
  options: QuestionOption[];
  explanation: string;
  reference?: string | null;
}

/** A proposed question. Approval copies it into the bank as a draft (source 'community') for an author to polish. */
export const questionSubmission = pgTable('question_submission', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  skillId: text().notNull(),
  draft: jsonb().$type<ContributedQuestion>().notNull(),
  /** the draft question created on approval */
  questionId: text().references(() => question.id, { onDelete: 'set null' }),
  ...reviewColumns(),
}, (t) => [index().on(t.status, t.createdAt), index().on(t.contributorId)]);

export type InterviewOutcome = 'offer' | 'rejected' | 'pending' | 'withdrew' | 'unknown';

/** A learner's account of a real interview, shown on the exam page once approved. */
export const interviewExperience = pgTable('interview_experience', {
  id: text().primaryKey().default(sql`gen_random_uuid()`),
  examId: text().notNull().references(() => exam.id, { onDelete: 'cascade' }),
  company: text(),
  role: text().notNull(),
  level: text().notNull(),
  /** one entry per round, e.g. "Phone screen: 45 min on closures and the event loop" */
  rounds: jsonb().$type<string[]>().notNull().default([]),
  questions: jsonb().$type<string[]>().notNull().default([]),
  outcome: text().$type<InterviewOutcome>().notNull().default('unknown'),
  tips: text(),
  ...reviewColumns(),
}, (t) => [index().on(t.examId, t.status), index().on(t.status, t.createdAt), index().on(t.contributorId)]);

// ---------------------------------------------------------------- leagues

/**
 * Weekly league membership: one row per learner per week they earned XP. `cohort` is the group
 * within the tier; `rank` and `outcome` are filled in once the week has ended.
 */
export const leagueMember = pgTable('league_member', {
  /** Monday (UTC) that starts the week */
  week: date().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  tier: integer().notNull(),
  cohort: integer().notNull(),
  rank: integer(),
  xp: integer(),
  outcome: text().$type<'promoted' | 'demoted' | 'stayed'>(),
  joinedAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.week, t.userId] }), index().on(t.week, t.tier, t.cohort), index().on(t.userId, t.week)]);

// ---------------------------------------------------------------- surveys

/** Answers to in-app surveys (e.g. the pricing survey): one response per learner per survey, editable. */
export const surveyResponse = pgTable('survey_response', {
  surveyId: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  answers: jsonb().$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [primaryKey({ columns: [t.surveyId, t.userId] }), index().on(t.surveyId, t.createdAt)]);
