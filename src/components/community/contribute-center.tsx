'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, FileQuestion, Link2, MessagesSquare, Minus, Plus, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { InterviewOutcome, ResourceKind } from '@/db/schema';
import { api, ApiError } from '@/lib/api';
import { OUTCOMES, RESOURCE_KINDS, type ContributionKind } from '@/lib/resources';
import { cn } from '@/lib/utils';
import { MyContributions, type MyContributionRow } from './my-contributions';

export interface ContributeExam {
  id: string;
  code: string;
  title: string;
  skills: { id: string; name: string }[];
  levels: Record<string, string>;
}

export interface ContributeProps {
  exams: ContributeExam[];
  initial: { tab: ContributionKind | 'mine'; examId: string; skillId: string | null; question: { id: string; preview: string } | null };
  mine: MyContributionRow[];
}

const MINE_KEY = ['contributions', 'mine'] as const;
const LEVELS = ['Intern', 'Fresher', 'Junior', 'Mid-level', 'Senior', 'Staff / Lead', 'Manager'];

function errorText(err: unknown) {
  if (err instanceof ApiError && Array.isArray(err.data?.issues) && err.data.issues.length) {
    const first = err.data.issues[0] as { message?: string; path?: (string | number)[] };
    return first.message && first.message !== 'Invalid input' ? first.message : `Check the ${String(first.path?.[0] ?? 'form')} field.`;
  }
  return err instanceof Error ? err.message : 'Could not send that. Please try again.';
}

