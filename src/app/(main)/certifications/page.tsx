import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, ExternalLink, FileQuestion } from 'lucide-react';
import { Reveal } from '@/components/common/reveal';
import { Breadcrumbs } from '@/components/seo/breadcrumbs';
import { JsonLd } from '@/components/seo/json-ld';
import { Button } from '@/components/ui/button';
import { breadcrumbLd, certificationHubHeading, collectionLd, examPageTitle, graph, HOME_CRUMB, pageOpenGraph } from '@/lib/seo';
import { hubExams } from '@/server/hubs';

const PATH = '/certifications';

// Every fact on this page comes from the exams' own blueprints, so it can't drift from the mocks.
async function load() {
  const certs = await hubExams(['certification']);
  const heading = certificationHubHeading(certs);
  const codes = certs.map((c) => c.code);
  const title = codes.length ? `${heading}: ${codes.join(', ')}` : heading;
  const description = certs.length
    ? `Compare ${codes.join(', ')}: questions, time, pass mark and domain weights side by side, with free sample questions and a timed mock for each.`
    : 'Timed certification practice exams that follow the official blueprint.';
  return { certs, heading, title, description };
}

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = await load();
  return { title, description, alternates: { canonical: PATH }, openGraph: pageOpenGraph({ title, description, path: PATH }) };
}

export default async function CertificationsPage() {
  const { certs, heading, title, description } = await load();
  const n = (v: number) => v.toLocaleString('en-US');

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-12 sm:px-6 sm:pt-10">
      <JsonLd data={graph(
        collectionLd({ name: title, description, path: PATH, items: certs.map((c) => ({ name: examPageTitle(c), path: `/exams/${c.id}` })) }),
        breadcrumbLd([HOME_CRUMB, { name: 'Certifications', path: PATH }]),
      )} />

      <Reveal className="space-y-4">
        <Breadcrumbs items={[{ name: HOME_CRUMB.name, href: HOME_CRUMB.path }, { name: 'Certifications' }]} />
        <h1 className="text-[2.1rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">{heading}</h1>
        <p className="max-w-2xl text-lg text-pretty text-muted-foreground">
          Timed mocks in the same format as each official exam: the same number of questions, the same time limit, the same scaled score and pass mark,
          and questions drawn across the domains in proportion to their blueprint weight. Every option comes with an explanation.
        </p>
      </Reveal>

      {certs.length > 0 && (
        <Reveal>
          <section aria-labelledby="compare" className="space-y-3">
            <h2 id="compare" className="font-heading text-2xl font-semibold tracking-[-0.02em]">The exams side by side</h2>
            <div className="glass overflow-x-auto rounded-3xl">
              <table className="w-full min-w-[40rem] text-left text-sm">
                <thead className="border-b border-hairline text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Exam</th>
                    <th scope="col" className="px-4 py-3 font-medium">Questions</th>
                    <th scope="col" className="px-4 py-3 font-medium">Time</th>
                    <th scope="col" className="px-4 py-3 font-medium">Pass mark</th>
                    <th scope="col" className="px-4 py-3 font-medium">Domains</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {certs.map((c) => (
                    <tr key={c.id}>
                      <th scope="row" className="px-4 py-3 font-medium">
                        <Link href={`/exams/${c.id}`} className="hover:text-primary-ink">
                          <span className="font-semibold">{c.code}</span> <span className="text-muted-foreground">{c.title}</span>
                        </Link>
                      </th>
                      <td className="px-4 py-3 tabular-nums">{c.config.itemCount}</td>
                      <td className="px-4 py-3 tabular-nums">{c.config.timeLimitMinutes} min</td>
                      <td className="px-4 py-3 tabular-nums">{n(c.config.scale.passing)} of {n(c.config.scale.max)}</td>
                      <td className="px-4 py-3 tabular-nums">{c.config.domains.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </Reveal>
      )}

      {certs.map((c) => (
        <Reveal key={c.id}>
          <section aria-labelledby={`cert-${c.id}`} className="glass space-y-5 rounded-3xl p-5 sm:p-7">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 font-semibold text-primary-ink">{c.code}</span>
                {c.vendor && <span className="rounded-full border border-hairline bg-wash px-2.5 py-1 font-medium">{c.vendor}</span>}
                {c.config.blueprintVersion && <span className="rounded-full border border-hairline bg-wash px-2.5 py-1 text-muted-foreground">{c.config.blueprintVersion}</span>}
              </div>
              <h2 id={`cert-${c.id}`} className="font-heading text-2xl font-semibold tracking-[-0.02em]">{c.title} ({c.code})</h2>
              {c.meta.description && <p className="max-w-[70ch] text-pretty text-muted-foreground">{c.meta.description}</p>}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Domains and weights</h3>
              <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {c.config.domains.map((d) => (
                  <li key={d.id} className="flex justify-between gap-3 border-b border-hairline py-1.5">
                    <span>{d.name}</span><span className="text-muted-foreground tabular-nums">{d.weight}%</span>
                  </li>
                ))}
              </ul>
            </div>

            {c.notes.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">Study notes</h3>
                <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
                  {c.notes.map((s) => (
                    <li key={s.id} className="border-b border-hairline">
                      <Link href={`/exams/${c.id}/study/${s.id}`} className="flex min-h-9 items-center gap-2 py-1.5 text-muted-foreground transition-colors hover:text-foreground">
                        <BookOpen aria-hidden className="size-3.5 shrink-0 text-primary-ink" />{s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="premium" size="lg"><Link href={`/exams/${c.id}`}>{c.code} practice exam <ArrowRight data-icon="inline-end" /></Link></Button>
              {c.samples > 0 && (
                <Button asChild variant="ghost" size="lg" className="glass"><Link href={`/exams/${c.id}/sample-questions`}><FileQuestion data-icon="inline-start" />{c.samples} free sample questions</Link></Button>
              )}
              {c.config.officialUrl && (
                <a href={c.config.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-ink hover:underline">
                  Official exam page <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          </section>
        </Reveal>
      ))}

      <p className="max-w-3xl rounded-2xl border bg-wash p-4 text-sm text-pretty text-muted-foreground">
        PrepMonkey is an independent practice platform, not affiliated with any exam vendor. Our mocks follow each published exam guide; they are not the real exam questions,
        and a PrepMonkey readiness certificate is not an official credential. Check the official exam page for registration, price and policies.
      </p>
    </div>
  );
}
