// Titles, descriptions and schema.org structured data (JSON-LD) for public pages.
// Structured data tells search and AI answer engines what a page is (a course, its
// syllabus, its FAQ) instead of leaving them to guess from the markup.

import type { ExamConfig, Question } from '@/lib/engine/types';
import { SITE_NAME, siteUrl } from './site';

type Ld = Record<string, unknown>;

interface ExamLike {
  id: string;
  code: string;
  title: string;
  vendor: string | null;
  category: string;
  meta: { tagline?: string; description?: string };
}

/**
 * The subject people type into search: "React" for "React Interview Mock", "System Design" for
 * "System Design Mock", "Concurrency & Parallel Processing" for "… (Senior)". Certifications keep
 * their full title.
 */
export function examSubject(ex: Pick<ExamLike, 'title' | 'category'>) {
  if (ex.category === 'certification') return ex.title;
  return ex.title.replace(/\s*\((senior|junior|mid)\)\s*$/i, '').replace(/\s+(interview\s+)?(mock|quiz)$/i, '').trim() || ex.title;
}

/** How a page names the exam in running text: the code for certifications, the subject otherwise. */
export function examLabel(ex: Pick<ExamLike, 'code' | 'title' | 'category'>) {
  return ex.category === 'certification' ? ex.code : examSubject(ex);
}

/**
 * What people search for first: "<code> practice exam" for certifications, "<subject> mock test"
 * and "<subject> interview questions" for interview prep, "<subject> quiz" for quizzes.
 */
export function examPageTitle(ex: Pick<ExamLike, 'code' | 'title' | 'category'>) {
  if (ex.category === 'certification') return `${ex.code} practice exam: ${ex.title}`;
  const subject = examSubject(ex);
  return ex.category === 'interview' ? `${subject} mock test: interview questions with explanations` : `${subject} quiz: practice questions with explanations`;
}

/** Up to about 160 characters, cut at a word boundary. */
export function clip(text: string, max = 160) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.;:–-]+$/, '')}…`;
}

export function examDescription(ex: ExamLike & { config: Pick<ExamConfig, 'itemCount' | 'timeLimitMinutes'> }) {
  return clip(ex.meta.description ?? ex.meta.tagline
    ?? `${ex.code} mocks with ${ex.config.itemCount} questions in ${ex.config.timeLimitMinutes} minutes, explanations for every option and a readiness score.`);
}

// The home page leads with the searches it serves: mock tests, practice exams, interview questions.
export const LANDING_TITLE = `${SITE_NAME}: free mock tests, practice exams and interview questions`;
export const LANDING_DESCRIPTION = 'Timed mock tests and interview questions for React, JavaScript, Python, SQL, system design and Claude certifications, with an explanation for every option.';

/** One JSON-LD document holding several linked nodes. */
export const graph = (...nodes: Ld[]): Ld => ({ '@context': 'https://schema.org', '@graph': nodes });

export const organizationLd = (): Ld => ({
  '@type': 'Organization',
  '@id': siteUrl('/#organization'),
  name: SITE_NAME,
  // Tells it apart from other products called PrepMonkey.
  alternateName: ['PrepMonkey.in', 'Prep Monkey'],
  description: 'Free timed mock tests, certification practice exams and interview questions for developers and AI engineers, with an explanation for every option.',
  url: siteUrl('/'),
  logo: siteUrl('/icons/icon-512.png'),
});

export const websiteLd = (): Ld => ({
  '@type': 'WebSite',
  '@id': siteUrl('/#website'),
  name: SITE_NAME,
  url: siteUrl('/'),
  inLanguage: 'en',
  publisher: { '@id': siteUrl('/#organization') },
});

export function breadcrumbLd(items: { name: string; path: string }[]): Ld {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: siteUrl(it.path) })),
  };
}

export function faqLd(faqs: { q: string; a: string }[]): Ld {
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

export function courseLd(ex: ExamLike & { isFree: boolean; config: ExamConfig }): Ld {
  const officialUrl = ex.category === 'certification' ? ex.config.officialUrl : undefined;
  return {
    '@type': 'Course',
    '@id': siteUrl(`/exams/${ex.id}#course`),
    name: examPageTitle(ex),
    description: examDescription(ex),
    url: siteUrl(`/exams/${ex.id}`),
    courseCode: ex.code,
    inLanguage: 'en',
    educationalUse: 'assessment',
    isAccessibleForFree: ex.isFree,
    provider: { '@id': siteUrl('/#organization') },
    // Course info rich results need a price category and how the course is taken.
    offers: [{ '@type': 'Offer', category: ex.isFree ? 'Free' : 'Partially Free', price: 0, priceCurrency: 'INR' }],
    hasCourseInstance: [{ '@type': 'CourseInstance', courseMode: 'Online', courseWorkload: `PT${ex.config.timeLimitMinutes}M` }],
    teaches: ex.config.skills.map((s) => s.name),
    // Ties the mock to the real credential it prepares for.
    ...(officialUrl ? {
      about: {
        '@type': 'EducationalOccupationalCredential',
        name: ex.title,
        credentialCategory: 'certification',
        url: officialUrl,
        ...(ex.vendor ? { recognizedBy: { '@type': 'Organization', name: ex.vendor } } : {}),
      },
    } : {}),
  };
}

