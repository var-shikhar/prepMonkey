'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import type { FeedbackContext } from '@/db/schema';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { ReviewForm, StarRating } from './review-form';

/**
 * Slides in a few seconds after a finished attempt, so the score lands first. A star tap
 * opens the two questions. "Not now" (or closing it) hides it for a week; sending a
 * review hides it for good. The server decides whether to render it at all.
 */
export function ReviewPrompt({ context, isGuest }: { context: FeedbackContext; isGuest?: boolean }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const reduced = useReducedMotionSafe();

  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 3500);
    return () => clearTimeout(t);
  }, []);

  function snooze() {
    setOpen(false);
    api.post('/api/feedback/snooze').catch(() => {});
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          role="dialog"
          aria-labelledby="review-prompt-title"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed inset-x-3 bottom-3 z-50 max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl border bg-popover p-5 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[24rem]"
        >
          <button type="button" onClick={snooze} aria-label="Close" className="absolute top-3 right-3 rounded-full p-1.5 text-muted-foreground hover:bg-wash hover:text-foreground">
            <X className="size-4" />
          </button>
          <h2 id="review-prompt-title" className="pr-8 font-heading text-lg font-semibold tracking-[-0.02em]">How is PrepMonkey working for you?</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Two quick questions. We read every answer.</p>
          {rating ? (
            <ReviewForm context={context} isGuest={isGuest} initialRating={rating} autoFocus onDone={() => setOpen(false)} />
          ) : (
            <div className="space-y-4">
              <StarRating value={rating} onChange={setRating} size="lg" />
              <Button variant="ghost" size="sm" className="-ml-2" onClick={snooze}>Not now</Button>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
