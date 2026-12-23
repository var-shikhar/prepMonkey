'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AdminCourse, CourseImpact } from '@/server/admin/courses';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Every course with a Hide/Show action. The action opens a dialog listing who it affects before anything changes. */
export function CoursesTable({ initial }: { initial: AdminCourse[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [target, setTarget] = useState<AdminCourse | null>(null);

  const impact = useQuery({
    queryKey: ['admin', 'course-impact', target?.id],
    queryFn: () => api.get<CourseImpact>(`/api/admin/courses/${target!.id}/impact`),
    enabled: Boolean(target),
    staleTime: 0,
  });

  const change = useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) => api.patch<{ id: string; published: boolean }>(`/api/admin/courses/${id}`, { published }),
    onSuccess: (res) => {
      setRows((rs) => rs.map((r) => (r.id === res.id ? { ...r, published: res.published } : r)));
      const c = rows.find((r) => r.id === res.id);
      toast.success(res.published ? `${c?.code ?? 'Course'} is visible again` : `${c?.code ?? 'Course'} is hidden`);
      setTarget(null);
      router.refresh();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not change the course.'),
  });

  const hiding = target?.published ?? true;
  const i = impact.data;

  return (
    <>
      <div className="glass overflow-hidden rounded-3xl">
        <ul className="divide-y">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{c.code}</span>
                  <span className={cn('rounded-full px-2 py-px text-[0.7rem] font-semibold', c.published ? 'bg-success/12 text-success' : 'bg-wash text-muted-foreground')}>
                    {c.published ? 'Visible' : 'Hidden'}
                  </span>
                  <span className="text-xs text-muted-foreground capitalize">{c.category}</span>
                </span>
                <span className="block truncate text-sm text-muted-foreground">{c.title}</span>
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">{plural(c.questions, 'question')} · {plural(c.enrolled, 'learner')}</span>
              {c.published && <Button asChild variant="ghost" size="sm"><Link href={`/exams/${c.id}`} target="_blank">View</Link></Button>}
              <Button variant={c.published ? 'outline' : 'default'} size="sm" onClick={() => setTarget(c)}>
                {c.published ? <><EyeOff data-icon="inline-start" /> Hide</> : <><Eye data-icon="inline-start" /> Show</>}
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <AlertDialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !change.isPending) setTarget(null); }}>
        <AlertDialogContent className="sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>{hiding ? `Hide ${target?.code}?` : `Show ${target?.code} again?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {hiding
                ? 'The course leaves the catalog and search, its public pages stop working, and enrolled learners can no longer open it. They see a notice pointing them to the catalog. No data is deleted, and showing it again restores everything.'
                : 'The course returns to the catalog and every enrolled learner gets their progress, saved questions and paused attempts back exactly as they were.'}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {impact.isPending || !i ? (
            <div className="space-y-2"><Skeleton className="h-5" /><Skeleton className="h-5 w-4/5" /><Skeleton className="h-5 w-3/5" /></div>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="font-medium">{hiding ? 'Who this affects' : 'Who gets it back'}</p>
              <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                <Fact n={i.enrolled} label="enrolled learner" strong />
                <Fact n={i.practised} label="learner with practice history" many="learners with practice history" />
                <Fact n={i.activeAttempts} label={hiding ? 'attempt in progress (frozen)' : 'frozen attempt (resumes)'} many={hiding ? 'attempts in progress (frozen)' : 'frozen attempts (resume)'} warn={hiding} />
                <Fact n={i.goalPlans} label="goal plan includes it" many="goal plans include it" warn={hiding} />
                <Fact n={i.primary} label="learner's main course" many="learners' main course" warn={hiding} />
                <Fact n={i.savedQuestions} label="saved question" />
                <Fact n={i.certificates} label="certificate (stays verifiable)" many="certificates (stay verifiable)" />
                <Fact n={i.teamAssignments} label="team assignment" />
              </ul>
              {hiding && (i.activeAttempts > 0 || i.goalPlans > 0) && (
                <p className="rounded-2xl bg-wash px-3 py-2 text-xs text-muted-foreground">
                  Timed mocks keep their clock: one that runs out while hidden is scored with the answers given so far.
                  Goal-plan tasks for this course can&apos;t be started until it&apos;s visible again.
                </p>
              )}
              {i.sample.length > 0 && (
                <details className="rounded-2xl border border-hairline px-3 py-2">
                  <summary className="cursor-pointer text-xs font-medium">Recently active learners ({Math.min(i.sample.length, i.enrolled)} of {i.enrolled})</summary>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {i.sample.map((s) => (
                      <li key={s.email} className="flex justify-between gap-3">
                        <span className="truncate">{s.name} · {s.email}</span>
                        <span className="shrink-0">{s.lastActive ? new Date(s.lastActive).toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'no attempts'}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={change.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={hiding ? 'destructive' : 'default'}
              disabled={!i || change.isPending}
              onClick={(e) => { e.preventDefault(); if (target) change.mutate({ id: target.id, published: !hiding }); }}
            >
              {change.isPending && <Spinner />} {hiding ? 'Hide course' : 'Show course'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Fact({ n, label, many, strong, warn }: { n: number; label: string; many?: string; strong?: boolean; warn?: boolean }) {
  return (
    <li className={cn('flex items-baseline gap-2', n === 0 && 'text-muted-foreground')}>
      <span className={cn('min-w-8 text-right font-semibold tabular-nums', strong && 'text-base', warn && n > 0 && 'text-primary-ink')}>{n.toLocaleString()}</span>
      <span>{n === 1 ? label : (many ?? `${label}s`)}</span>
    </li>
  );
}
