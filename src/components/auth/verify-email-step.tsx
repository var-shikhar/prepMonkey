'use client';

import { useState, useTransition } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { authClient } from '@/lib/auth-client';
import { CODE_TTL_MINUTES } from '@/lib/auth-codes';
import { AuthHeading, authErrorMessage, CodeInput, FormError, ResendCodeButton } from './auth-fields';

/**
 * Step two of signing up (or of signing in to an account that never confirmed
 * its email): type the 6-digit code we emailed. A right code confirms the
 * address and signs them in, carrying a guest's progress across.
 */
export function VerifyEmailStep({ email, reason, onVerified, onBack }: {
  email: string;
  reason: 'sign-up' | 'sign-in';
  onVerified: () => void;
  onBack: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); // not <form action>, which clears the form afterwards
    const form = new FormData(e.currentTarget);
    setError(null);
    const otp = String(form.get('code') ?? '');
    startTransition(async () => {
      const res = await authClient.emailOtp.verifyEmail({ email, otp });
      if (res.error) {
        setError(authErrorMessage(res.error));
        return;
      }
      onVerified();
    });
  }

  async function resend() {
    setError(null);
    const res = await authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' });
    if (res.error) {
      setError(authErrorMessage(res.error));
      return false;
    }
    toast.success('We sent you a new code.');
    return true;
  }

  return (
    <>
      <AuthHeading title="Check your" accent="inbox.">
        We sent a 6-digit code to <span className="font-medium wrap-anywhere text-foreground">{email}</span>.{' '}
        {reason === 'sign-up' ? 'Enter it to finish creating your account.' : 'Enter it to confirm your email and sign in.'}
      </AuthHeading>

      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="code" className="sr-only">6-digit code</Label>
          <CodeInput submitWhenFull disabled={pending} />
          <p id="code-hint" className="text-center text-xs text-muted-foreground">
            It works for {CODE_TTL_MINUTES} minutes. Can&apos;t see it? Check your spam folder.
          </p>
        </div>

        {error && <FormError>{error}</FormError>}

        <Button type="submit" variant="premium" size="xl" disabled={pending} className="mt-1">
          {pending ? <Spinner /> : null}
          Confirm email
          {!pending && <ArrowRight data-icon="inline-end" />}
        </Button>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> {reason === 'sign-up' ? 'Change email' : 'Back'}
        </button>
        <ResendCodeButton onResend={resend} />
      </div>
    </>
  );
}
