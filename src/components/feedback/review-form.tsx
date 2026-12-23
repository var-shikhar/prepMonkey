'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import type { FeedbackContext } from '@/db/schema';
import { cn } from '@/lib/utils';

const WORDS = ['', 'Not for me', 'Needs work', "It's okay", 'Pretty good', 'Love it'];

/** Five stars; arrow keys move between them like a radio group. */
export function StarRating({ value, onChange, size = 'md' }: { value: number; onChange: (n: number) => void; size?: 'md' | 'lg' }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div role="radiogroup" aria-label="Your rating" className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? '' : 's'}: ${WORDS[n]}`}
            tabIndex={value ? (value === n ? 0 : -1) : n === 1 ? 0 : -1}
            onClick={() => onChange(n)}
            onMouseEnter={() => setHover(n)}
            onKeyDown={(e) => {
              const next = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(5, (value || 0) + 1) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(1, (value || 2) - 1) : 0;
              if (next) { e.preventDefault(); onChange(next); (e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus(); }
            }}
            className="rounded-md p-0.5 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={cn(size === 'lg' ? 'size-8' : 'size-6', 'transition-colors', n <= shown ? 'fill-primary text-primary-ink' : 'text-muted-foreground/40')} />
          </button>
        ))}
      </div>
      <span className="text-sm text-muted-foreground" aria-hidden>{WORDS[shown]}</span>
    </div>
  );
}

/** Rating plus "what works" and "what to improve". Shared by the post-attempt prompt and the support page. */
export function ReviewForm({ context, isGuest, onDone, initialRating = 0, autoFocus }: {
  context?: FeedbackContext;
  isGuest?: boolean;
  onDone?: () => void;
  initialRating?: number;
  autoFocus?: boolean;
}) {
  const [rating, setRating] = useState(initialRating);
  const [liked, setLiked] = useState('');
  const [improve, setImprove] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post('/api/feedback', { kind: 'review', rating, liked, improve, anonymous, context }),
    onSuccess: () => { toast.success('Thank you! Your feedback goes straight to the team.'); onDone?.(); },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not send your feedback.'),
  });

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (rating) send.mutate(); }}>
      <StarRating value={rating} onChange={setRating} />
      <div className="space-y-1.5">
        <Label htmlFor="fb-liked">What&apos;s working well for you?</Label>
        <Textarea id="fb-liked" value={liked} onChange={(e) => setLiked(e.target.value)} maxLength={2000} rows={2} placeholder="Optional" autoFocus={autoFocus} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="fb-improve">What should we improve?</Label>
        <Textarea id="fb-improve" value={improve} onChange={(e) => setImprove(e.target.value)} maxLength={2000} rows={2} placeholder="Optional, but this helps us most" />
      </div>
      {isGuest ? (
        <p className="text-xs text-muted-foreground">You&apos;re a guest, so this is sent anonymously.</p>
      ) : (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={anonymous} onCheckedChange={(v) => setAnonymous(v === true)} className="mt-0.5" />
          <span>Send anonymously <span className="block text-xs text-muted-foreground">The team won&apos;t see your name or email.</span></span>
        </label>
      )}
      <Button type="submit" disabled={!rating || send.isPending} className="w-full sm:w-auto">
        {send.isPending && <Spinner />} {rating ? 'Send feedback' : 'Pick a rating first'}
      </Button>
    </form>
  );
}
