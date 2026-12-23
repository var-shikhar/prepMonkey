'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LifeBuoy, MessageSquareHeart, Send, Star, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { CATEGORIES, STATUS_LABEL } from '@/components/feedback/support-center';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api } from '@/lib/api';
import type { FeedbackStatus, TicketCategory } from '@/db/schema';

interface Row {
  id: string; kind: 'review' | 'ticket'; rating: number | null; category: TicketCategory | null; subject: string | null; message: string | null;
  liked: string | null; improve: string | null; status: FeedbackStatus; reply: string | null; repliedAt: string | null; createdAt: string;
  sender: { id: string; name: string; email: string } | null; anonymous: boolean; fromGuest: boolean;
  context: { attemptId?: string; examId?: string; path?: string };
}
interface Summary { reviews: number; average: number | null; reviews30: number; openTickets: number; distribution: number[] }

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Stars({ n }: { n: number }) {
  return <span className="flex" aria-label={`${n} of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={i <= n ? 'size-3.5 fill-primary text-primary-ink' : 'size-3.5 text-muted-foreground/30'} />)}</span>;
}

function Sender({ r }: { r: Row }) {
  if (r.sender) return <Link href={`/admin/learners/${r.sender.id}`} className="font-medium text-foreground hover:underline">{r.sender.name}</Link>;
  return <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{r.fromGuest ? 'Guest' : 'Anonymous'}</span>;
}

export function FeedbackInbox() {
  const [kind, setKind] = useState<'ticket' | 'review'>('ticket');
  const [status, setStatus] = useState<string>('active');
  const key = ['admin', 'feedback', kind, status] as const;
  const { data, isPending } = useQuery({
    queryKey: key,
    queryFn: () => api.get<{ rows: Row[]; summary: Summary }>(`/api/admin/feedback?kind=${kind}${kind === 'ticket' ? `&status=${status}` : ''}`),
    placeholderData: keepPreviousData,
  });
  const s = data?.summary;
  const maxBar = Math.max(1, ...(s?.distribution ?? [0]));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Open tickets" value={s?.openTickets} />
        <Tile label="Average rating" value={s ? (s.average ?? 0) : undefined} suffix={s?.average ? ' / 5' : ''} empty="No reviews yet" />
        <Tile label="Reviews" value={s?.reviews} />
        <Tile label="Reviews, last 30 days" value={s?.reviews30} />
      </div>

      {s && s.reviews > 0 && (
        <section className="glass rounded-3xl p-5" aria-label="Rating distribution">
          <h2 className="mb-3 text-sm font-semibold">How learners rate PrepMonkey</h2>
          <ul className="space-y-1.5">
            {[5, 4, 3, 2, 1].map((n) => {
              const c = s.distribution[n - 1] ?? 0;
              return (
                <li key={n} className="grid grid-cols-[3rem_1fr_3rem] items-center gap-3 text-sm">
                  <span className="flex items-center gap-1 tabular-nums">{n} <Star className="size-3.5 fill-primary text-primary-ink" /></span>
                  <span className="h-2 rounded-full bg-wash"><span className="block h-full rounded-full bg-primary/85" style={{ width: `${(100 * c) / maxBar}%` }} /></span>
                  <span className="text-right text-muted-foreground tabular-nums">{c}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => v && setKind(v as typeof kind)}>
          <ToggleGroupItem value="ticket" className="px-4"><LifeBuoy /> Tickets</ToggleGroupItem>
          <ToggleGroupItem value="review" className="px-4"><MessageSquareHeart /> Reviews</ToggleGroupItem>
        </ToggleGroup>
        {kind === 'ticket' && (
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-40" aria-label="Ticket status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Needs action</SelectItem>
              {Object.entries(STATUS_LABEL).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>
      ) : !data?.rows.length ? (
        <div className="rounded-3xl border border-dashed p-12 text-center">
          {kind === 'ticket' ? <LifeBuoy className="mx-auto size-8 text-primary-ink" /> : <MessageSquareHeart className="mx-auto size-8 text-primary-ink" />}
          <p className="mt-3 font-medium">{kind === 'ticket' ? (status === 'active' ? 'No tickets waiting. Nice.' : 'No tickets here.') : 'No reviews yet.'}</p>
        </div>
      ) : kind === 'review' ? (
        <ul className="space-y-3">
          {data.rows.map((r) => (
            <li key={r.id} className="glass space-y-2 rounded-3xl p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Stars n={r.rating ?? 0} /><Sender r={r} /><span>· {when(r.createdAt)}</span>
                {r.context.examId && <span className="rounded-full bg-wash px-2 py-0.5 font-mono">after {r.context.examId}</span>}
              </div>
              {r.liked && <p className="text-sm"><span className="font-medium text-success">Works well · </span>{r.liked}</p>}
              {r.improve && <p className="text-sm"><span className="font-medium text-primary-ink">Improve · </span>{r.improve}</p>}
              {!r.liked && !r.improve && <p className="text-sm text-muted-foreground">Rating only.</p>}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-3">{data.rows.map((r) => <TicketCard key={r.id} r={r} />)}</ul>
      )}
    </div>
  );
}

function TicketCard({ r }: { r: Row }) {
  const queryClient = useQueryClient();
  const [reply, setReply] = useState(r.reply ?? '');
  const update = useMutation({
    mutationFn: (body: { status?: FeedbackStatus; reply?: string }) => api.patch(`/api/admin/feedback/${r.id}`, body),
    onSuccess: (_d, body) => { toast.success(body.reply !== undefined ? 'Reply sent' : 'Status updated', { duration: 1500 }); queryClient.invalidateQueries({ queryKey: ['admin', 'feedback'] }); },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not update the ticket.'),
  });
  return (
    <li className="glass space-y-3 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary-ink">{r.category ? CATEGORIES[r.category] : 'Ticket'}</span>
        <Sender r={r} />{r.sender && <span className="break-all">{r.sender.email}</span>}<span>· {when(r.createdAt)}</span>
      </div>
      <h3 className="font-medium break-words">{r.subject}</h3>
      <p className="text-sm whitespace-pre-line break-words">{r.message}</p>
      {r.reply && r.repliedAt && <p className="text-xs text-muted-foreground">Replied {when(r.repliedAt)}</p>}
      <div className="space-y-2">
        <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={5000} placeholder="Reply to the learner (they see it on their Help & feedback page)" aria-label="Reply" />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!reply.trim() || reply === (r.reply ?? '') || update.isPending} onClick={() => update.mutate({ reply })}>
            {update.isPending ? <Spinner /> : <Send />} {r.reply ? 'Update reply' : 'Send reply'}
          </Button>
          <Select value={r.status} onValueChange={(v) => update.mutate({ status: v as FeedbackStatus })}>
            <SelectTrigger className="h-8 w-36" aria-label="Status"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(STATUS_LABEL).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
    </li>
  );
}

function Tile({ label, value, suffix = '', empty = '0' }: { label: string; value?: number; suffix?: string; empty?: string }) {
  return (
    <div className="glass rounded-3xl p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-heading text-2xl font-semibold tabular-nums">
        {value === undefined ? <Skeleton className="h-8 w-16" /> : value || suffix ? `${value}${suffix}` : <span className="text-base text-muted-foreground">{empty}</span>}
      </div>
    </div>
  );
}
