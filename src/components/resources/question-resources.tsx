'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { safeHttpUrl, type PublicResource } from '@/lib/resources';
import { ResourceLinks } from './resource-links';

interface Data {
  examId: string;
  skillId: string;
  skillName: string | null;
  reference: string | null;
  referenceUrl: string | null;
  items: PublicResource[];
}

/**
 * Shown once a question is answered (drill reveal and results review): the question's
 * reference, then links for this question and its skill, and a way to suggest another.
 * `reference` renders straight away; the rest loads in behind it.
 */
export function QuestionResources({ questionId, reference }: { questionId: string; reference?: string | null }) {
  const { data } = useQuery({
    queryKey: ['resources', 'question', questionId],
    queryFn: ({ signal }) => api.get<Data>(`/api/resources?question=${encodeURIComponent(questionId)}`, { signal }),
    staleTime: 10 * 60_000,
    retry: false,
  });
  const ref = data?.reference ?? reference ?? null;
  const refUrl = data?.referenceUrl ?? safeHttpUrl(ref);

  return (
    <div className="space-y-2 pt-1">
      {ref && (
        <p className="text-xs break-words text-muted-foreground">
          Reference:{' '}
          {refUrl ? (
            <a href={refUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary-ink hover:underline">
              {safeHttpUrl(ref) ? refUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : ref} <ExternalLink className="size-3" />
            </a>
          ) : ref}
        </p>
      )}
      {data && data.items.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Learn more{data.skillName ? ` · ${data.skillName}` : ''}
          </p>
          <ResourceLinks items={data.items.slice(0, 4)} dense />
        </div>
      )}
      {data && (
        <Link
          href={`/contribute?kind=resource&question=${encodeURIComponent(questionId)}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline"
        >
          <Plus className="size-3" /> Know a better resource? Share it
        </Link>
      )}
    </div>
  );
}
