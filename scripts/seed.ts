// Loads content/exams/* into the database. Pass exam ids to seed only those:
//   npm run db:seed -- typescript vcs
// Only content tables are written (exam, case_study, question, study_note), with inserts or
// updates; user data is never touched, and questions edited in the admin area are left alone.
//
//   npm run db:seed              upsert every exam folder
//   npm run db:seed -- ccdv-f    just one exam
//   npm run db:seed -- interview-prompts   just the AI interviewer's question bank
//
// Safe to re-run: exams and study notes are upserted, and questions are
// upserted only while they still come from the seed files. Once a question
// has been edited in the admin editor (source != 'seed') the seed leaves it
// alone, so content fixes made in the app are never overwritten.

import 'dotenv/config';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { db, usingPglite } from '@/db';
import { caseStudy, exam, interviewPrompt, question, studyNote } from '@/db/schema';
import { loadInterviewPrompts } from '@/lib/content/interview-prompts';
import { loadAllExams, loadExamBundle, type ContentQuestion } from '@/lib/content/load';
import { validateStudyNote } from '@/lib/content/validate';

const BATCH = 200;

function toRow(examId: string, q: ContentQuestion, pool: 'bank' | 'imported') {
  return {
    id: q.id,
    examId,
    pool,
    status: 'published' as const,
    domain: q.domain,
    skill: q.skill,
    difficulty: q.difficulty,
    type: q.type,
    select: q.select ?? 1,
    stem: q.stem,
    options: q.options ?? [],
    answerOrder: q.answerOrder ?? null,
    prompts: q.prompts ?? null,
    accepted: q.accepted ?? null,
    explanation: q.explanation,
    reference: q.reference ?? null,
    // Scenario ids are per exam in content; namespace them so they stay unique in the database.
    caseId: q.caseId ? (q.caseId.includes(':') ? q.caseId : `${examId}:${q.caseId}`) : null,
    source: 'seed',
    provenance: q.source ?? null,
    roleLevel: q.roleLevel ?? null,
    asked: q.asked ?? null,
  };
}

async function seedExam(id: string) {
  const bundle = loadExamBundle(id);
  const { sortOrder } = bundle;
  const { config } = bundle;

  await db.insert(exam).values({
    id: config.id,
    code: config.code,
    title: config.title,
    vendor: bundle.vendor,
    category: bundle.category,
    config,
    meta: bundle.meta,
    sortOrder,
  }).onConflictDoUpdate({
    target: exam.id,
    set: { code: config.code, title: config.title, vendor: bundle.vendor, category: bundle.category, config, meta: bundle.meta, sortOrder, updatedAt: new Date() },
  });

  for (const s of bundle.scenarios) {
    const caseId = `${config.id}:${s.id}`;
    await db.insert(caseStudy).values({ id: caseId, examId: config.id, title: s.title, scenario: s.scenario })
      .onConflictDoUpdate({ target: caseStudy.id, set: { title: s.title, scenario: s.scenario } });
  }

  const rows = [
    ...bundle.questions.map((q) => toRow(config.id, q, 'bank')),
    ...bundle.imported.map((q) => toRow(config.id, q, 'imported')),
  ];
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await db.insert(question).values(chunk).onConflictDoUpdate({
      target: question.id,
      // Only refresh rows the seed still owns.
      setWhere: eq(question.source, 'seed'),
      set: Object.fromEntries(
        ['pool', 'domain', 'skill', 'difficulty', 'type', 'select', 'stem', 'options', 'answerOrder', 'prompts', 'accepted', 'explanation', 'reference', 'caseId', 'provenance', 'roleLevel', 'asked']
          .map((k) => [k, sql.raw(`excluded.${k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`)]),
      ),
    });
  }

  // Study notes carry links shown on public pages, so a bad URL stops the seed instead of shipping.
  const linkErrors = Object.entries(bundle.study).flatMap(([skillId, note]) => validateStudyNote(note, `${config.id}/study/${skillId}`));
  if (linkErrors.length) throw new Error(`Study note problems:\n  ${linkErrors.join('\n  ')}`);
  for (const [skillId, content] of Object.entries(bundle.study)) {
    await db.insert(studyNote).values({ examId: config.id, skillId, content })
      .onConflictDoUpdate({ target: [studyNote.examId, studyNote.skillId], set: { content, updatedAt: new Date() } });
  }

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(question)
    .where(and(eq(question.examId, config.id), eq(question.status, 'published')));
  console.log(`  ${config.code.padEnd(8)} ${bundle.questions.length} bank + ${bundle.imported.length} imported items, ${Object.keys(bundle.study).length} study notes → ${count} published in DB`);
}

/** Bad content stops the seed; everything else (a dropped connection, a timeout) is worth another go. */
const isContentError = (err: unknown) => err instanceof Error && err.message.startsWith('Study note problems');
const ATTEMPTS = 3;

async function seedWithRetry(id: string): Promise<boolean> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      await seedExam(id);
      return true;
    } catch (err) {
      if (isContentError(err)) throw err;
      const cause = err instanceof Error && err.cause instanceof Error ? err.cause.message : '';
      const reason = cause || (err instanceof Error && !err.message.startsWith('Failed query') ? err.message.split('\n')[0] : 'the database connection dropped or refused the query');
      console.warn(`  ${id}: attempt ${attempt} of ${ATTEMPTS} failed (${reason.slice(0, 160)})`);
      // Every write is an insert-or-update, so running the whole exam again is safe.
      if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 2_000 * attempt));
    }
  }
  return false;
}

/** The AI interviewer's question bank. Upserted; questions dropped from the files are switched off, not deleted. */
async function seedInterviewPrompts() {
  const rows = loadInterviewPrompts();
  if (!rows.length) { console.log('  interview prompts: none in content/interview-prompts'); return; }
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH).map((p) => ({ ...p, active: true }));
    await db.insert(interviewPrompt).values(chunk).onConflictDoUpdate({
      target: interviewPrompt.id,
      set: {
        subject: sql`excluded.subject`, roles: sql`excluded.roles`, q: sql`excluded.q`, topic: sql`excluded.topic`,
        roleLevel: sql`excluded.role_level`, frequency: sql`excluded.frequency`, format: sql`excluded.format`,
        keyPoints: sql`excluded.key_points`, followUps: sql`excluded.follow_ups`, sources: sql`excluded.sources`,
        evidence: sql`excluded.evidence`, active: sql`true`, updatedAt: new Date(),
      },
    });
  }
  const ids = rows.map((r) => r.id);
  await db.update(interviewPrompt).set({ active: false }).where(notInArray(interviewPrompt.id, ids));
  const bySubject = rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.subject]: (m[r.subject] ?? 0) + 1 }), {});
  console.log(`  interview prompts: ${rows.length} (${Object.entries(bySubject).map(([k, v]) => `${k} ${v}`).join(', ')})`);
}

async function main() {
  const only = process.argv.slice(2);
  if (!only.length || only.includes('interview-prompts')) {
    await seedInterviewPrompts();
    if (only.length === 1) process.exit(0);
  }
  const ids = only.length ? only.filter((x) => x !== 'interview-prompts') : loadAllExams().map((b) => b.config.id);
  console.log(`Seeding ${ids.length} exam(s) into ${usingPglite() ? 'local PGlite' : 'Neon'}:`);
  const failed: string[] = [];
  for (const id of ids) if (!(await seedWithRetry(id))) failed.push(id);
  if (failed.length) {
    console.error(`\nNot seeded after ${ATTEMPTS} tries: ${failed.join(', ')}. Run again with: npm run db:seed -- ${failed.join(' ')}`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => { console.error(err); process.exit(1); });
