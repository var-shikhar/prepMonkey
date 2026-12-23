import type { Metadata } from 'next';
import { Reveal } from '@/components/common/reveal';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { TopicGrid, topicLabel } from '@/components/seo/topic-grid';
import { AI_EXAM_IDS, breadcrumbLd, collectionLd, EXAMS_HUB_TITLE, graph, HOME_CRUMB, pageOpenGraph } from '@/lib/seo';
import { hubExams } from '@/server/hubs';

const PATH = '/exams';
const NAME = 'Mock tests';

async function load() {
  const all = await hubExams(['certification', 'interview', 'quiz']);
  const ai = new Set<string>(AI_EXAM_IDS);
  const groups = {
    certs: all.filter((e) => e.category === 'certification'),
    ai: all.filter((e) => e.category === 'interview' && ai.has(e.id)),
    interview: all.filter((e) => e.category === 'interview' && !ai.has(e.id)),
    quiz: all.filter((e) => e.category === 'quiz'),
  };
  const description = `${all.length} free mock tests and practice exams: certification mocks, AI engineer and developer interview questions, and subject quizzes, with an explanation for every option.`;
  return { all, groups, description };
}

export async function generateMetadata(): Promise<Metadata> {
  const { description } = await load();
  return { title: EXAMS_HUB_TITLE, description, alternates: { canonical: PATH }, openGraph: pageOpenGraph({ title: EXAMS_HUB_TITLE, description, path: PATH }) };
}

export default async function ExamsIndexPage() {
  const { all, groups, description } = await load();
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <JsonLd data={graph(
        collectionLd({ name: EXAMS_HUB_TITLE, description, path: PATH, items: all.map((e) => ({ name: topicLabel(e), path: `/exams/${e.id}` })) }),
        breadcrumbLd([HOME_CRUMB, { name: NAME, path: PATH }]),
      )} />
      <Reveal className="space-y-4">
        <Breadcrumbs items={[{ name: HOME_CRUMB.name, href: HOME_CRUMB.path }, { name: NAME }]} />
        <h1 className="max-w-4xl text-[2.1rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">Free mock tests and practice exams</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          Every test is timed like the real thing and explains every option. Start with free sample questions, no sign-up needed.
        </p>
      </Reveal>
      {groups.certs.length > 0 && <TopicGrid id="certifications" title="Certification practice exams" exams={groups.certs} />}
      {groups.ai.length > 0 && <TopicGrid id="ai" title="AI engineer interview prep" exams={groups.ai} />}
      {groups.interview.length > 0 && <TopicGrid id="developer" title="Developer interview prep" exams={groups.interview} />}
      {groups.quiz.length > 0 && <TopicGrid id="quizzes" title="Subject quizzes" exams={groups.quiz} />}
    </div>
  );
}