/** One page for every kind of contribution, plus the learner's own submissions and their status. */
export function ContributeCenter({ exams, initial, mine }: ContributeProps) {
  const queryClient = useQueryClient();
  const { data = mine } = useQuery({ queryKey: MINE_KEY, queryFn: () => api.get<MyContributionRow[]>('/api/contributions'), initialData: mine });
  const [tab, setTab] = useState<string>(initial.tab);
  const [examId, setExamId] = useState(initial.examId);
  const exam = exams.find((e) => e.id === examId) ?? exams[0]!;
  const done = () => { queryClient.invalidateQueries({ queryKey: MINE_KEY }); setTab('mine'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const pending = data.filter((d) => d.status === 'pending').length;

  const examPicker = (
    <div className="space-y-1.5">
      <Label htmlFor="c-exam">Exam or topic</Label>
      <Select value={exam.id} onValueChange={setExamId} disabled={Boolean(initial.question)}>
        <SelectTrigger id="c-exam" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{exams.map((e) => <SelectItem key={e.id} value={e.id}>{e.title}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-5">
      <TabsList className="grid w-full grid-cols-2 gap-0.5 group-data-horizontal/tabs:h-auto sm:inline-flex sm:w-auto sm:group-data-horizontal/tabs:h-8">
        <TabsTrigger value="resource" className="px-3"><Link2 /> Resource</TabsTrigger>
        <TabsTrigger value="question" className="px-3"><FileQuestion /> Question</TabsTrigger>
        <TabsTrigger value="experience" className="px-3"><MessagesSquare /> Interview</TabsTrigger>
        <TabsTrigger value="mine" className="px-3">Mine{data.length > 0 && <span className="ml-1 text-muted-foreground tabular-nums">{pending ? `${pending} in review` : data.length}</span>}</TabsTrigger>
      </TabsList>

      <TabsContent value="resource">
        <Panel title="Share a resource" blurb="A guide, video, course or cheat sheet that helped you understand something. Free and publicly reachable links work best.">
          <ResourceForm key={exam.id} exam={exam} examPicker={examPicker} initialSkill={initial.examId === exam.id ? initial.skillId : null} question={initial.question} onDone={done} />
        </Panel>
      </TabsContent>
      <TabsContent value="question">
        <Panel title="Write a question" blurb="Our authors review it, polish it if needed, and add it to the bank. Explain why every option is right or wrong; that is what makes a question teach.">
          <QuestionForm key={exam.id} exam={exam} examPicker={examPicker} initialSkill={initial.examId === exam.id ? initial.skillId : null} onDone={done} />
        </Panel>
      </TabsContent>
      <TabsContent value="experience">
        <Panel title="Describe an interview" blurb="What the rounds were, what they asked and what you would tell your past self. Leave out anything confidential.">
          <ExperienceForm key={exam.id} exam={exam} examPicker={examPicker} onDone={done} />
        </Panel>
      </TabsContent>
      <TabsContent value="mine">
        <MyContributions rows={data} exams={exams} onNew={() => setTab('resource')} />
      </TabsContent>
    </Tabs>
  );
}

function Panel({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <h2 className="font-semibold">{title}</h2>
      <p className="mb-5 text-sm text-muted-foreground">{blurb}</p>
      {children}
    </section>
  );
}

function Anonymous({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <Checkbox checked={value} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <span>Don&apos;t show my name <span className="block text-xs text-muted-foreground">If approved it is credited to &ldquo;a community member&rdquo;. Otherwise we show your first name and last initial.</span></span>
    </label>
  );
}

function useSubmit(onDone: () => void) {
  const [problems, setProblems] = useState<string[]>([]);
  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<{ warnings?: string[] }>('/api/contributions', body),
    onMutate: () => setProblems([]),
    onSuccess: () => { toast.success('Thanks! It is in the review queue; you can follow it under Mine.'); onDone(); },
    onError: (err) => {
      const errors = err instanceof ApiError && Array.isArray(err.data?.errors) ? (err.data.errors as string[]) : [];
      if (errors.length) setProblems(errors);
      toast.error(errorText(err));
    },
  });
  return { mutation, problems };
}

function Problems({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/[0.06] px-4 py-3 text-sm">
      <p className="flex items-center gap-1.5 font-medium text-destructive"><CircleAlert className="size-4" /> Please fix these first</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}

function SkillSelect({ exam, value, onChange, optional }: { exam: ContributeExam; value: string; onChange: (v: string) => void; optional?: boolean }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="c-skill">Skill</Label>
      <Select value={value || (optional ? 'all' : undefined)} onValueChange={(v) => onChange(v === 'all' ? '' : v)}>
        <SelectTrigger id="c-skill" className="w-full"><SelectValue placeholder="Choose a skill" /></SelectTrigger>
        <SelectContent>
          {optional && <SelectItem value="all">The whole exam</SelectItem>}
          {exam.skills.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

// ---------------------------------------------------------------- resource

function ResourceForm({ exam, examPicker, initialSkill, question, onDone }: {
  exam: ContributeExam; examPicker: React.ReactNode; initialSkill: string | null; question: ContributeProps['initial']['question']; onDone: () => void;
}) {
  const [skillId, setSkillId] = useState(initialSkill ?? '');
  const [kind, setKind] = useState<ResourceKind>('article');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const { mutation } = useSubmit(() => { setTitle(''); setUrl(''); setDescription(''); onDone(); });
  const valid = title.trim().length >= 3 && /^https?:\/\/\S+\.\S+/i.test(url.trim());

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) mutation.mutate({ kind: 'resource', examId: exam.id, questionId: question?.id ?? null, skillId: question ? null : skillId || null, resourceKind: kind, title, url, description, anonymous });
      }}
    >
      {question ? (
        <div className="rounded-2xl border border-hairline bg-wash px-4 py-3 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">For this {exam.code} question</p>
          <p className="mt-0.5 line-clamp-3">{question.preview}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">{examPicker}<SkillSelect exam={exam} value={skillId} onChange={setSkillId} optional /></div>
      )}
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="r-kind">Type</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as ResourceKind)}>
            <SelectTrigger id="r-kind" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(RESOURCE_KINDS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-url">Link</Label>
          <Input id="r-url" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2000} placeholder="https://" autoComplete="off" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="r-title">Title</Label>
        <Input id="r-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. Tasks, microtasks, queues and schedules" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="r-desc">Why is it worth reading? <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Textarea id="r-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} placeholder="One or two lines for other learners" />
      </div>
      <Anonymous value={anonymous} onChange={setAnonymous} />
      <Button type="submit" disabled={!valid || mutation.isPending} className="w-full sm:w-auto">{mutation.isPending ? <Spinner /> : <Send />} Send for review</Button>
    </form>
  );
}

// ---------------------------------------------------------------- question

type QType = 'single' | 'multi' | 'truefalse';
interface Opt { text: string; correct: boolean; why: string }
const blank = (n: number): Opt[] => Array.from({ length: n }, () => ({ text: '', correct: false, why: '' }));
const SIZE: Record<QType, number> = { single: 4, multi: 5, truefalse: 2 };

