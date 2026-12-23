'use client';

// Duolingo-style "lesson complete" moment, shown once right after an attempt is finished
// (the player sends learners to /attempt/<id>/result?done=1). Animated counters for XP,
// accuracy, the streak and today's goal, the monkey reacting, then on to the detailed results.

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { Flame, Target, Zap } from 'lucide-react';
import { MascotMood, type Mood } from '@/components/brand/mascot-mood';
import { Button } from '@/components/ui/button';
import type { BadgeDef } from '@/lib/badges';
import { playCue } from '@/lib/sound';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { cn } from '@/lib/utils';

export interface SessionStats {
  title: string;
  mood: Mood;
  xp: number;
  percent: number;
  correct: number;
  total: number;
  streak: number;
  streakNote: string;
  goal: { done: number; target: number };
  badges: BadgeDef[];
}

// Fixed confetti pieces (no randomness during render, so server and browser agree).
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 0.08,
  drift: ((i * 53) % 60) - 30,
  spin: (i % 2 ? 1 : -1) * (180 + ((i * 29) % 300)),
  color: ['var(--primary)', 'var(--banana)', 'var(--success)', '#7cc4f2'][i % 4],
  w: i % 3 === 0 ? 10 : 7,
}));

function CountUp({ to, suffix = '', delay = 0 }: { to: number; suffix?: string; delay?: number }) {
  const reduce = useReducedMotionSafe();
  const value = useMotionValue(reduce ? to : 0);
  const text = useTransform(value, (v) => `${Math.round(v).toLocaleString()}${suffix}`);
  useEffect(() => {
    if (reduce) { value.set(to); return; }
    const c = animate(value, to, { duration: 0.9, delay, ease: 'easeOut' });
    return () => c.stop();
  }, [to, delay, reduce, value]);
  return <motion.span>{text}</motion.span>;
}

export function SessionComplete({ stats }: { stats: SessionStats }) {
  const router = useRouter();
  const pathname = usePathname();
  const reduce = useReducedMotionSafe();
  const [open, setOpen] = useState(true);
  const goalDone = stats.goal.done >= stats.goal.target;
  // Reaching the daily goal or earning a badge is worth a celebration whatever the score.
  const celebrate = stats.mood === 'celebrate' || goalDone || stats.badges.length > 0;
  const mood: Mood = celebrate ? 'celebrate' : stats.mood;

  useEffect(() => { playCue('complete'); }, []);

  function close() {
    setOpen(false);
    // Drop ?done=1 so a refresh shows the results straight away.
    router.replace(pathname, { scroll: false });
  }

  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="session-title" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-background/92 p-4 backdrop-blur-md">
      {celebrate && !reduce && (
        <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
          {CONFETTI.map((c, i) => (
            <motion.span
              key={i}
              className="absolute top-0 block rounded-[2px]"
              style={{ left: `${c.left}%`, width: c.w, height: c.w * 0.6, background: c.color }}
              initial={{ y: -40, x: 0, rotate: 0, opacity: 1 }}
              animate={{ y: '105vh', x: c.drift, rotate: c.spin, opacity: [1, 1, 0.8] }}
              transition={{ duration: 2.6, delay: c.delay, ease: 'easeIn' }}
            />
          ))}
        </div>
      )}

      <motion.div
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        className="relative w-full max-w-md text-center"
      >
        <MascotMood mood={mood} className="mx-auto size-32" />
        <h1 id="session-title" className="mt-3 font-heading text-3xl font-semibold tracking-[-0.03em]">{stats.title}</h1>
        <p className="mt-1 text-muted-foreground">{stats.correct} of {stats.total} correct</p>

        <dl className="mt-6 grid grid-cols-3 gap-2.5">
          <Tile icon={<Zap className="size-4" />} label="XP earned" tone="bg-banana/20 text-cocoa dark:text-banana" delay={0.1}>
            +<CountUp to={stats.xp} delay={0.25} />
          </Tile>
          <Tile icon={<Target className="size-4" />} label="Accuracy" tone="bg-success/15 text-success" delay={0.2}>
            <CountUp to={stats.percent} suffix="%" delay={0.35} />
          </Tile>
          <Tile icon={<Flame className="size-4" />} label="Day streak" tone="bg-primary/12 text-primary-ink" delay={0.3}>
            <CountUp to={stats.streak} delay={0.45} />
          </Tile>
        </dl>
        <p className="mt-2 text-sm text-muted-foreground">{stats.streakNote}</p>

        <div className="mt-5 rounded-2xl border bg-card p-4 text-left">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">{goalDone ? 'Daily goal complete! 🎯' : 'Today’s goal'}</span>
            <span className="text-muted-foreground tabular-nums">{Math.min(stats.goal.done, stats.goal.target)} / {stats.goal.target} questions</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-wash">
            <motion.div
              className={cn('h-full rounded-full', goalDone ? 'bg-success' : 'bg-gradient-brand')}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${Math.min(100, (100 * stats.goal.done) / Math.max(1, stats.goal.target))}%` }}
              transition={{ duration: 0.9, delay: 0.5, ease: 'easeOut' }}
            />
          </div>
        </div>

        {stats.badges.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="font-medium">New badge{stats.badges.length > 1 ? 's' : ''}:</span>
            {stats.badges.map((b) => (
              <span key={b.id} className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1"><span aria-hidden>{b.emoji}</span>{b.name}</span>
            ))}
          </div>
        )}

        <Button variant="premium" size="xl" className="mt-6 w-full" onClick={close} autoFocus>See my results</Button>
      </motion.div>
    </div>
  );
}

function Tile({ icon, label, tone, delay, children }: { icon: React.ReactNode; label: string; tone: string; delay: number; children: React.ReactNode }) {
  const reduce = useReducedMotionSafe();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      className="rounded-2xl border bg-card px-2 py-3"
    >
      <dt className={cn('mx-auto mb-1.5 grid size-7 place-items-center rounded-full', tone)}>{icon}</dt>
      <dd className="font-heading text-2xl font-semibold tabular-nums">{children}</dd>
      <dd className="text-xs text-muted-foreground">{label}</dd>
    </motion.div>
  );
}
