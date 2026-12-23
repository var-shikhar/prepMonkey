'use client';

import { useRef, useState } from 'react';
import {
  AnimatePresence, motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform,
  type MotionValue,
} from 'motion/react';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { Check, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { cn } from '@/lib/utils';

const DOMAINS = [
  { name: 'Agentic architecture', total: 14 },
  { name: 'Tool design & MCP', total: 10 },
  { name: 'Claude Code workflows', total: 11 },
  { name: 'Prompt engineering', total: 10 },
  { name: 'Context & reliability', total: 8 },
];

const OPTIONS = [
  'Raise the temperature so the model explores more answers.',
  'Send the batch through the Message Batches API overnight.',
  'Stream each response and cancel the slow ones.',
  'Split every document into single-sentence requests.',
];

const CAPTIONS = [
  { k: 'A real exam, in your browser.', d: 'The official blueprint, timer and scoring.' },
  { k: 'Every answer moves the needle.', d: 'Readiness and your predicted score update as you go.' },
  { k: 'Know exactly when to book.', d: 'Book the exam once the trend says you’re ready.' },
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
const phase = (v: number, from: number, to: number) => (v - from) / (to - from);

/**
 * The hero's product moment. On wide screens it pins briefly and plays by
 * scrolling; on phones and tablets it plays as it scrolls past. The window tips
 * up flat, an answer is picked, the navigator fills, readiness and the predicted
 * score climb. Scrolling back rewinds it.
 * Under reduced motion it's a static, finished screenshot that doesn't pin.
 */
export function ProductSequence() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionSafe();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 150, damping: 32, restDelta: 0.0005 });
  const done = useMotionValue(1);
  const p = reduce ? done : smooth;

  const rotateX = useTransform(p, [0, 0.2], [20, 0]);
  const scale = useTransform(p, [0, 0.2], [0.9, 1]);
  const ring = useTransform(p, [0.42, 0.72], [0.54, 0.78]);
  const spark = useTransform(p, [0.45, 0.75], [0, 1]);

  // Integer readouts only re-render when the number they show actually changes.
  const [v, setV] = useState(() => readouts(0));
  useMotionValueEvent(p, 'change', (x) => setV((prev) => {
    const next = readouts(x);
    return Object.keys(next).every((k) => next[k as keyof typeof next] === prev[k as keyof typeof prev]) ? prev : next;
  }));
  const r = reduce ? readouts(1) : v;

  return (
    <div ref={ref} className={cn('relative', !reduce && 'lg:h-[190vh]')}>
      <div className={cn(!reduce && 'lg:sticky lg:top-14 lg:flex lg:h-[calc(100svh-3.5rem)] lg:flex-col lg:justify-center')}>
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          {/* The caption changes only while the frame is pinned; elsewhere it would flicker past. */}
          <div className="mb-8 text-center lg:hidden"><Caption {...CAPTIONS[0]} /></div>
          <div className="relative mb-8 hidden h-[4.5rem] text-center lg:block">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={r.caption}
                initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -14, filter: 'blur(6px)' }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0"
              >
                <Caption {...CAPTIONS[r.caption]} />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="relative" style={{ perspective: '1600px' }}>
            <motion.div style={{ rotateX, scale, transformOrigin: '50% 0%' }} className="relative">
              <Window r={r} ring={ring} spark={spark} />
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Caption({ k, d }: (typeof CAPTIONS)[number]) {
  return (
    <>
      <p className="font-heading text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">{k}</p>
      <p className="mt-1 text-sm text-muted-foreground sm:text-base">{d}</p>
    </>
  );
}

function readouts(x: number) {
  const answered = Math.round(lerp(14, 41, phase(x, 0.22, 0.6)));
  const secs = Math.round(lerp(6138, 3521, phase(x, 0.22, 0.85)));
  return {
    picked: x > 0.26,
    answered,
    question: answered + 1,
    readiness: Math.round(lerp(54, 78, phase(x, 0.42, 0.72))),
    score: Math.round(lerp(688, 784, phase(x, 0.42, 0.72))),
    secs,
    caption: x < 0.38 ? 0 : x < 0.68 ? 1 : 2,
  };
}

const clock = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');

const HISTORY = [612, 655, 641, 702, 718, 744, 784];

