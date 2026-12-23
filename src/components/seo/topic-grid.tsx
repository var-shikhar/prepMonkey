import Link from 'next/link';
import { ArrowRight, BookOpen, Clock, FileQuestion } from 'lucide-react';
import { examSubject } from '@/lib/seo';
import type { HubExam } from '@/server/hubs';

/** What a hub card is called: the searched-for phrase for the exam. */
export function topicLabel(e: Pick<HubExam, 'title' | 'category' | 'code'>) {
  if (e.category === 'certification') return `${e.code} practice exam`;
  return `${examSubject(e)} ${e.category === 'interview' ? 'interview questions' : 'quiz'}`;
}

/** A hub section: one card per exam linking to its page, free sample questions and mock test. */
export function TopicGrid({ id, title, intro, exams }: { id: string; title: string; intro?: string; exams: HubExam[] }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <h2 id={id} className="font-heading text-2xl font-semibold tracking-[-0.02em]">{title}</h2>
      {intro && <p className="max-w-3xl text-muted-foreground">{intro}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {exams.map((e) => (
          <li key={e.id} className="glass flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
            <div className="space-y-1.5">
              <h3 className="font-heading text-xl font-semibold tracking-[-0.02em]">
                <Link href={`/exams/${e.id}`} className="hover:text-primary-ink">{topicLabel(e)}</Link>
              </h3>
              {e.meta.tagline && <p className="text-sm text-muted-foreground">{e.meta.tagline}</p>}
            </div>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Covers:</span> {e.config.domains.map((d) => d.name).join(' · ')}
            </p>
            <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {e.samples > 0 && (
                <Link href={`/exams/${e.id}/sample-questions`} className="inline-flex items-center gap-1.5 font-medium text-primary-ink hover:underline">
                  <FileQuestion className="size-4" /> {e.samples} questions with answers
                </Link>
              )}
              <Link href={`/exams/${e.id}`} className="inline-flex items-center gap-1.5 font-medium text-primary-ink hover:underline">
                <Clock className="size-4" /> {e.config.itemCount}-question {e.category === 'certification' ? 'practice exam' : 'mock test'}, {e.config.timeLimitMinutes} min <ArrowRight className="size-3.5" />
              </Link>
              {e.notes.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground"><BookOpen className="size-4" /> {e.notes.length} study notes</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
