'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LifeBuoy, MessageSquareHeart, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { fmtDateUTC } from '@/lib/dates';
import type { FeedbackStatus, TicketCategory } from '@/db/schema';
import { ReviewForm } from './review-form';

export interface MyItem {
  id: string; kind: 'review' | 'ticket'; rating: number | null; category: TicketCategory | null; subject: string | null;
  message: string | null; liked: string | null; improve: string | null; status: FeedbackStatus; reply: string | null;
  repliedAt: string | null; createdAt: string;
}

export const CATEGORIES: Record<TicketCategory, string> = {
  bug: 'Something is broken', question: 'A question', idea: 'An idea or request', billing: 'Billing or plan', other: 'Something else',
};
export const STATUS_LABEL: Record<FeedbackStatus, string> = { open: 'Open', 'in-progress': 'In progress', resolved: 'Resolved', closed: 'Closed' };
const STATUS_TONE: Record<FeedbackStatus, string> = {
  open: 'bg-primary/10 text-primary-ink', 'in-progress': 'bg-warning/20 text-warning-foreground dark:text-warning',
  resolved: 'bg-success/15 text-success', closed: 'bg-wash text-muted-foreground',
};
const KEY = ['feedback', 'mine'] as const;
// A fixed locale and zone: this renders on the server first, so the browser must produce the same text.
const fmt = fmtDateUTC;

export function SupportCenter({ initial, isGuest, defaultTab }: { initial: MyItem[]; isGuest: boolean; defaultTab: 'ticket' | 'feedback' | 'mine' }) {
  const queryClient = useQueryClient();
  const { data = initial } = useQuery({ queryKey: KEY, queryFn: () => api.get<MyItem[]>('/api/feedback'), initialData: initial });
  const [tab, setTab] = useState<string>(defaultTab);
  const tickets = data.filter((d) => d.kind === 'ticket');
  const reviews = data.filter((d) => d.kind === 'review');
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-5">
      <TabsList className="max-sm:w-full">
        <TabsTrigger value="ticket" className="px-3"><LifeBuoy /> Get help</TabsTrigger>
        <TabsTrigger value="feedback" className="px-3"><MessageSquareHeart /> Feedback</TabsTrigger>
        <TabsTrigger value="mine" className="px-3">My tickets{tickets.length > 0 && <span className="ml-1 tabular-nums text-muted-foreground">{tickets.length}</span>}</TabsTrigger>
      </TabsList>

      <TabsContent value="ticket">
        <section className="glass rounded-3xl p-5 sm:p-6">
          <h2 className="font-semibold">Raise a ticket</h2>
          <p className="mb-4 text-sm text-muted-foreground">Tell us what happened. Replies show up under <button type="button" className="text-primary-ink underline-offset-2 hover:underline" onClick={() => setTab('mine')}>My tickets</button>.</p>
          <TicketForm isGuest={isGuest} onDone={() => { refresh(); setTab('mine'); }} />
        </section>
      </TabsContent>

      <TabsContent value="feedback">
        <section className="glass rounded-3xl p-5 sm:p-6">
          <h2 className="font-semibold">Share your feedback</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            {reviews.length ? `Thanks for your ${reviews.length === 1 ? 'earlier review' : `${reviews.length} reviews`}. Tell us anything new, any time.` : 'How is PrepMonkey working for you? We read every answer.'}
          </p>
          <ReviewForm isGuest={isGuest} context={{ path: '/support' }} onDone={refresh} />
        </section>
        {reviews.length > 0 && (
          <ul className="mt-4 space-y-2">
            {reviews.map((r) => (
              <li key={r.id} className="glass rounded-2xl p-4 text-sm">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="flex" aria-label={`${r.rating} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= (r.rating ?? 0) ? 'size-3.5 fill-primary text-primary-ink' : 'size-3.5 text-muted-foreground/30'} />)}</span>
                  {fmt(r.createdAt)}
                </div>
                {r.liked && <p className="mt-2"><span className="text-muted-foreground">Works well: </span>{r.liked}</p>}
                {r.improve && <p className="mt-1"><span className="text-muted-foreground">Improve: </span>{r.improve}</p>}
              </li>
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="mine">
        {tickets.length === 0 ? (
          <div className="rounded-3xl border border-dashed p-10 text-center">
            <LifeBuoy className="mx-auto size-8 text-primary-ink" />
            <p className="mt-3 font-medium">No tickets yet</p>
            <p className="text-sm text-muted-foreground">If something goes wrong, raise one and we&apos;ll reply here.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {tickets.map((t) => (
              <li key={t.id} className="glass space-y-2 rounded-3xl p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS_TONE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                  <span className="text-muted-foreground">{t.category ? CATEGORIES[t.category] : ''} · {fmt(t.createdAt)}</span>
                </div>
                <h3 className="font-medium break-words">{t.subject}</h3>
                <p className="text-sm whitespace-pre-line break-words text-muted-foreground">{t.message}</p>
                {t.reply && (
                  <div className="rounded-2xl border-l-2 border-primary/60 bg-wash px-4 py-3 text-sm">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary-ink"><CheckCircle2 className="size-3.5" /> Reply from the PrepMonkey team{t.repliedAt && <span className="font-normal text-muted-foreground"> · {fmt(t.repliedAt)}</span>}</p>
                    <p className="whitespace-pre-line break-words">{t.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}

function TicketForm({ isGuest, onDone }: { isGuest: boolean; onDone: () => void }) {
  const [category, setCategory] = useState<TicketCategory>('bug');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const send = useMutation({
    mutationFn: () => api.post('/api/feedback', { kind: 'ticket', category, subject, message, anonymous }),
    onSuccess: () => { toast.success("Ticket sent. We'll reply here."); setSubject(''); setMessage(''); onDone(); },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not send the ticket.'),
  });
  const valid = subject.trim().length >= 3 && message.trim().length >= 10;

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
        <div className="space-y-1.5">
          <Label htmlFor="t-cat">Type</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as TicketCategory)}>
            <SelectTrigger id="t-cat" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(CATEGORIES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="t-subject">Subject</Label>
          <Input id="t-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} placeholder="e.g. Timer kept running after I submitted" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="t-message">Details</Label>
        <Textarea id="t-message" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={5000} rows={5} placeholder="What did you do, what did you expect, and what happened instead?" />
      </div>
      {isGuest ? (
        <p className="text-xs text-muted-foreground">You&apos;re a guest: the ticket is anonymous and its replies stay on this device. Create an account to keep them.</p>
      ) : (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={anonymous} onCheckedChange={(v) => setAnonymous(v === true)} className="mt-0.5" />
          <span>Hide my name from the team <span className="block text-xs text-muted-foreground">You&apos;ll still see replies here.</span></span>
        </label>
      )}
      <Button type="submit" disabled={!valid || send.isPending}>{send.isPending && <Spinner />} Send ticket</Button>
    </form>
  );
}
