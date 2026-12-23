'use client';

import { useEffect, useState } from 'react';

import { ArrowRight, BookOpenCheck, CalendarClock, ChevronDown, Gauge, Hourglass, RotateCcw, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useStartAttempt } from '@/hooks/use-start-attempt';
import { KINDS } from '@/lib/attempt-kinds';
import type { ExamConfig } from '@/lib/engine/types';
import type { RoleCounts } from '@/lib/role-levels';
import { cn } from '@/lib/utils';
import { useHubUi, type SetupKind } from '@/stores/hub-ui';
import { usePracticePrefs } from '@/stores/practice-prefs';
import { DifficultyPicker } from './difficulty-picker';
import { RolePicker, hasRoleLevels } from './role-picker';

type Setup = SetupKind | null;

export function PracticeOptions({ exam, signedIn, defaultName, hasImported, due, mistakes, autoOpen, skillCounts, roleCounts }: {
  exam: ExamConfig;
  /** reviewed-bank question counts per skill */
  skillCounts: Record<string, number>;
  /** reviewed-bank question counts per role level; the role picker shows once an exam is tagged */
  roleCounts?: RoleCounts;
  signedIn: boolean;
  defaultName: string;
  hasImported: boolean;
  due: number;
  mistakes: number;
  /** open this setup sheet on arrival (links from the study plan) */
  autoOpen?: SetupKind;
}) {
  const setup = useHubUi((s) => s.setup);
  const openSetup = useHubUi((s) => s.openSetup);
  const closeSetup = useHubUi((s) => s.closeSetup);
  const start = useStartAttempt();
  useEffect(() => { if (autoOpen) openSetup(autoOpen); }, [autoOpen, openSetup]);
  // Remembered drill and mock choices live in localStorage; load them once in the browser.
  useEffect(() => { void usePracticePrefs.persist.rehydrate(); }, []);

  const cards = [
    {
      key: 'full' as const, icon: Timer, title: KINDS.full.label, when: KINDS.full.when,
      meta: `${exam.modes.full?.items ?? exam.itemCount} questions · ${exam.modes.full?.minutes ?? exam.timeLimitMinutes} min`, accent: true,
    },
    {
      key: 'quick' as const, icon: Hourglass, title: KINDS.quick.label,
      when: `A shorter timed sitting when you only have ${exam.modes.quick?.minutes ?? 45} minutes.`,
      meta: `${exam.modes.quick?.items ?? 20} questions · ${exam.modes.quick?.minutes ?? 45} min`,
    },
    {
      key: 'practice' as const, icon: BookOpenCheck, title: KINDS.practice.label, when: KINDS.practice.when,
      meta: 'Pick topics · 5–30 questions · untimed',
    },
  ];

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-heading text-xl font-semibold tracking-[-0.02em] sm:text-2xl">Ways to practise</h2>
        <p className="text-sm text-muted-foreground">Not sure? Drills while you learn, mocks when you want a score.{!signedIn && ' No account needed.'}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {cards.filter((c) => c.key !== 'quick' || exam.modes.quick).map((c, i) => (
          <button
            key={c.key}
            type="button"
            onClick={() => openSetup(c.key)}
            style={{ '--reveal-delay': `${i * 0.05}s` } as React.CSSProperties}
            className={cn(
              'reveal glass group relative flex items-start gap-4 overflow-hidden rounded-3xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 md:flex-col md:gap-3 md:p-5',
              c.accent && 'border-primary/30',
            )}
          >
            {c.accent && <span className="absolute top-0 right-0 rounded-bl-xl bg-gradient-brand px-2.5 py-1 text-xs font-semibold text-on-brand">Exam conditions</span>}
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary-ink"><c.icon className="size-5" /></span>
            <div className="min-w-0 flex-1 md:flex md:w-full md:flex-1 md:flex-col">
              <div className="pr-20 font-heading text-base font-semibold md:pr-0">{c.title}</div>
              <p className="mt-1 text-sm text-muted-foreground">{c.when}</p>
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground md:mt-auto md:pt-4">
                <span>{c.meta}</span>
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5 group-hover:text-primary-ink" />
              </div>
            </div>
          </button>
        ))}
      </div>

      {signedIn && (
        <div className="flex flex-wrap gap-2 [&>button]:rounded-full [&>button]:border-hairline-strong [&>button]:bg-wash">
          <Button variant="outline" size="sm" disabled={start.isPending} onClick={() => start.mutate({ examId: exam.id, kind: 'adaptive' })}>
            <Gauge /> Adaptive test · {Math.min(20, exam.itemCount)} questions
          </Button>
          {due > 0 && (
            <Button variant="outline" size="sm" disabled={start.isPending} onClick={() => start.mutate({ examId: exam.id, kind: 'review' })}>
              <CalendarClock /> Daily review · {due} due
            </Button>
          )}
          {mistakes > 0 && (
            <Button variant="outline" size="sm" disabled={start.isPending} onClick={() => start.mutate({ examId: exam.id, kind: 'mistakes' })}>
              <RotateCcw /> Retry mistakes · {mistakes}
            </Button>
          )}
        </div>
      )}

      <SetupSheet guest={!signedIn} exam={exam} setup={setup} onClose={closeSetup} defaultName={defaultName} hasImported={hasImported} skillCounts={skillCounts} roleCounts={roleCounts} />
    </section>
  );
}

