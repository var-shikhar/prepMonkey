import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test } from 'vitest';
import robots from '@/app/robots';
import { JsonLd } from '@/components/seo/json-ld';
import { loadExamBundle } from '@/lib/content/load';
import { examFaq } from '@/lib/exam-faq';
import { buildLlmsTxt } from '@/lib/llms-txt';
import { breadcrumbLd, certificationHubHeading, clip, collectionLd, courseLd, examLabel, examPageTitle, examSubject, HOME_CRUMB, LANDING_DESCRIPTION, LANDING_TITLE, pageOpenGraph, plainText, sampleQuestionsDescription, sampleQuestionsTitle, sampleQuizLd, studyNoteTitle } from '@/lib/seo';
import { DEFAULT_SITE_URL, siteUrl } from '@/lib/site';

const original = { site: process.env.SITE_URL, vercel: process.env.VERCEL_PROJECT_PRODUCTION_URL };
afterEach(() => {
  if (original.site === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = original.site;
  if (original.vercel === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  else process.env.VERCEL_PROJECT_PRODUCTION_URL = original.vercel;
});

const cert = loadExamBundle('ccdv-f');
const interview = loadExamBundle('javascript');
const asExam = (b: ReturnType<typeof loadExamBundle>) => ({
  id: b.config.id, code: b.config.code, title: b.config.title, vendor: b.vendor, category: b.category, meta: b.meta, isFree: true, config: b.config,
});

describe('siteUrl', () => {
  test('defaults to the production domain, never a protected vercel.app address', () => {
    delete process.env.SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    expect(siteUrl()).toBe(DEFAULT_SITE_URL);
    expect(siteUrl('/exams/ccdv-f')).toBe('https://prepmonkey.in/exams/ccdv-f');
    expect(DEFAULT_SITE_URL).not.toContain('vercel.app');
  });
  test("falls back to Vercel's production domain when SITE_URL is unset", () => {
    delete process.env.SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'prepmonkey.in';
    expect(siteUrl('/sitemap.xml')).toBe('https://prepmonkey.in/sitemap.xml');
    process.env.SITE_URL = 'https://staging.example.com';
    expect(siteUrl()).toBe('https://staging.example.com');
  });
  test('follows SITE_URL, with or without a scheme or trailing slash', () => {
    process.env.SITE_URL = 'quizzmonkey.com/';
    expect(siteUrl()).toBe('https://quizzmonkey.com');
    expect(siteUrl('llms.txt')).toBe('https://quizzmonkey.com/llms.txt');
    process.env.SITE_URL = 'http://localhost:3000';
    expect(siteUrl('/')).toBe('http://localhost:3000/');
  });
});

describe('structured data', () => {
  test('text from the database cannot close the script element', () => {
    const html = renderToStaticMarkup(createElement(JsonLd, { data: { name: '</script><script>alert(1)</script>' } }));
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(html.replace(/^<script[^>]*>|<\/script>$/g, '')).name).toBe('</script><script>alert(1)</script>');
  });

  test('certifications link to the real credential; interview mocks do not', () => {
    const ld = courseLd(asExam(cert));
    expect(ld).toMatchObject({ '@type': 'Course', courseCode: 'CCDV-F', url: `${DEFAULT_SITE_URL}/exams/ccdv-f` });
    expect(ld.about).toMatchObject({ '@type': 'EducationalOccupationalCredential', url: cert.config.officialUrl });
    expect(courseLd(asExam(interview)).about).toBeUndefined();
  });

  test('titles lead with what people search for, and descriptions stay short', () => {
    expect(examPageTitle(asExam(cert))).toBe('CCDV-F practice exam: Claude Certified Developer – Foundations');
    expect(examPageTitle(asExam(interview))).toBe('JavaScript mock test: interview questions with explanations');
    expect(examPageTitle({ code: 'JS-ESS', title: 'JavaScript Essentials Quiz', category: 'quiz' })).toBe('JavaScript Essentials quiz: practice questions with explanations');
    const long = 'word '.repeat(80);
    expect(clip(long).length).toBeLessThanOrEqual(160);
    expect(clip(long).endsWith('…')).toBe(true);
    expect(clip('Short enough.')).toBe('Short enough.');
  });
});

describe('exam FAQ', () => {
  test('numbers come from the exam itself', () => {
    const faq = examFaq(asExam(cert));
    const text = faq.map((f) => `${f.q} ${f.a}`).join('\n');
    expect(text).toContain(`${cert.config.itemCount} questions in ${cert.config.timeLimitMinutes} minutes`);
    expect(text).toContain(`${cert.config.scale.passing} is the passing score`);
    for (const d of cert.config.domains) expect(text).toContain(`${d.name} (${d.weight}%)`);
    expect(faq.at(-1)?.q).toBe('Is this the official CCDV-F exam?');
  });

  test('interview mocks skip the "official exam" question', () => {
    expect(examFaq(asExam(interview)).some((f) => f.q.includes('official'))).toBe(false);
  });
});

describe('llms.txt', () => {
  test('lists every exam under its category and links sample questions and study notes', () => {
    const txt = buildLlmsTxt([
      { ...asExam(cert), notes: cert.study, samples: 10 },
      { ...asExam(interview), notes: {}, samples: 0 },
    ]);
    expect(txt.startsWith('# PrepMonkey\n\n> ')).toBe(true);
    expect(txt).toContain(`## Certification practice exams\n\n- [CCDV-F practice exam: Claude Certified Developer – Foundations](${DEFAULT_SITE_URL}/exams/ccdv-f)`);
    expect(txt).toContain(`  - [10 sample questions with answers and explanations](${DEFAULT_SITE_URL}/exams/ccdv-f/sample-questions)`);
    expect(txt).not.toContain('/exams/javascript/sample-questions');
    expect(txt).toContain('## Interview prep');
    for (const skillId of Object.keys(cert.study)) expect(txt).toContain(`${DEFAULT_SITE_URL}/exams/ccdv-f/study/${skillId})`);
  });
});

describe('sample questions structured data', () => {
  test('a Quiz with accepted answers and their explanations', () => {
    const qs = cert.questions.filter((q) => q.type === 'single' || q.type === 'multi').slice(0, 3);
    const ld = sampleQuizLd(asExam(cert), qs);
    expect(ld).toMatchObject({ '@type': 'Quiz', name: 'CCDV-F sample questions with answers', url: `${DEFAULT_SITE_URL}/exams/ccdv-f/sample-questions` });
    const parts = ld.hasPart as { eduQuestionType: string; acceptedAnswer: { text: string }[]; suggestedAnswer: unknown[] }[];
    expect(parts).toHaveLength(3);
    parts.forEach((p, i) => {
      expect(p.acceptedAnswer).toHaveLength(qs[i].options.filter((o) => o.correct).length);
      expect(p.suggestedAnswer.length + p.acceptedAnswer.length).toBe(qs[i].options.length);
      expect(p.eduQuestionType).toBe(qs[i].type === 'multi' ? 'Checkbox' : 'Multiple choice');
    });
  });

  test('plain text drops code fences and inline markers', () => {
    expect(plainText('Run **this**:\n```js\nconst a = `x`;\n```\nthen `stop`.')).toBe('Run this: const a = x; then stop.');
  });
});

describe('search-led names', () => {
  const ex = (title: string, category: string, code = 'X') => ({ code, title, category });
  test('the subject is what people type: "Interview Mock", "Mock", "Quiz" and seniority dropped', () => {
    expect(examSubject(ex('React Interview Mock', 'interview'))).toBe('React');
    expect(examSubject(ex('System Design Mock', 'interview'))).toBe('System Design');
    expect(examSubject(ex('Concurrency & Parallel Processing (Senior)', 'interview'))).toBe('Concurrency & Parallel Processing');
    expect(examSubject(ex('RAG (Retrieval-Augmented Generation) Interview Mock', 'interview'))).toBe('RAG (Retrieval-Augmented Generation)');
    expect(examSubject(ex('JavaScript Essentials Quiz', 'quiz'))).toBe('JavaScript Essentials');
    expect(examSubject(ex('Claude Certified Developer – Foundations', 'certification'))).toBe('Claude Certified Developer – Foundations');
  });

  test('pages name certifications by code and everything else by subject, never an upper-case code', () => {
    expect(examLabel(asExam(cert))).toBe('CCDV-F');
    expect(examLabel(ex('React Interview Mock', 'interview', 'REACT'))).toBe('React');
    expect(sampleQuestionsTitle(asExam(cert))).toBe('CCDV-F sample questions with answers');
    expect(sampleQuestionsTitle(ex('React Interview Mock', 'interview', 'REACT'))).toBe('React interview questions and answers');
    expect(sampleQuestionsDescription(ex('React Interview Mock', 'interview', 'REACT'), 10)).toBe('10 free React interview questions with the correct answer and an explanation for every option. No sign-up needed.');
    expect(studyNoteTitle(ex('React Interview Mock', 'interview', 'REACT'), 'Effects')).toBe('Effects: React study notes');
    expect(studyNoteTitle(asExam(cert), 'Hooks')).toBe('Hooks: CCDV-F study notes');
  });

  test('the home page title and description fit in a search result', () => {
    expect(LANDING_TITLE.length).toBeLessThanOrEqual(70);
    expect(LANDING_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });
});

describe('page metadata helpers', () => {
  test("a page's Open Graph keeps the site name, locale and type the root layout set", () => {
    expect(pageOpenGraph({ title: 'T', description: 'D', path: '/x' })).toEqual({ title: 'T', description: 'D', url: '/x', siteName: 'PrepMonkey', locale: 'en_US', type: 'website' });
    expect(pageOpenGraph({ title: 'T', description: 'D', path: '/x', type: 'article' }).type).toBe('article');
  });

  test('breadcrumb trails start at Home, not at Explore (which redirects visitors)', () => {
    const ld = breadcrumbLd([HOME_CRUMB, { name: 'CCDV-F', path: '/exams/ccdv-f' }]);
    const items = ld.itemListElement as { item: string; name: string }[];
    expect(items[0]).toMatchObject({ name: 'Home', item: `${DEFAULT_SITE_URL}/` });
    expect(items.some((i) => i.item.includes('/explore'))).toBe(false);
  });
});

describe('hub pages', () => {
  test('the certification hub is named after the shared brand when there is one', () => {
    expect(certificationHubHeading([{ title: 'Claude Certified Developer – Foundations' }, { title: 'Claude Certified Architect – Professional' }])).toBe('Claude certification practice exams');
    expect(certificationHubHeading([{ title: 'Claude Certified Developer' }, { title: 'AWS Solutions Architect' }])).toBe('Certification practice exams');
    expect(certificationHubHeading([])).toBe('Certification practice exams');
  });

  test('a hub is a CollectionPage listing absolute URLs in order', () => {
    const ld = collectionLd({ name: 'Hub', description: 'All of it', path: '/interview-questions', items: [{ name: 'A', path: '/exams/a/sample-questions' }, { name: 'B', path: '/exams/b' }] });
    expect(ld).toMatchObject({ '@type': 'CollectionPage', url: `${DEFAULT_SITE_URL}/interview-questions` });
    expect((ld.mainEntity as { itemListElement: unknown[] }).itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, url: `${DEFAULT_SITE_URL}/exams/a/sample-questions`, name: 'A' },
      { '@type': 'ListItem', position: 2, url: `${DEFAULT_SITE_URL}/exams/b`, name: 'B' },
    ]);
  });
});

