import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { ContributeCenter, ContributeSignUp, type ContributeExam } from '@/components/community/contribute-center';
import { PageHeader } from '@/components/layout/page-header';
import { db } from '@/db';
import { question } from '@/db/schema';
import type { ContributionKind } from '@/lib/resources';
import { myContributions } from '@/server/contributions';
import { getExam, listExams } from '@/server/exams';
import { getUser } from '@/server/session';

export const metadata: Metadata = {
  title: 'Contribute',
  description: 'Share learning resources, questions and interview experiences with other PrepMonkey learners.',
  robots: { index: false },
};

const TABS = ['resource', 'question', 'experience', 'mine'] as const;

type Search = { kind?: string; tab?: string; exam?: string; skill?: string; question?: string };

export default async function ContributePage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const user = await getUser();
  const next = `/contribute${Object.keys(params).length ? `?${new URLSearchParams(params as Record<string, string>)}` : ''}`;

  const header = (
    <PageHeader
      eyebrow="Community"
      title="Help the next"
      accent="learner."
      description="Share a resource that made something click, write a question for the bank, or describe a real interview. Our team reviews everything and credits you on the page."
    />
  );
  if (!user || user.isAnonymous) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
        {header}
        <ContributeSignUp next={next} guest={Boolean(user?.isAnonymous)} />
      </div>
    );
  }

  const cards = await listExams();
  const configs = await Promise.all(cards.map((c) => getExam(c.id)));
  const exams: ContributeExam[] = configs.flatMap((ex) => (ex ? [{
    id: ex.id, code: ex.code, title: ex.title,
    skills: ex.config.skills.map((s) => ({ id: s.id, name: s.name })),
    levels: Object.fromEntries(Object.entries(ex.config.difficultyLevels ?? {}).map(([k, v]) => [k, v.label])),
  }] : []));

  // Linked from a question's review: only published questions, and its exam and skill come with it.
  let linked: { id: string; preview: string; examId: string; skill: string } | null = null;
  if (params.question) {
    const [q] = await db.select({ id: question.id, stem: question.stem, examId: question.examId, skill: question.skill, status: question.status })
      .from(question).where(eq(question.id, params.question.slice(0, 80))).limit(1);
    if (q?.status === 'published') linked = { id: q.id, preview: q.stem.replace(/```[\s\S]*?```/g, '[code]').replace(/\s+/g, ' ').slice(0, 280), examId: q.examId, skill: q.skill };
  }
  const examId = exams.find((e) => e.id === (linked?.examId ?? params.exam))?.id ?? exams[0]?.id ?? '';
  const wanted = params.tab ?? params.kind;
  const tab = (TABS.find((t) => t === wanted) ?? 'resource') as ContributionKind | 'mine';
  const skill = linked?.skill ?? params.skill ?? null;
  const mine = await myContributions(user.id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      {header}
      {exams.length > 0 && (
        <ContributeCenter
          exams={exams}
          mine={mine}
          initial={{ tab, examId, skillId: exams.find((e) => e.id === examId)?.skills.some((s) => s.id === skill) ? skill : null, question: linked ? { id: linked.id, preview: linked.preview } : null }}
        />
      )}
    </div>
  );
}
