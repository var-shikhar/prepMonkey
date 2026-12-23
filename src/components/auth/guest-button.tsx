'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { authClient } from '@/lib/auth-client';

/** Opens a guest session and goes to onboarding, the same as "Try it as a guest" on the sign-in card. */
export function GuestButton({ children, ...props }: Omit<React.ComponentProps<typeof Button>, 'onClick'>) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = () => startTransition(async () => {
    const res = await authClient.guest.start();
    if (res.error && res.error.status !== 400) {
      toast.error(res.error.message ?? 'Could not start a guest session.');
      return;
    }
    router.push('/onboarding');
    router.refresh();
  });
  return <Button type="button" {...props} disabled={pending} onClick={go}>{pending && <Spinner />}{children}</Button>;
}
