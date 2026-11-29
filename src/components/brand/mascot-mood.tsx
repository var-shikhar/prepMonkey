'use client';

// The PrepMonkey monkey with feelings. Same head as MascotMark (one geometry, one viewBox);
// only the expression and a little body language change with the mood:
//   happy      crescent eyes, wide smile, a small hop
//   celebrate  happy face, open grin, a bigger bounce, the spark flares
//   oops       round worried eyes, sympathetic brows, a small wobble (after a wrong answer)
//   worried    raised inner brows, a frown and a sweat drop (streak at risk)
//   sleepy     closed eyes and drifting z's (nothing done today)
//   thinking   the brand look: focused eyes, one brow up
// Motion respects reduced-motion settings; nothing here depends on randomness, so server and
// browser render the same markup.

import { useId } from 'react';
import { motion, type TargetAndTransition } from 'motion/react';
import { FACE, GOLD, INK, MARK_GEOMETRY, MARK_VIEWBOX, MarkDefs, MarkHead } from '@/components/brand/mascot';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { cn } from '@/lib/utils';

export type Mood = 'happy' | 'celebrate' | 'oops' | 'worried' | 'sleepy' | 'thinking';

const BODY: Record<Mood, TargetAndTransition> = {
  happy: { y: [0, -3, 0], transition: { duration: 0.5, ease: 'easeOut' } },
  celebrate: { y: [0, -7, 0, -4, 0], rotate: [0, -6, 6, -3, 0], transition: { duration: 1.1, ease: 'easeOut' } },
  oops: { rotate: [0, -5, 4, -2, 0], transition: { duration: 0.7, ease: 'easeInOut' } },
  worried: { x: [0, -1, 1, -1, 0], transition: { duration: 0.5, repeat: Infinity, repeatDelay: 2.2 } },
  sleepy: { rotate: [0, 4, 0], transition: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' } },
  thinking: { rotate: 0 },
};

const LABEL: Record<Mood, string> = {
  happy: 'The PrepMonkey monkey, smiling',
  celebrate: 'The PrepMonkey monkey, celebrating',
  oops: 'The PrepMonkey monkey, encouraging you',
  worried: 'The PrepMonkey monkey, looking worried',
  sleepy: 'The PrepMonkey monkey, asleep',
  thinking: 'The PrepMonkey monkey, thinking',
};

export function MascotMood({ mood, className, decorative = true }: { mood: Mood; className?: string; decorative?: boolean }) {
  const id = useId().replace(/:/g, '');
  const reduce = useReducedMotionSafe();
  const g = MARK_GEOMETRY;
  const [left, right] = g.sockets;
  const joyful = mood === 'happy' || mood === 'celebrate';

  return (
    <motion.svg
      viewBox={MARK_VIEWBOX}
      className={cn('size-14 overflow-visible', className)}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : LABEL[mood]}
      // Re-run the body language whenever the mood changes.
      key={mood}
      initial={reduce ? false : { y: 0, rotate: 0, x: 0 }}
      animate={reduce ? undefined : BODY[mood]}
      style={{ transformOrigin: '50% 80%' }}
    >
      <defs><MarkDefs id={id} /></defs>

      {/* The idea spark: flares when celebrating, dims when sleepy. */}
      {mood !== 'sleepy' && (
        <>
          <motion.circle
            cx={g.spark.cx} cy={g.spark.cy} r="8" fill={`url(#${id}-glow)`}
            animate={reduce ? undefined : mood === 'celebrate' ? { scale: [1, 1.9, 1.3], opacity: [0.8, 1, 0.9] } : { scale: 1 }}
            transition={{ duration: 0.9 }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
          <motion.path
            d={g.spark.d} fill={GOLD}
            animate={reduce ? undefined : mood === 'celebrate' ? { rotate: [0, 90, 180], scale: [1, 1.4, 1.1] } : { rotate: 0 }}
            transition={{ duration: 0.9 }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        </>
      )}

      <MarkHead id={id} />

      {/* Eyes */}
      <g stroke={INK} strokeLinecap="round" fill="none">
        {joyful && (
          // Upturned crescents: ^ ^
          <>
            <path d={`M${left.cx - 3.6} ${left.cy + 1.2}q3.6-4.4 7.2 0`} strokeWidth="1.9" />
            <path d={`M${right.cx - 3.6} ${right.cy + 1.2}q3.6-4.4 7.2 0`} strokeWidth="1.9" />
          </>
        )}
        {mood === 'sleepy' && (
          <>
            <path d={`M${left.cx - 3.4} ${left.cy + 1}q3.4 2.6 6.8 0`} strokeWidth="1.7" />
            <path d={`M${right.cx - 3.4} ${right.cy + 1}q3.4 2.6 6.8 0`} strokeWidth="1.7" />
          </>
        )}
      </g>
      {(mood === 'oops' || mood === 'worried') && g.sockets.map((c) => (
        <g key={c.cx}>
          <circle cx={c.cx} cy={c.cy + 0.6} r="3.1" fill={INK} />
          <circle cx={c.cx + 1} cy={c.cy - 0.5} r="1" fill={FACE} />
        </g>
      ))}
      {mood === 'thinking' && g.sockets.map((c, i) => (
        <g key={c.cx} clipPath={`url(#${id}-socket-${i})`}>
          <ellipse cx={c.cx} {...g.pupil} fill={INK} />
          <circle cx={c.cx + 0.95} cy={26.9} r="0.8" fill={FACE} />
          <rect x={c.cx - 5} y={20} width="10" height="5.3" fill={FACE} />
        </g>
      ))}

      {/* Brows */}
      <g stroke={INK} strokeWidth="1.5" strokeLinecap="round" fill="none">
        {joyful && (
          <>
            <path d="M20.6 18.4c1.9-1.2 4.5-1.3 6.6-.3" />
            <path d="M37 18.1c2.1-1 4.7-.9 6.6.3" />
          </>
        )}
        {(mood === 'oops' || mood === 'worried') && (
          // Inner ends raised: sympathy, or worry.
          <>
            <path d={mood === 'worried' ? 'M20.4 20.6c2.4-.3 4.6-1.4 6.5-3.3' : 'M20.6 20.2c2.2-.2 4.3-1 6.2-2.6'} />
            <path d={mood === 'worried' ? 'M37.1 17.3c1.9 1.9 4.1 3 6.5 3.3' : 'M37.2 17.6c1.9 1.6 4 2.4 6.2 2.6'} />
          </>
        )}
        {mood === 'thinking' && (
          <>
            <path d={g.browLeft} />
            <path d={g.browRight} />
          </>
        )}
      </g>

      {/* Mouth */}
      <g stroke={INK} strokeLinecap="round" fill="none">
        {mood === 'happy' && <path d="M27.4 42.2c2.9 2.9 6.3 2.9 9.2 0" strokeWidth="1.7" />}
        {mood === 'celebrate' && <path d="M27 41.4c.4 4.6 9.6 4.6 10 0Z" fill={INK} strokeWidth="1.2" />}
        {mood === 'oops' && <path d="M29 44.2c1.9-1.3 4.1-1.3 6 0" strokeWidth="1.6" />}
        {mood === 'worried' && <path d="M28.6 45c1.3-1.6 2.4-1.6 3.4-.4s2.1 1.2 3.4-.4" strokeWidth="1.5" />}
        {mood === 'sleepy' && <ellipse cx="32" cy="43.6" rx="1.6" ry="1.2" fill={INK} stroke="none" />}
        {mood === 'thinking' && (
          <>
            <path d={g.smile} strokeWidth="1.6" />
            <path d={g.dimple} strokeWidth="1.2" />
          </>
        )}
      </g>

      {/* Extras */}
      {mood === 'worried' && (
        <motion.path
          d="M51.5 14.5c1.4 2.2 2.2 3.6 2.2 4.7a2.2 2.2 0 0 1-4.4 0c0-1.1.8-2.5 2.2-4.7Z"
          fill="#7cc4f2"
          animate={reduce ? undefined : { y: [0, 3, 0], opacity: [1, 1, 0.6] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
      )}
      {mood === 'sleepy' && [0, 1, 2].map((i) => (
        <motion.text
          key={i} x={48 + i * 4} y={12 - i * 5} fontSize={5 + i * 1.5} fontWeight="700" fill={INK} opacity="0.7"
          animate={reduce ? undefined : { y: [12 - i * 5, 8 - i * 5], opacity: [0, 0.7, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.6 }}
        >z</motion.text>
      ))}
      {joyful && (
        // Rosy cheeks.
        <>
          <ellipse cx="19.5" cy="35" rx="2.6" ry="1.6" fill="#f08a6b" opacity="0.55" />
          <ellipse cx="44.5" cy="35" rx="2.6" ry="1.6" fill="#f08a6b" opacity="0.55" />
        </>
      )}
    </motion.svg>
  );
}

/** The monkey with a speech bubble, for short reactions and nudges. */
export function MascotSays({ mood, children, className, size = 'md' }: { mood: Mood; children: React.ReactNode; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <div className={cn('flex items-end gap-2.5', className)}>
      <MascotMood mood={mood} className={cn('shrink-0', size === 'sm' ? 'size-10' : size === 'lg' ? 'size-24' : 'size-14')} />
      <div className="relative min-w-0 rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2 text-sm font-medium shadow-sm">
        {children}
      </div>
    </div>
  );
}
