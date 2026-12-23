import type { Metadata } from 'next';
import Link from 'next/link';
import { Reveal } from '@/components/common/reveal';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { TopicGrid, topicLabel } from '@/components/seo/topic-grid';
import { AI_EXAM_IDS, AI_HUB_TITLE, breadcrumbLd, collectionLd, examSubject, graph, HOME_CRUMB, pageOpenGraph } from '@/lib/seo';
import { hubExams } from '@/server/hubs';

const PATH = '/ai-interview-questions';
const NAME = 'AI interview questions';

async function load() {
  const all = await hubExams(['interview', 'certification']);
  const order = (id: string) => (AI_EXAM_IDS as readonly string[]).indexOf(id);
  const topics = all.filter((e) => order(e.id) >= 0).sort((a, b) => order(a.id) - order(b.id));
  const certs = all.filter((e) => e.category === 'certification' && /claude/i.test(e.title));
  const subjects = topics.map(examSubject);
  const description = subjects.length
    ? `Interview questions with answers for AI and GenAI engineer roles: ${subjects.slice(0, 5).join(', ')}. Free samples, timed mock tests and an explanation for every option.`
    : 'Interview questions with answers for AI and GenAI engineer roles, with timed mock tests.';
  return { topics, certs, description };
}

export async function generateMetadata(): Promise<Metadata> {
  const { description } = await load();
  return { title: AI_HUB_TITLE, description, alternates: { canonical: PATH }, openGraph: pageOpenGraph({ title: AI_HUB_TITLE, description, path: PATH }) };
}

export default async function AiInterviewQuestionsPage() {
  const { topics, certs, description } = await load();
  const items = [...topics, ...certs].map((e) => ({ name: topicLabel(e), path: `/exams/${e.id}` }));
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <JsonLd data={graph(collectionLd({ name: AI_HUB_TITLE, description, path: PATH, items }), breadcrumbLd([HOME_CRUMB, { name: NAME, path: PATH }]))} />
      <Reveal className="space-y-4">
        <Breadcrumbs items={[{ name: HOME_CRUMB.name, href: HOME_CRUMB.path }, { name: NAME }]} />
        <h1 className="max-w-4xl text-[2.1rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">AI engineer interview questions</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          GenAI and AI-engineer interviews keep coming back to the same ground: how RAG works end to end, chunking and embeddings,
          vector databases, evaluation, hallucinations, agents and tool use. Read free sample questions with explained answers,
          then take a timed mock on the topic. For other developer topics, see <Link href="/interview-questions" className="text-primary-ink hover:underline">all interview questions</Link>.
        </p>
      </Reveal>
      {topics.length > 0 && <TopicGrid id="ai-topics" title="By topic" exams={topics} />}
      {certs.length > 0 && <TopicGrid id="claude-certs" title="Claude certification practice exams" intro="Timed mocks in the official exam format for Anthropic's Claude certifications." exams={certs} />}
    </div>
  );
}