function QuestionForm({ exam, examPicker, initialSkill, onDone }: { exam: ContributeExam; examPicker: React.ReactNode; initialSkill: string | null; onDone: () => void }) {
  const [skillId, setSkillId] = useState(initialSkill ?? '');
  const [type, setType] = useState<QType>('single');
  const [difficulty, setDifficulty] = useState('2');
  const [stem, setStem] = useState('');
  const [options, setOptions] = useState<Opt[]>(blank(4));
  const [explanation, setExplanation] = useState('');
  const [reference, setReference] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const { mutation, problems } = useSubmit(() => { setStem(''); setOptions(blank(SIZE[type])); setExplanation(''); setReference(''); onDone(); });

  const changeType = (t: QType) => {
    setType(t);
    setOptions((prev) => {
      // Leaving true/false clears its fixed labels; everything else the learner typed is kept.
      let next = prev.map((o) => ({ ...o, text: type === 'truefalse' ? '' : o.text }));
      const size = t === 'multi' ? Math.min(6, Math.max(5, next.length)) : SIZE[t];
      next = next.slice(0, size);
      while (next.length < size) next.push(...blank(1));
      if (t === 'truefalse') { next[0]!.text = 'True'; next[1]!.text = 'False'; }
      if (t !== 'multi') { const first = next.findIndex((o) => o.correct); next = next.map((o, i) => ({ ...o, correct: i === first })); }
      return next;
    });
  };
  const setOpt = (i: number, patch: Partial<Opt>) => setOptions((prev) => prev.map((o, j) => {
    if (patch.correct && type !== 'multi') return { ...o, correct: j === i, ...(j === i ? patch : {}) };
    return j === i ? { ...o, ...patch } : o;
  }));
  const correct = options.filter((o) => o.correct).length;
  const ready = skillId && stem.trim().length >= 20 && explanation.trim().length >= 20 && options.every((o) => o.text.trim()) && (type === 'multi' ? correct >= 2 : correct === 1);
  const levels = Object.keys(exam.levels).length ? exam.levels : { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Expert' };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) mutation.mutate({ kind: 'question', examId: exam.id, skillId, type, difficulty: Number(difficulty), stem, options, explanation, reference, anonymous });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">{examPicker}<SkillSelect exam={exam} value={skillId} onChange={setSkillId} /></div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label>Format</Label>
          <ToggleGroup type="single" variant="outline" value={type} onValueChange={(v) => v && changeType(v as QType)} className="flex-wrap">
            <ToggleGroupItem value="single" className="px-3">One answer</ToggleGroupItem>
            <ToggleGroupItem value="multi" className="px-3">Several answers</ToggleGroupItem>
            <ToggleGroupItem value="truefalse" className="px-3">True / false</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="w-40 space-y-1.5">
          <Label htmlFor="q-diff">Difficulty</Label>
          <Select value={difficulty} onValueChange={setDifficulty}>
            <SelectTrigger id="q-diff" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(levels).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-stem">Question</Label>
        <Textarea id="q-stem" value={stem} onChange={(e) => setStem(e.target.value)} maxLength={4000} rows={4} placeholder={type === 'multi' ? 'Which two statements about … are true? (Choose two.)' : 'Ask one clear thing. Code goes in ``` fences.'} />
        {type === 'multi' && <p className="text-xs text-muted-foreground">Say how many to pick, e.g. &ldquo;(Choose two.)&rdquo;, and mark at least two correct. Use 5 or 6 options.</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Options <span className="font-normal text-muted-foreground">· tick the correct {type === 'multi' ? 'ones' : 'one'} and say why each is right or wrong</span></legend>
        {options.map((o, i) => (
          <div key={i} className={cn('space-y-2 rounded-2xl border p-3', o.correct ? 'border-success/50 bg-success/[0.05]' : 'border-hairline')}>
            <div className="flex items-center gap-2">
              <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium">
                <input
                  type={type === 'multi' ? 'checkbox' : 'radio'}
                  name="q-correct"
                  checked={o.correct}
                  onChange={(e) => setOpt(i, { correct: e.target.checked })}
                  className="size-4 accent-[var(--success)]"
                  aria-label={`Option ${i + 1} is correct`}
                />
                <span className="w-4 font-mono text-muted-foreground">{String.fromCharCode(65 + i)}</span>
              </label>
              {type === 'truefalse' ? (
                <span className="text-sm font-medium">{o.text}</span>
              ) : (
                <Input value={o.text} onChange={(e) => setOpt(i, { text: e.target.value })} maxLength={1000} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} className="min-w-0 flex-1" />
              )}
            </div>
            <Input value={o.why} onChange={(e) => setOpt(i, { why: e.target.value })} maxLength={1000} placeholder={o.correct ? 'Why this is right' : 'Why this is wrong'} aria-label={`Why option ${i + 1} is ${o.correct ? 'right' : 'wrong'}`} className="text-sm" />
          </div>
        ))}
        {type === 'multi' && (
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={options.length >= 6} onClick={() => setOptions((p) => [...p, ...blank(1)])}><Plus /> Add option</Button>
            <Button type="button" variant="ghost" size="sm" disabled={options.length <= 5} onClick={() => setOptions((p) => p.slice(0, -1))}><Minus /> Remove last</Button>
          </div>
        )}
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="q-expl">Explanation</Label>
        <Textarea id="q-expl" value={explanation} onChange={(e) => setExplanation(e.target.value)} maxLength={4000} rows={3} placeholder="Teach the idea behind the answer. Options are shuffled, so don't refer to letters." />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="q-ref">Reference <span className="font-normal text-muted-foreground">(optional)</span></Label>
        <Input id="q-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={500} placeholder="A docs link or the source you checked it against" />
      </div>
      <Problems items={problems} />
      <Anonymous value={anonymous} onChange={setAnonymous} />
      <Button type="submit" disabled={!ready || mutation.isPending} className="w-full sm:w-auto">{mutation.isPending ? <Spinner /> : <Send />} Send for review</Button>
    </form>
  );
}

