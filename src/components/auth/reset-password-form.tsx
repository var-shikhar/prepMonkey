'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { MascotMark } from '@/components/brand/mascot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { authClient, signIn } from '@/lib/auth-client';
import { CODE_TTL_MINUTES } from '@/lib/auth-codes';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { AuthHeading, authErrorMessage, CodeInput, FormError, PasswordInput, ResendCodeButton } from './auth-fields';

/**
 * Forgotten password: ask for the email, send a 6-digit code, then take the
 * code and a new password and sign them in. The second step looks the same
 * whether or not the email has an account, so the page never reveals who does.
 */
export function ResetPasswordForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  /** The address a code was sent to; set, the card asks for the code and a new password. */
  const [email, setEmail] = useState<string | null>(null);
  const signInHref = next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';

  async function sendCode(to: string) {
    const res = await authClient.emailOtp.requestPasswordReset({ email: to });
    if (res.error) {
      setError(authErrorMessage(res.error));
      return false;
    }
    return true;
  }

  // onSubmit, not <form action>: React clears a form after its action runs, which
  // would wipe the new password after a mistyped code.
  function onRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(null);
    const to = String(form.get('email') ?? '').trim();
    startTransition(async () => {
      if (await sendCode(to)) setEmail(to);
    });
  }

  function onReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (!email) return;
    setError(null);
    const otp = String(form.get('code') ?? '');
    const password = String(form.get('password') ?? '');
    startTransition(async () => {
      const res = await authClient.emailOtp.resetPassword({ email, otp, password });
      if (res.error) {
        setError(authErrorMessage(res.error));
        return;
      }
      const signedIn = await signIn.email({ email, password });
      if (signedIn.error) {
        toast.success('Password changed. Sign in with your new password.');
        router.push(signInHref);
        return;
      }
      toast.success('Password changed. You’re signed in.');
      router.push(safeRedirectPath(next, '/dashboard'));
      router.refresh();
    });
  }

  return (
    <div className="reveal w-full max-w-md">
      <div className="glass rounded-[1.75rem] p-6 backdrop-blur-xl sm:p-8">
        <MascotMark className="mx-auto mb-2 size-12 lg:hidden" />
        {email ? (
          <>
            <AuthHeading title="Choose a new" accent="password.">
              If there&apos;s an account for <span className="font-medium wrap-anywhere text-foreground">{email}</span>, we&apos;ve emailed it a 6-digit code.
            </AuthHeading>
            <form onSubmit={onReset} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="code">Code from the email</Label>
                <CodeInput disabled={pending} />
                <p id="code-hint" className="text-xs text-muted-foreground">
                  It works for {CODE_TTL_MINUTES} minutes. Can&apos;t see it? Check your spam folder.
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="password">New password</Label>
                <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" />
              </div>

              {error && <FormError>{error}</FormError>}

              <Button type="submit" variant="premium" size="xl" disabled={pending} className="mt-1">
                {pending ? <Spinner /> : null}
                Save and sign in
                {!pending && <ArrowRight data-icon="inline-end" />}
              </Button>
            </form>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
              <button type="button" onClick={() => { setError(null); setEmail(null); }} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="size-3.5" /> Change email
              </button>
              <ResendCodeButton onResend={async () => {
                setError(null);
                const sent = await sendCode(email);
                if (sent) toast.success('We sent you a new code.');
                return sent;
              }} />
            </div>
          </>
        ) : (
          <>
            <AuthHeading title="Forgot your" accent="password?">
              Enter your account&apos;s email and we&apos;ll send you a code to choose a new one.
            </AuthHeading>
            <form onSubmit={onRequest} className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="h-11" />
              </div>

              {error && <FormError>{error}</FormError>}

              <Button type="submit" variant="premium" size="xl" disabled={pending} className="mt-1">
                {pending ? <Spinner /> : null}
                Send code
                {!pending && <ArrowRight data-icon="inline-end" />}
              </Button>
            </form>
          </>
        )}
      </div>

      <p className="mt-5 text-center text-sm text-muted-foreground">
        Remembered it?{' '}
        <Link href={signInHref} className="font-medium text-primary-ink hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
