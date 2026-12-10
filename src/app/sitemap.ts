import type { MetadataRoute } from 'next';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { exam, studyNote } from '@/db/schema';
import { siteUrl } from '@/lib/site';
import { getSampleQuestions } from '@/server/exams';

// Rendered on request (not at build time), so deploys never need the database during the build.
export const dynamic = 'force-dynamic';

// Explore, Interviews and Pricing redirect visitors (and crawlers) to the landing page, so they aren't listed.
const STATIC_PAGES = ['/', '/exams', '/ai-interview-questions', '/certifications', '/interview-questions', '/verify', '/about/scoring', '/about/privacy', '/about/terms'];
const HUBS = new Set(['/exams', '/ai-interview-questions', '/certifications', '/interview-questions']);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = STATIC_PAGES.map((p) => ({ url: siteUrl(p), changeFrequency: 'weekly', priority: p === '/' ? 1 : HUBS.has(p) ? 0.8 : 0.6 }));
  try {
    // Real modification dates let crawlers revisit only what changed.
    const [exams, notes] = await Promise.all([
      db.select({ id: exam.id, updatedAt: exam.updatedAt }).from(exam).where(eq(exam.isPublished, true)),
      db.select({ examId: studyNote.examId, skillId: studyNote.skillId, updatedAt: studyNote.updatedAt })
        .from(studyNote).innerJoin(exam, and(eq(exam.id, studyNote.examId), eq(exam.isPublished, true)))
        // AI-written notes stay out of search until an admin has reviewed them.
        .where(sql`${studyNote.content}->>'source' is distinct from 'ai'`),
    ]);
    const samples = await Promise.all(exams.map(async (e) => ({ ...e, count: (await getSampleQuestions(e.id)).length })));
    pages.push(
      ...exams.map((e) => ({ url: siteUrl(`/exams/${e.id}`), lastModified: e.updatedAt, changeFrequency: 'weekly' as const, priority: 0.9 })),
      ...samples.filter((e) => e.count > 0).map((e) => ({ url: siteUrl(`/exams/${e.id}/sample-questions`), lastModified: e.updatedAt, changeFrequency: 'monthly' as const, priority: 0.7 })),
      ...notes.map((n) => ({ url: siteUrl(`/exams/${n.examId}/study/${n.skillId}`), lastModified: n.updatedAt, changeFrequency: 'monthly' as const, priority: 0.5 })),
    );
  } catch (err) {
    console.error('[sitemap] could not list exams', err);
  }
  return pages;
}
