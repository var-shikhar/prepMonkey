'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import type { BadgeDef } from '@/lib/badges';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';

// A ring of sparks around each new badge. Fixed angles and distances, so the server and
// browser render the same thing (no Math.random during render).
const SPARKS = Array.from({ length: 10 }, (_, i) => ({
  angle: (i / 10) * Math.PI * 2 + (i % 2 ? 0.2 : 0),
  distance: i % 2 ? 34 : 46,
  hue: ['var(--primary)', 'var(--banana)', 'var(--success)'][i % 3],
  size: i % 3 === 0 ? 7 : 5,
}));

function BadgeBurst({ badge, delay, reduced }: { badge: BadgeDef; delay: number; reduced: boolean }) {
  return (
    <motion.div
      className="relative flex flex-col items-center gap-2 text-center"
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -12 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={reduced ? { duration: 0.2, delay } : { type: 'spring', stiffness: 260, damping: 14, delay }}
    >
      <div className="relative grid size-20 place-items-center">
        {!reduced && SPARKS.map((s, i) => (
          <motion.span
            key={i}
            aria-hidden
            className="absolute rounded-full"
            style={{ width: s.size, height: s.size, background: s.hue }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{ x: Math.cos(s.angle) * s.distance, y: Math.sin(s.angle) * s.distance, opacity: [0, 1, 0], scale: [0.4, 1, 0.6] }}
            transition={{ duration: 0.9, ease: 'easeOut', delay: delay + 0.12 }}
          />
        ))}
        {!reduced && (
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full border-2 border-primary/50"
            initial={{ scale: 0.6, opacity: 0.8 }}
            animate={{ scale: 1.5, opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut', delay: delay + 0.05 }}
          />
        )}
        <span className="grid size-16 place-items-center rounded-full border border-hairline-strong bg-gradient-to-b from-banana/40 to-background text-3xl shadow-lg" aria-hidden>
          {badge.emoji}
        </span>
      </div>
      <div>
        <div className="text-sm font-semibold">{badge.name}</div>
        <div className="max-w-40 text-xs text-muted-foreground">{badge.description}</div>
      </div>
    </motion.div>
  );
}

/** "New badge unlocked!" with a small celebration for each badge. */
export function BadgeCelebration({ badges, compact }: { badges: BadgeDef[]; compact?: boolean }) {
  const reduced = useReducedMotionSafe();
  if (!badges.length) return null;
  return (
    <section
      aria-live="polite"
      className={compact ? 'rounded-2xl border border-banana/50 bg-banana/10 p-4' : 'glass rounded-3xl border-banana/50 bg-banana/10 p-5 sm:p-6'}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">New badge{badges.length > 1 ? 's' : ''} unlocked!</h2>
        <Link href="/progress?tab=achievements" className="text-sm font-medium text-primary-ink hover:underline">See all</Link>
      </div>
      <div className="flex flex-wrap justify-center gap-6 sm:justify-start">
        {badges.map((b, i) => <BadgeBurst key={b.id} badge={b} delay={i * 0.18} reduced={reduced} />)}
      </div>
    </section>
  );
}