// ---------------------------------------------------------------- interview experience

function ExperienceForm({ exam, examPicker, onDone }: { exam: ContributeExam; examPicker: React.ReactNode; onDone: () => void }) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [level, setLevel] = useState('Mid-level');
  const [rounds, setRounds] = useState('');
  const [questions, setQuestions] = useState('');
  const [outcome, setOutcome] = useState<InterviewOutcome>('unknown');
  const [tips, setTips] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const { mutation } = useSubmit(() => { setCompany(''); setRole(''); setRounds(''); setQuestions(''); setTips(''); onDone(); });
  const toLines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
  const ready = role.trim().length >= 2 && toLines(rounds).length > 0 && toLines(questions).length > 0;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) mutation.mutate({ kind: 'experience', examId: exam.id, company, role, level, rounds: toLines(rounds), questions: toLines(questions), outcome, tips, anonymous });
      }}
    >
      {examPicker}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="x-role">Role</Label>
          <Input id="x-role" value={role} onChange={(e) => setRole(e.target.value)} maxLength={80} placeholder="e.g. Frontend engineer" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="x-level">Level</Label>
          <Select value={level} onValueChange={setLevel}>
            <SelectTrigger id="x-level" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="x-company">Company <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="x-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={80} placeholder="Leave blank to keep it private" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="x-rounds">Rounds <span className="font-normal text-muted-foreground">· one per line</span></Label>
        <Textarea id="x-rounds" value={rounds} onChange={(e) => setRounds(e.target.value)} rows={3} placeholder={'Recruiter call, 20 min\nTechnical screen: closures and the event loop, 45 min\nOnsite: build an autocomplete widget'} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="x-questions">Questions they asked <span className="font-normal text-muted-foreground">· one per line</span></Label>
        <Textarea id="x-questions" value={questions} onChange={(e) => setQuestions(e.target.value)} rows={4} placeholder={'What is the output of this setTimeout / Promise snippet?\nImplement debounce with a leading option'} />
      </div>
      <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="x-outcome">Outcome</Label>
          <Select value={outcome} onValueChange={(v) => setOutcome(v as InterviewOutcome)}>
            <SelectTrigger id="x-outcome" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(OUTCOMES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="x-tips">Tips for others <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Textarea id="x-tips" value={tips} onChange={(e) => setTips(e.target.value)} maxLength={3000} rows={2} placeholder="What would you do differently?" />
        </div>
      </div>
      <Anonymous value={anonymous} onChange={setAnonymous} />
      <p className="text-xs text-muted-foreground">Please don&apos;t share anything covered by an NDA, or names of interviewers. We may trim details before publishing.</p>
      <Button type="submit" disabled={!ready || mutation.isPending} className="w-full sm:w-auto">{mutation.isPending ? <Spinner /> : <Send />} Send for review</Button>
    </form>
  );
}

/** Shown instead of the forms to visitors and guests. */
export function ContributeSignUp({ next, guest }: { next: string; guest: boolean }) {
  return (
    <section className="glass flex flex-col items-start gap-4 rounded-3xl border-primary/25 p-6 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-lg font-semibold">{guest ? 'Create a free account to contribute' : 'Sign in to contribute'}</h2>
        <p className="text-sm text-muted-foreground">Contributions are credited to you by name (or anonymously if you prefer), so we need an account to send them from. {guest ? 'Your guest progress comes with you.' : ''}</p>
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        <Button asChild variant="premium" className="flex-1 sm:flex-none"><Link href={`/sign-up?next=${encodeURIComponent(next)}`}>Create account</Link></Button>
        {!guest && <Button asChild variant="outline" className="flex-1 sm:flex-none"><Link href={`/sign-in?next=${encodeURIComponent(next)}`}>Sign in</Link></Button>}
      </div>
    </section>
  );
}