function SetupSheet({ guest, exam, setup, onClose, defaultName, hasImported, skillCounts, roleCounts }: {
  /** a visitor: starting opens a guest session first */
  guest: boolean; exam: ExamConfig; setup: Setup; onClose: () => void; defaultName: string; hasImported: boolean; skillCounts: Record<string, number>; roleCounts?: RoleCounts;
}) {
  const desktop = useMediaQuery('(min-width: 768px)', true);
  const start = useStartAttempt({ guest });
  const prefs = usePracticePrefs();
  const saved = prefs.drills[exam.id];
  const valid = (d?: string) => (d && exam.difficultyModes[d] ? d : exam.defaultDifficultyMode);
  const [difficulty, setDifficulty] = useState(exam.defaultDifficultyMode);
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const [domains, setDomains] = useState<number[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [count, setCount] = useState('15');
  const [instant, setInstant] = useState(true);
  const [timed, setTimed] = useState(false);
  const [pool, setPool] = useState<'bank' | 'imported' | 'all'>('bank');
  const [more, setMore] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [role, setRole] = useState<number | null>(null);
  const [askedOnly, setAskedOnly] = useState(false);
  const showRoles = hasRoleLevels(roleCounts);

  // Each time the sheet opens, start from this exam's last choices on this device.
  const [openedFor, setOpenedFor] = useState<Setup>(null);
  if (setup !== openedFor) {
    setOpenedFor(setup);
    setRole(showRoles ? prefs.role : null);
    setAskedOnly(Boolean(saved?.askedOnly) && Boolean(roleCounts?.asked));
    if (setup === 'practice' && saved) {
      setDomains(saved.domains.filter((d) => exam.domains.some((x) => x.id === d)));
      setSkills(saved.skills.filter((sk) => exam.skills.some((x) => x.id === sk)));
      setNarrow(saved.skills.length > 0);
      setCount(saved.count);
      setInstant(saved.instant);
      setTimed(saved.timed);
      setPool(hasImported ? saved.pool : 'bank');
      setDifficulty(valid(saved.difficulty));
    } else if (setup === 'full' || setup === 'quick') {
      setDifficulty(valid(prefs.mockDifficulty[exam.id]));
    }
  }

  const skillsInScope = exam.skills.filter((sk) => !domains.length || domains.includes(sk.domain));
  const available = (skills.length ? skills : skillsInScope.map((sk) => sk.id)).reduce((a, id) => a + (skillCounts[id] ?? 0), 0);
  const domainCount = (id: number) => exam.skills.filter((sk) => sk.domain === id).reduce((a, sk) => a + (skillCounts[sk.id] ?? 0), 0);
  const counts = [...new Set(['10', '15', '20', '30', String(exam.itemCount)])].sort((a, b) => Number(a) - Number(b));

  const isMock = setup === 'full' || setup === 'quick';
  const mode = isMock ? exam.modes[setup!] : null;

  function begin() {
    if (!setup) return;
    if (showRoles) prefs.setRole(role);
    const target = showRoles && role ? role : undefined;
    if (isMock) {
      prefs.saveMockDifficulty(exam.id, difficulty);
      start.mutate({ examId: exam.id, kind: setup, difficulty, candidateName: name, role: target });
    }
    else {
      prefs.saveDrill(exam.id, { domains, skills, count, instant, timed, pool, difficulty, askedOnly });
      start.mutate({
        examId: exam.id, kind: 'practice', difficulty, instant, timed, pool, role: target, askedOnly: askedOnly || undefined,
        domains: domains.length ? domains : undefined,
        skills: skills.length ? skills : undefined,
        count: count === 'all' ? 2000 : Number(count),
      });
    }
  }

  return (
    <Sheet open={setup !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={desktop ? 'right' : 'bottom'} className={cn('flex flex-col gap-0 p-0', desktop ? 'w-full sm:max-w-md' : 'max-h-[92dvh] rounded-t-3xl')}>
        <SheetHeader className="border-b p-5">
          <SheetTitle className="font-heading text-lg">{setup ? KINDS[setup].label : ''}</SheetTitle>
          <SheetDescription>
            {isMock && mode ? `${mode.items} questions · ${mode.minutes} min · scored ${exam.scale.min}–${exam.scale.max.toLocaleString()}, pass ${exam.scale.passing}` : 'Choose what to practise. Everything else is already set sensibly.'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {isMock ? (
            <>
              {showRoles && (
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Preparing for</Label>
                  <RolePicker counts={roleCounts!} value={role} onChange={setRole} />
                </div>
              )}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Difficulty</Label>
                <DifficultyPicker exam={exam} value={difficulty} onChange={setDifficulty} baseMinutes={mode?.minutes} showCertificate={setup === 'full'} />
              </div>
              {setup === 'full' && (
                <div className="space-y-1.5">
                  <Label htmlFor="candidate" className="text-sm font-semibold">Name on your certificate</Label>
                  <Input id="candidate" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Your name" className="h-11" />
                </div>
              )}
              <ul className="space-y-2 rounded-2xl bg-secondary/50 p-4 text-sm">
                <li><b>The timer starts when you begin</b> and keeps running if you leave. At zero, your answers submit themselves.</li>
                <li><b>No feedback until you submit.</b> Flag questions to come back to them.</li>
                <li><b>No partial credit.</b> Unanswered questions score zero, so answer everything.</li>
              </ul>
              <Label className="flex items-start gap-3 font-normal">
                <Checkbox checked={agree} onCheckedChange={(v) => setAgree(v === true)} className="mt-0.5" />
                <span className="text-sm text-muted-foreground">I&apos;ll take this under exam conditions and understand it&apos;s an independent practice exam, not the official one.</span>
              </Label>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <Label className="text-sm font-semibold">Topics</Label>
                  <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">{available.toLocaleString()} questions available</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Chip active={domains.length === 0} onClick={() => { setDomains([]); setSkills([]); }}>All topics</Chip>
                  {exam.domains.map((d) => (
                    <Chip
                      key={d.id}
                      active={domains.includes(d.id)}
                      onClick={() => {
                        setSkills([]);
                        setDomains((cur) => (cur.includes(d.id) ? cur.filter((x) => x !== d.id) : [...cur, d.id]));
                      }}
                    >
                      {d.name} <span className="ml-1 text-[0.7rem] opacity-70 tabular-nums">{domainCount(d.id)}</span>
                    </Chip>
                  ))}
                </div>
                <button type="button" onClick={() => { setNarrow((v) => !v); if (narrow) setSkills([]); }} className="flex items-center gap-1 text-xs font-medium text-primary-ink hover:underline">
                  {narrow ? 'Use whole topics' : 'Narrow to specific skills'} <ChevronDown className={cn('size-3.5 transition-transform', narrow && 'rotate-180')} />
                </button>
                {narrow && (
                  <div className="flex flex-wrap gap-1.5 rounded-2xl border bg-secondary/30 p-3">
                    {skillsInScope.map((sk) => (
                      <Chip
                        key={sk.id}
                        active={skills.includes(sk.id)}
                        onClick={() => setSkills((cur) => (cur.includes(sk.id) ? cur.filter((x) => x !== sk.id) : [...cur, sk.id]))}
                      >
                        {sk.name} <span className="ml-1 text-[0.7rem] opacity-70 tabular-nums">{skillCounts[sk.id] ?? 0}</span>
                      </Chip>
                    ))}
                    {skills.length === 0 && <p className="w-full text-xs text-muted-foreground">No skill picked: every skill in the chosen topics is included.</p>}
                  </div>
                )}
              </div>
              {showRoles && (
                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Preparing for</Label>
                  <RolePicker counts={roleCounts!} value={role} onChange={setRole} />
                </div>
              )}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Difficulty</Label>
                <ToggleGroup type="single" value={difficulty} onValueChange={(v) => v && setDifficulty(v)} variant="outline" className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {/* Labels wrap rather than spill out of the sheet ("Exam-realistic", "Production containers"). */}
                  {Object.entries(exam.difficultyModes).map(([key, m]) => (
                    <ToggleGroupItem key={key} value={key} className="h-auto min-h-8 min-w-0 rounded-lg px-2 py-1.5 text-center text-xs leading-tight whitespace-normal">{m.label}</ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <p className="text-xs text-muted-foreground">{exam.difficultyModes[difficulty]?.blurb}</p>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Questions</Label>
                <ToggleGroup type="single" value={count} onValueChange={(v) => v && setCount(v)} variant="outline" className="w-full">
                  {counts.map((n) => <ToggleGroupItem key={n} value={n} className="flex-1">{n}</ToggleGroupItem>)}
                  <ToggleGroupItem value="all" className="flex-1">All</ToggleGroupItem>
                </ToggleGroup>
                {count !== 'all' && Number(count) > available && available > 0 && (
                  <p className="text-xs text-muted-foreground">Only {available} questions match, so you will get all of them.</p>
                )}
              </div>
              <Label className="flex items-center justify-between gap-4 rounded-2xl border p-4 font-normal">
                <span>
                  <span className="block text-sm font-semibold">Show answers as I go</span>
                  <span className="text-xs text-muted-foreground">See the explanation after each question.</span>
                </span>
                <Switch checked={instant} onCheckedChange={setInstant} />
              </Label>
              {Boolean(roleCounts?.asked) && (
                <Label className="flex items-center justify-between gap-4 rounded-2xl border p-4 font-normal">
                  <span>
                    <span className="block text-sm font-semibold">Real interview questions only</span>
                    <span className="text-xs text-muted-foreground">Only questions reported as asked in real interviews ({roleCounts!.asked.toLocaleString()} in this bank).</span>
                  </span>
                  <Switch checked={askedOnly} onCheckedChange={setAskedOnly} />
                </Label>
              )}

              <div>
                <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
                  More options <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} />
                </button>
                {more && (
                  <div className="mt-4 space-y-5">
                    <Label className="flex items-center justify-between gap-4 rounded-2xl border p-4 font-normal">
                      <span>
                        <span className="block text-sm font-semibold">Exam pace timer</span>
                        <span className="text-xs text-muted-foreground">About {Math.round((exam.timeLimitMinutes * 60) / exam.itemCount)}s per question, like the real exam.</span>
                      </span>
                      <Switch checked={timed} onCheckedChange={setTimed} />
                    </Label>
                    {hasImported && (
                      <div className="space-y-2">
                        <Label className="text-sm font-semibold">Question pool</Label>
                        <ToggleGroup type="single" value={pool} onValueChange={(v) => v && setPool(v as typeof pool)} variant="outline" className="w-full">
                          <ToggleGroupItem value="bank" className="flex-1">Reviewed</ToggleGroupItem>
                          <ToggleGroupItem value="imported" className="flex-1">Imported</ToggleGroupItem>
                          <ToggleGroupItem value="all" className="flex-1">Both</ToggleGroupItem>
                        </ToggleGroup>
                        <p className="text-xs text-muted-foreground">Imported sets come from third parties and have lighter explanations. They never appear in scored mocks.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <SheetFooter className="border-t p-5">
          <Button variant="premium" size="xl" className="w-full" disabled={start.isPending || (isMock && !agree)} onClick={begin}>
            {start.isPending && <Spinner />}
            {isMock ? 'Begin exam' : 'Start drill'}
            {!start.isPending && <ArrowRight data-icon="inline-end" />}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-full border px-3 py-1.5 text-sm transition-colors',
        active ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary/40 hover:bg-accent/40',
      )}
    >
      {children}
    </button>
  );
}
