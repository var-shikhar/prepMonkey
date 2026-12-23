'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, HeartHandshake, Pencil, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { STATUS_TONE } from '@/components/community/my-contributions';
import { RichText } from '@/components/player/rich-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ContributedQuestion, ContributionStatus, InterviewOutcome, ResourceKind } from '@/db/schema';
import { api, ApiError } from '@/lib/api';
import { CONTRIBUTION_KINDS, CONTRIBUTION_STATUS, linkRel, OUTCOMES, RESOURCE_KINDS, type ContributionKind } from '@/lib/resources';
import { cn } from '@/lib/utils';

export interface QueueExam { id: string; code: string; title: string; skills: { id: string; name: string }[] }

interface Row {
  kind: ContributionKind; id: string; examId: string; status: ContributionStatus; anonymous: boolean; reviewNote: string | null;
  createdAt: string; reviewedAt: string | null; contributor: { id: string; name: string; email: string } | null; publicCredit: string; title: string;
  resource?: { resourceKind: ResourceKind; title: string; url: string; description: string | null; skillId: string | null; questionId: string | null; questionStem: string | null };
  question?: { skillId: string; draft: ContributedQuestion; questionId: string | null };
  experience?: { company: string | null; role: string; level: string; rounds: string[]; questions: string[]; outcome: InterviewOutcome; tips: string | null };
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const DIFFICULTY = { 1: 'Basic', 2: 'Intermediate', 3: 'Advanced', 4: 'Expert' } as const;

export function ContributionsQueue({ exams }: { exams: QueueExam[] }) {
  const [kind, setKind] = useState<'all' | ContributionKind>('all');
  const [status, setStatus] = useState<ContributionStatus>('pending');
  const { data, isPending } = useQuery({
    queryKey: ['admin', 'contributions', kind, status],
    queryFn: () => api.get<{ rows: Row[]; pending: number }>(`/api/admin/contributions?status=${status}${kind === 'all' ? '' : `&kind=${kind}`}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" value={status} onValueChange={(v) => v && setStatus(v as ContributionStatus)} className="max-sm:w-full">
          {(['pending', 'approved', 'rejected'] as const).map((s) => (
            <ToggleGroupItem key={s} value={s} className="px-4 max-sm:flex-1">
              {s === 'pending' ? 'Waiting' : CONTRIBUTION_STATUS[s]}
              {s === 'pending' && data && data.pending > 0 && <span className="ml-1 text-muted-foreground tabular-nums">{data.pending}</span>}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
          <SelectTrigger className="h-9 w-48 max-sm:w-full" aria-label="Kind"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Every kind</SelectItem>
            {Object.entries(CONTRIBUTION_KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}s</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isPending ? (
        <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36 rounded-3xl" />)}</div>
      ) : !data?.rows.length ? (
        <div className="rounded-3xl border border-dashed p-12 text-center">
          <HeartHandshake className="mx-auto size-8 text-primary-ink" />
          <p className="mt-3 font-medium">{status === 'pending' ? 'Nothing waiting for review.' : 'Nothing here yet.'}</p>
        </div>
      ) : (
        <ul className="space-y-3">{data.rows.map((r) => <ContributionCard key={`${r.kind}:${r.id}`} r={r} exam={exams.find((e) => e.id === r.examId)} />)}</ul>
      )}
    </div>
  );
}

function ContributionCard({ r, exam }: { r: Row; exam?: QueueExam }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const [problems, setProblems] = useState<string[]>([]);
  const skillName = (id: string | null | undefined) => (id ? exam?.skills.find((s) => s.id === id)?.name ?? id : 'Whole exam');
  const review = useMutation({
    mutationFn: (body: { action: 'approve' | 'reject'; note?: string; edits?: Record<string, unknown> }) =>
      api.patch<{ questionId: string | null }>(`/api/admin/contributions/${r.kind}/${r.id}`, body),
    onMutate: () => setProblems([]),
    onSuccess: (res, body) => {
      toast.success(body.action === 'reject' ? 'Rejected; the contributor sees your note' : res.questionId ? `Added to the bank as draft ${res.questionId}` : 'Approved and live', { duration: 2500 });
      queryClient.invalidateQueries({ queryKey: ['admin', 'contributions'] });
    },
    onError: (err) => {
      if (err instanceof ApiError && Array.isArray(err.data?.errors)) setProblems(err.data.errors as string[]);
      toast.error(err instanceof Error ? err.message : 'Could not save the review.');
    },
  });
  const canApprove = r.status !== 'approved';
  const canReject = r.status !== 'rejected' && !(r.kind === 'question' && r.status === 'approved');
  const set = (k: string, v: unknown) => setEdits((e) => ({ ...e, [k]: v }));

  return (
    <li className="glass space-y-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary-ink">{CONTRIBUTION_KINDS[r.kind]}</span>
        <span className={cn('rounded-full px-2 py-0.5 font-semibold', STATUS_TONE[r.status])}>{CONTRIBUTION_STATUS[r.status]}</span>
        <span className="rounded-full bg-wash px-2 py-0.5 font-mono">{exam?.code ?? r.examId}</span>
        {r.contributor ? (
          <Link href={`/admin/learners/${r.contributor.id}`} className="font-medium text-foreground hover:underline">{r.contributor.name}</Link>
        ) : <span className="inline-flex items-center gap-1"><UserRound className="size-3" />Account deleted</span>}
        {r.contributor && <span className="break-all">{r.contributor.email}</span>}
        <span>· {when(r.createdAt)}</span>
        <span className="basis-full sm:basis-auto">Public credit: <b className="font-medium text-foreground">{r.publicCredit}</b>{r.anonymous && ' (asked to stay anonymous)'}</span>
      </div>

      {r.resource && <ResourcePreview r={r.resource} skill={skillName(r.resource.skillId)} />}
      {r.question && <QuestionPreview q={r.question} skill={skillName(r.question.skillId)} />}
      {r.experience && <ExperiencePreview e={r.experience} />}

      {r.reviewNote && r.status !== 'pending' && <p className="text-xs text-muted-foreground">Note sent: {r.reviewNote}{r.reviewedAt && ` · ${when(r.reviewedAt)}`}</p>}

      {editing && (
        <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary/[0.03] p-4">
          <p className="text-sm font-semibold">Edit before approving</p>
          {r.resource && <ResourceEditor r={r.resource} exam={exam} set={set} />}
          {r.question && <QuestionEditor q={r.question} exam={exam} set={set} />}
          {r.experience && <ExperienceEditor e={r.experience} set={set} />}
        </div>
      )}
      {problems.length > 0 && (
        <ul role="alert" className="list-disc space-y-0.5 rounded-2xl border border-destructive/30 bg-destructive/[0.06] py-3 pr-4 pl-8 text-sm">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}

      {(canApprove || canReject) && (
        <div className="space-y-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} placeholder="Note to the contributor: needed to reject, optional when approving" aria-label="Note to the contributor" />
          <div className="flex flex-wrap gap-2">
            {canApprove && (
              <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ action: 'approve', note: note || undefined, edits: editing && Object.keys(edits).length ? edits : undefined })}>
                {review.isPending ? <Spinner /> : <Check />} {editing ? 'Approve with edits' : 'Approve'}
              </Button>
            )}
            {canApprove && !editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit first</Button>}
            {editing && <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setEdits({}); }}>Cancel edits</Button>}
            {canReject && (
              <Button size="sm" variant="ghost" className="text-destructive" disabled={note.trim().length < 3 || review.isPending} onClick={() => review.mutate({ action: 'reject', note })}>
                <X /> {r.status === 'approved' ? 'Withdraw' : 'Reject'}
              </Button>
            )}
          </div>
        </div>
      )}
      {r.question?.questionId && (
        <Link href={`/admin/questions/${r.question.questionId}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary-ink hover:underline">Open draft {r.question.questionId} in the editor <ExternalLink className="size-3.5" /></Link>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- previews

function ResourcePreview({ r, skill }: { r: NonNullable<Row['resource']>; skill: string }) {
  return (
    <div className="space-y-1">
      <h3 className="font-medium break-words">{r.title} <span className="text-xs font-normal text-muted-foreground">· {RESOURCE_KINDS[r.resourceKind]} · {skill}</span></h3>
      <a href={r.url} target="_blank" rel={linkRel('community')} className="inline-flex max-w-full items-center gap-1 text-sm break-all text-primary-ink hover:underline">{r.url} <ExternalLink className="size-3.5 shrink-0" /></a>
      {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
      {r.questionStem && <p className="rounded-xl bg-wash px-3 py-2 text-xs"><span className="font-semibold">For question {r.questionId}: </span>{r.questionStem}</p>}
    </div>
  );
}

function QuestionPreview({ q, skill }: { q: NonNullable<Row['question']>; skill: string }) {
  const d = q.draft;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{skill} · {DIFFICULTY[d.difficulty]} · {d.type === 'multi' ? `Choose ${d.select}` : d.type === 'truefalse' ? 'True / false' : 'One answer'}</p>
      <RichText text={d.stem} className="font-medium" />
      <ul className="space-y-1.5">
        {d.options.map((o) => (
          <li key={o.id} className={cn('rounded-xl border px-3 py-2 text-sm', o.correct ? 'border-success/50 bg-success/[0.06]' : 'border-hairline')}>
            <span className="flex items-start gap-2"><span className="font-mono text-xs text-muted-foreground">{o.id}</span>{o.correct && <Check className="mt-0.5 size-3.5 shrink-0 text-success" />}<span className="break-words">{o.text}</span></span>
            {o.why && <span className="mt-0.5 block pl-5 text-xs text-muted-foreground">{o.why}</span>}
          </li>
        ))}
      </ul>
      <div className="rounded-xl bg-wash px-3 py-2 text-sm"><span className="font-semibold">Explanation: </span>{d.explanation}</div>
      {d.reference && <p className="text-xs text-muted-foreground">Reference: {d.reference}</p>}
    </div>
  );
}

function ExperiencePreview({ e }: { e: NonNullable<Row['experience']> }) {
  return (
    <div className="space-y-2 text-sm">
      <h3 className="font-medium">{e.level} {e.role}{e.company ? ` at ${e.company}` : ''} <span className="text-xs font-normal text-muted-foreground">· {OUTCOMES[e.outcome]}</span></h3>
      <div><p className="text-xs font-semibold text-muted-foreground">Rounds</p><ol className="list-decimal pl-5">{e.rounds.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ol></div>
      <div><p className="text-xs font-semibold text-muted-foreground">Questions</p><ul className="list-disc pl-5">{e.questions.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul></div>
      {e.tips && <p className="whitespace-pre-line break-words"><span className="font-semibold">Tips: </span>{e.tips}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- editors (send only what changed)

type Setter = (k: string, v: unknown) => void;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-1"><Label className="text-xs">{label}</Label>{children}</div>;
}

function SkillPicker({ exam, value, onChange, allowNone }: { exam?: QueueExam; value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  return (
    <Select defaultValue={value || (allowNone ? 'none' : undefined)} onValueChange={(v) => onChange(v === 'none' ? '' : v)}>
      <SelectTrigger className="w-full"><SelectValue placeholder="Skill" /></SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value="none">Whole exam</SelectItem>}
        {exam?.skills.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function ResourceEditor({ r, exam, set }: { r: NonNullable<Row['resource']>; exam?: QueueExam; set: Setter }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Title"><Input defaultValue={r.title} maxLength={140} onChange={(e) => set('title', e.target.value)} /></Field>
      <Field label="Link"><Input defaultValue={r.url} maxLength={2000} onChange={(e) => set('url', e.target.value)} /></Field>
      <Field label="Type">
        <Select defaultValue={r.resourceKind} onValueChange={(v) => set('resourceKind', v)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(RESOURCE_KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      {!r.questionId && <Field label="Skill"><SkillPicker exam={exam} value={r.skillId ?? ''} onChange={(v) => set('skillId', v || null)} allowNone /></Field>}
      <div className="sm:col-span-2"><Field label="Description"><Textarea defaultValue={r.description ?? ''} rows={2} maxLength={500} onChange={(e) => set('description', e.target.value)} /></Field></div>
    </div>
  );
}

function ExperienceEditor({ e, set }: { e: NonNullable<Row['experience']>; set: Setter }) {
  const lines = (s: string) => s.split('\n');
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label="Role"><Input defaultValue={e.role} maxLength={80} onChange={(x) => set('role', x.target.value)} /></Field>
      <Field label="Level"><Input defaultValue={e.level} maxLength={40} onChange={(x) => set('level', x.target.value)} /></Field>
      <Field label="Company (blank hides it)"><Input defaultValue={e.company ?? ''} maxLength={80} onChange={(x) => set('company', x.target.value)} /></Field>
      <div className="sm:col-span-3"><Field label="Rounds, one per line"><Textarea defaultValue={e.rounds.join('\n')} rows={3} onChange={(x) => set('rounds', lines(x.target.value))} /></Field></div>
      <div className="sm:col-span-3"><Field label="Questions, one per line"><Textarea defaultValue={e.questions.join('\n')} rows={4} onChange={(x) => set('questions', lines(x.target.value))} /></Field></div>
      <Field label="Outcome">
        <Select defaultValue={e.outcome} onValueChange={(v) => set('outcome', v)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(OUTCOMES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <div className="sm:col-span-2"><Field label="Tips"><Textarea defaultValue={e.tips ?? ''} rows={2} maxLength={3000} onChange={(x) => set('tips', x.target.value)} /></Field></div>
    </div>
  );
}

function QuestionEditor({ q, exam, set }: { q: NonNullable<Row['question']>; exam?: QueueExam; set: Setter }) {
  const d = q.draft;
  const group = useId();
  const [options, setOptions] = useState(() => d.options.map((o) => ({ text: o.text, correct: Boolean(o.correct), why: o.why ?? '' })));
  const update = (i: number, patch: Partial<(typeof options)[number]>) => {
    const next = options.map((o, j) => (patch.correct && d.type !== 'multi' ? { ...o, correct: j === i, ...(j === i ? patch : {}) } : j === i ? { ...o, ...patch } : o));
    setOptions(next);
    set('options', next);
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Skill"><SkillPicker exam={exam} value={q.skillId} onChange={(v) => set('skillId', v)} /></Field>
        <Field label="Difficulty">
          <Select defaultValue={String(d.difficulty)} onValueChange={(v) => set('difficulty', Number(v))}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(DIFFICULTY).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </div>
      <Field label="Question"><Textarea defaultValue={d.stem} rows={3} maxLength={4000} onChange={(e) => set('stem', e.target.value)} /></Field>
      {options.map((o, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-hairline p-2 sm:grid-cols-[auto_1fr_1fr] sm:items-center">
          <label className="flex items-center gap-1.5 text-xs font-medium">
            <input type={d.type === 'multi' ? 'checkbox' : 'radio'} name={group} checked={o.correct} onChange={(e) => update(i, { correct: e.target.checked })} className="size-4" aria-label={`Option ${i + 1} is correct`} />
            <span className="font-mono text-muted-foreground">{String.fromCharCode(65 + i)}</span>
          </label>
          <Input value={o.text} disabled={d.type === 'truefalse'} onChange={(e) => update(i, { text: e.target.value })} aria-label={`Option ${i + 1}`} />
          <Input value={o.why} onChange={(e) => update(i, { why: e.target.value })} aria-label={`Why option ${i + 1}`} placeholder="Why" />
        </div>
      ))}
      <Field label="Explanation"><Textarea defaultValue={d.explanation} rows={3} maxLength={4000} onChange={(e) => set('explanation', e.target.value)} /></Field>
      <Field label="Reference"><Input defaultValue={d.reference ?? ''} maxLength={500} onChange={(e) => set('reference', e.target.value)} /></Field>
      <p className="text-xs text-muted-foreground">The approved question lands in the bank as a draft, so you can still change anything in the full editor before publishing.</p>
    </div>
  );
}