describe('robots.txt', () => {
  const disallowed = () => [robots().rules].flat().flatMap((r) => [r.disallow ?? []].flat());
  const blocked = (path: string) => disallowed().some((d) => path.startsWith(d));
  test('signed-in pages are disallowed; public hubs and exam pages are not', () => {
    for (const p of ['/dashboard', '/leaderboard', '/support', '/attempt/x/result', '/admin']) expect(blocked(p), p).toBe(true);
    for (const p of ['/', '/certifications', '/interview-questions', '/exams/react', '/exams/react/sample-questions', '/verify']) expect(blocked(p), p).toBe(false);
  });
  test('points crawlers at the sitemap on the public domain', () => {
    delete process.env.SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    expect(robots().sitemap).toBe('https://prepmonkey.in/sitemap.xml');
  });
});

describe('legal pages', () => {
  const read = (p: string) => readFileSync(new URL(`../src/app/(main)/about/${p}/page.tsx`, import.meta.url), 'utf8');
  test('no leftover template notes or placeholders; the operator and contact are named', () => {
    for (const p of ['privacy', 'terms']) {
      const src = read(p);
      expect(src, p).not.toMatch(/starting template|reviewed before you launch|lorem|example\.com|OwnerToFill|to be confirmed/i);
      expect(src, p).toContain('Shikhar Varshney');
      expect(src, p).toContain('mailto:shikharvarshney10@gmail.com');
    }
    expect(read('privacy')).toContain('GUEST_IDLE_DAYS');
  });
});