export function studyNoteLd(ex: Pick<ExamLike, 'id' | 'code' | 'title' | 'category'>, skill: { id: string; name: string }, summary: string): Ld {
  const path = `/exams/${ex.id}/study/${skill.id}`;
  return {
    '@type': 'LearningResource',
    '@id': siteUrl(`${path}#notes`),
    name: studyNoteTitle(ex, skill.name),
    description: clip(summary),
    url: siteUrl(path),
    learningResourceType: 'Study notes',
    educationalUse: 'self-study',
    inLanguage: 'en',
    about: skill.name,
    isPartOf: { '@id': siteUrl(`/exams/${ex.id}#course`) },
    publisher: { '@id': siteUrl('/#organization') },
  };
}

/** "CCDV-F sample questions with answers", "React interview questions and answers", "JavaScript Essentials quiz questions with answers". */
export function sampleQuestionsTitle(ex: Pick<ExamLike, 'code' | 'title' | 'category'>) {
  if (ex.category === 'certification') return `${ex.code} sample questions with answers`;
  const subject = examSubject(ex);
  return ex.category === 'interview' ? `${subject} interview questions and answers` : `${subject} quiz questions with answers`;
}

export function sampleQuestionsDescription(ex: Pick<ExamLike, 'code' | 'title' | 'category'>, count: number) {
  const what = ex.category === 'certification' ? `${ex.code} practice questions` : ex.category === 'interview' ? `${examSubject(ex)} interview questions` : `${examSubject(ex)} quiz questions`;
  return `${count} free ${what} with the correct answer and an explanation for every option. No sign-up needed.`;
}

export function studyNoteTitle(ex: Pick<ExamLike, 'code' | 'title' | 'category'>, skillName: string) {
  return `${skillName}: ${examLabel(ex)} study notes`;
}

/** The first crumb of every exam trail. Explore redirects visitors (and crawlers) home, so trails start there. */
export const HOME_CRUMB = { name: 'Home', path: '/' } as const;

/**
 * Open Graph for a page that sets its own title. A page's `openGraph` replaces the root layout's
 * whole object (metadata merges shallowly), so the site name, locale and type are restated here.
 */
export function pageOpenGraph(o: { title: string; description: string; path: string; type?: 'website' | 'article' }) {
  return { title: o.title, description: o.description, url: o.path, siteName: SITE_NAME, locale: 'en_US', type: o.type ?? 'website' } as const;
}

/** Question text as plain prose for structured data: code fences and inline markers dropped. */
export function plainText(md: string) {
  return md.replace(/```[\w-]*\n?/g, '').replace(/`/g, '').replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim();
}

/** The sample questions as a schema.org Quiz (practice problems with accepted answers and explanations). */
export function sampleQuizLd(ex: Pick<ExamLike, 'id' | 'code' | 'title' | 'category'>, questions: Question[]): Ld {
  const path = `/exams/${ex.id}/sample-questions`;
  return {
    '@type': 'Quiz',
    '@id': siteUrl(`${path}#quiz`),
    name: sampleQuestionsTitle(ex),
    url: siteUrl(path),
    inLanguage: 'en',
    educationalUse: 'practice',
    isAccessibleForFree: true,
    isPartOf: { '@id': siteUrl(`/exams/${ex.id}#course`) },
    publisher: { '@id': siteUrl('/#organization') },
    hasPart: questions.map((q) => ({
      '@type': 'Question',
      eduQuestionType: q.type === 'multi' ? 'Checkbox' : 'Multiple choice',
      text: plainText(q.stem),
      suggestedAnswer: q.options.filter((o) => !o.correct).map((o) => ({ '@type': 'Answer', text: plainText(o.text) })),
      acceptedAnswer: q.options.filter((o) => o.correct).map((o) => ({
        '@type': 'Answer',
        text: plainText(o.text),
        answerExplanation: { '@type': 'Comment', text: plainText(q.explanation) },
      })),
    })),
  };
}

export function examListLd(exams: Pick<ExamLike, 'id' | 'code' | 'title' | 'category'>[]): Ld {
  return {
    '@type': 'ItemList',
    name: `Practice exams on ${SITE_NAME}`,
    itemListElement: exams.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: siteUrl(`/exams/${e.id}`), name: examPageTitle(e) })),
  };
}

/** "Claude certification practice exams" when every certification shares a first word, else a plain heading. */
export function certificationHubHeading(certs: Pick<ExamLike, 'title'>[]) {
  const first = certs.map((c) => c.title.trim().split(/\s+/)[0]);
  return first.length && first.every((w) => w === first[0]) ? `${first[0]} certification practice exams` : 'Certification practice exams';
}

/** AI-engineering interview subjects, gathered on /ai-interview-questions (exam tags are too inconsistent to use). */
export const AI_EXAM_IDS = ['rag', 'llm-fundamentals', 'llm-agents', 'langchain', 'langgraph', 'mcp', 'claude-agent-sdk'] as const;
export const AI_HUB_TITLE = 'AI engineer interview questions: RAG, LLMs, agents and MCP';
export const EXAMS_HUB_TITLE = 'Free mock tests and practice exams for developers';

export const INTERVIEW_HUB_TITLE = 'Developer interview questions and answers: mock tests by topic';

/** A hub page that lists other pages (the certification and interview-question hubs). */
export function collectionLd(o: { name: string; description: string; path: string; items: { name: string; path: string }[] }): Ld {
  return {
    '@type': 'CollectionPage',
    '@id': siteUrl(`${o.path}#page`),
    name: o.name,
    description: clip(o.description),
    url: siteUrl(o.path),
    inLanguage: 'en',
    isPartOf: { '@id': siteUrl('/#website') },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: o.items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: siteUrl(it.path), name: it.name })),
    },
  };
}
