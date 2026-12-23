'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import type { StartInput } from '@/server/attempts';

/**
 * Starts any kind of attempt and opens the player; one place handles "you already have one running".
 * With `guest`, a visitor gets a guest session first (one per browser), so practice never hits a
 * sign-up wall; that progress carries over if they create an account.
 */
export function useStartAttempt({ guest = false }: { guest?: boolean } = {}) {
  const router = useRouter();
  const [opening, startOpening] = useTransition();
  const mutation = useMutation({
    mutationFn: async (input: StartInput) => {
      if (guest) {
        const res = await authClient.guest.start();
        // 400: they signed in from another tab since this page rendered, so just carry on as that account.
        if (res.error && res.error.status !== 400) throw new Error(res.error.message ?? 'Could not start a guest session.');
        router.refresh();
      }
      return api.post<{ id: string }>('/api/attempts', input);
    },
    // Inside a transition, so callers stay pending until the player has rendered (not just until the API
    // answered); otherwise the button re-enables early and a second click hits "already in progress".
    onSuccess: ({ id }) => startOpening(() => router.push(`/attempt/${id}`)),
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'ACTIVE_ATTEMPT') {
        const attemptId = typeof err.data?.attemptId === "string" ? err.data.attemptId : undefined;
        toast.info(err.message, {
          action: attemptId ? { label: 'Resume', onClick: () => router.push(`/attempt/${attemptId}`) } : undefined,
          duration: 8000,
        });
        return;
      }
      if (err instanceof ApiError && err.code === 'UPGRADE') {
        toast.info(err.message, { duration: 10000 });
        return;
      }
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not start. Please try again.');
    },
  });
  return { ...mutation, isPending: mutation.isPending || opening };
}