function Window({ r, ring, spark }: { r: ReturnType<typeof readouts>; ring: MotionValue<number>; spark: MotionValue<number> }) {
  const max = Math.max(...HISTORY);
  const min = Math.min(...HISTORY) - 40;
  const y = (v: number) => 36 - ((v - min) / (max - min)) * 32;
  const points = HISTORY.map((v, i) => `${(i / (HISTORY.length - 1)) * 100},${y(v)}`).join(' ');
  // Spread the answered count over the domains in blueprint order.
  const domains = DOMAINS.map((d, i) => {
    const before = DOMAINS.slice(0, i).reduce((a, x) => a + x.total, 0);
    return { ...d, done: Math.min(d.total, Math.max(0, r.answered - before)) };
  });

  return (
    <div className="glass overflow-hidden rounded-3xl text-left backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-5 py-3 text-sm">
        <span className="font-medium">CCDV-F · Full mock</span>
        <span className="font-mono text-muted-foreground tabular-nums lg:hidden">{clock(r.secs)}</span>
      </div>

      <div className="grid md:grid-cols-[13rem_1fr] lg:grid-cols-[13.5rem_1fr_15rem]">
        <aside className="hidden border-r border-hairline p-4 md:block">
          <ul className="space-y-3">
            {domains.map((d) => (
              <li key={d.name} className="space-y-1.5">
                <div className="flex justify-between gap-2 text-xs">
                  <span className={d.done ? 'text-foreground/90' : 'text-muted-foreground'}>{d.name}</span>
                  <span className="tabular-nums text-muted-foreground">{d.done}/{d.total}</span>
                </div>
                <div className="h-[3px] rounded-full bg-hairline">
                  <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(d.done / d.total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid grid-cols-8 gap-1">
            {Array.from({ length: 48 }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'aspect-square rounded-[3px] transition-colors duration-300',
                  i < r.answered ? 'bg-primary/70' : i === r.answered ? 'bg-foreground ring-2 ring-primary/50' : 'bg-hairline',
                  (i === 4 || i === 11 || i === 27) && i < r.answered && 'bg-banana/80',
                )}
              />
            ))}
          </div>
        </aside>

        <section className="flex flex-col gap-5 p-5 sm:p-7">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Question <span className="text-foreground tabular-nums">{r.question}</span> of 53 · Agentic architecture</span>
            <span className="inline-flex items-center gap-1.5"><Flag className="size-3.5" /> Flag</span>
          </div>
          <p className="text-[0.95rem] leading-relaxed font-medium sm:text-base">
            A team must summarise 10,000 support tickets by tomorrow morning at the lowest cost. Latency per ticket doesn&apos;t matter. Which approach fits best?
          </p>
          <div className="space-y-2.5">
            {OPTIONS.map((o, i) => {
              const picked = r.picked && i === 1;
              return (
                <div
                  key={o}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm transition-all duration-300',
                    picked ? 'border-primary/60 bg-primary/[0.09]' : 'border-hairline text-muted-foreground',
                  )}
                >
                  <span className={cn('grid size-5 shrink-0 place-items-center rounded-md text-[0.65rem] font-semibold transition-colors duration-300', picked ? 'bg-primary text-primary-foreground' : 'border border-hairline-strong')}>
                    {picked ? <Check className="size-3" /> : String.fromCharCode(65 + i)}
                  </span>
                  <span className={picked ? 'text-foreground' : ''}>{o}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-auto flex items-center justify-between pt-2 text-xs">
            <span className="inline-flex items-center gap-1 text-muted-foreground"><ChevronLeft className="size-3.5" /> Previous</span>
            <span className="flex items-center gap-3 lg:hidden">
              <span className="tabular-nums text-muted-foreground">Readiness <span className="font-semibold text-foreground">{r.readiness}%</span></span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-foreground px-3 py-1.5 font-semibold text-background">Next <ChevronRight className="size-3.5" /></span>
          </div>
        </section>

        <aside className="hidden flex-col gap-4 border-l border-hairline p-5 lg:flex">
          <div>
            <div className="text-xs text-muted-foreground">Time left</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{clock(r.secs)}</div>
          </div>
          <div className="rounded-xl border border-hairline p-4">
            <div className="flex items-center gap-3">
              <div className="relative size-14">
                <svg viewBox="0 0 36 36" className="size-14 -rotate-90">
                  <circle cx="18" cy="18" r="15.5" fill="none" className="stroke-hairline" strokeWidth="3" />
                  <motion.circle cx="18" cy="18" r="15.5" fill="none" className="stroke-primary" strokeWidth="3" strokeLinecap="round" style={{ pathLength: ring }} />
                </svg>
                <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{r.readiness}%</span>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Readiness</div>
                <div className="font-heading text-base leading-tight font-semibold">{r.readiness >= 70 ? 'Likely pass' : 'Almost there'}</div>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-hairline p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-muted-foreground">Predicted score</span>
              <span className="text-[0.65rem] text-muted-foreground">pass 720</span>
            </div>
            <div className={cn('mt-1 font-heading text-3xl font-semibold tabular-nums transition-colors', r.score >= 720 && 'text-ember')}>{r.score}</div>
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="mt-3 h-10 w-full overflow-visible">
              <line x1="0" x2="100" y1={y(720)} y2={y(720)} className="stroke-hairline-strong" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
              <motion.polyline points={points} fill="none" className="stroke-primary" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ pathLength: spark }} />
            </svg>
            <div className="mt-1 text-[0.65rem] text-muted-foreground">Last 7 mocks</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
