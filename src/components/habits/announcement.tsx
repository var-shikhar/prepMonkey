'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { api } from '@/lib/api';

const NEWS = [
  { emoji: '🏆', title: 'Leaderboards', body: 'A global board for XP across every exam, and one per exam for your best full mock. This week and all time.' },
  { emoji: '☀️', title: 'Question of the day', body: 'One question a day, the same for everyone. It counts toward your streak.' },
  { emoji: '🧊', title: 'Streak freezes', body: 'Every 7-day streak earns a freeze that saves your streak on a day you miss.' },
];

/** The one-time "What's new" popup. Closing it in any way marks it as seen. */
export function Announcement({ id, boardName }: { id: string; boardName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const seen = () => api.post('/api/announcements', { id }).catch(() => {});

  function close(then?: () => void) {
    setOpen(false);
    void seen();
    then?.();
  }

  async function hideMe() {
    try {
      await api.patch('/api/settings', { leaderboardOptIn: false });
      toast.success('You are hidden from leaderboards. You can change this in Settings.');
    } catch {
      toast.error('Could not change that. Try again in Settings.');
    }
    close(() => router.refresh());
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.14em] text-primary-ink uppercase">What&apos;s new</p>
          <DialogTitle className="font-heading text-xl tracking-[-0.02em]">More ways to keep going</DialogTitle>
          <DialogDescription>From today, practice earns you a place on the board.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {NEWS.map((n) => (
            <li key={n.title} className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-wash text-xl" aria-hidden>{n.emoji}</span>
              <span className="text-sm"><span className="block font-semibold">{n.title}</span><span className="text-muted-foreground">{n.body}</span></span>
            </li>
          ))}
        </ul>
        <p className="rounded-2xl bg-wash px-3 py-2 text-xs text-muted-foreground">
          You appear on leaderboards as <strong className="text-foreground">{boardName}</strong>. Boards show your XP and your best full-mock score.
        </p>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" size="sm" onClick={hideMe} className="text-muted-foreground">Hide me from leaderboards</Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => close()}>Got it</Button>
            <Button onClick={() => close(() => router.push('/leaderboard'))}>See the leaderboard</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
