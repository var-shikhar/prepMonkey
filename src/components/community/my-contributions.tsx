'use client';

import { CheckCircle2, ExternalLink, HeartHandshake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ContributionStatus } from '@/db/schema';
import { fmtDateUTC } from '@/lib/dates';
import { CONTRIBUTION_KINDS, CONTRIBUTION_STATUS, linkRel, type ContributionKind } from '@/lib/resources';
import { cn } from '@/lib/utils';

export interface MyContributionRow {
  kind: ContributionKind;
  id: string;
  examId: string;
  title: string;
  status: ContributionStatus;
  reviewNote: string | null;
  anonymous: boolean;
  createdAt: string;
  reviewedAt: string | null;
  url?: string;
}

export const STATUS_TONE: Record<ContributionStatus, string> = {
  pending: 'bg-primary/10 text-primary-ink',
  approved: 'bg-success/15 text-success',
  rejected: 'bg-wash text-muted-foreground',
};

/** The learner's own submissions: what they sent, where it stands, and what the reviewer said. */
export function MyContributions({ rows, exams, onNew }: { rows: MyContributionRow[]; exams: { id: string; code: string }[]; onNew?: () => void }) {
  if (!rows.length) {
    return (
      <div className="rounded-3xl border border-dashed p-10 text-center">
        <HeartHandshake className="mx-auto size-8 text-primary-ink" />
        <p className="mt-3 font-medium">Nothing shared yet</p>
        <p className="text-sm text-muted-foreground">Resources, questions and interview write-ups you send show up here with their review status.</p>
        {onNew && <Button variant="outline" size="sm" className="mt-4" onClick={onNew}>Share a resource</Button>}
      </div>
    );
  }
  const code = (id: string) => exams.find((e) => e.id === id)?.code ?? id;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={`${r.kind}:${r.id}`} className="glass space-y-2 rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={cn('rounded-full px-2 py-0.5 font-semibold', STATUS_TONE[r.status])}>{CONTRIBUTION_STATUS[r.status]}</span>
            <span className="text-muted-foreground">{CONTRIBUTION_KINDS[r.kind]} · {code(r.examId)} · {fmtDateUTC(r.createdAt)}{r.anonymous ? ' · credited anonymously' : ''}</span>
          </div>
          <p className="font-medium break-words">
            {r.url && r.status === 'approved' ? (
              <a href={r.url} target="_blank" rel={linkRel('community')} className="inline-flex items-center gap-1 hover:underline">{r.title} <ExternalLink className="size-3.5 text-muted-foreground" /></a>
            ) : r.title}
          </p>
          {r.url && r.status !== 'approved' && <p className="text-xs break-all text-muted-foreground">{r.url}</p>}
          {r.reviewNote && (
            <div className="rounded-2xl border-l-2 border-primary/60 bg-wash px-4 py-3 text-sm">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary-ink"><CheckCircle2 className="size-3.5" /> Note from the reviewer{r.reviewedAt && <span className="font-normal text-muted-foreground"> · {fmtDateUTC(r.reviewedAt)}</span>}</p>
              <p className="whitespace-pre-line break-words">{r.reviewNote}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
