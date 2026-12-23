'use client';

// Pieces the sign-in, sign-up and password-reset screens share.

import { useEffect, useState } from 'react';
import { Eye, EyeOff, RotateCw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { CODE_LENGTH } from '@/lib/auth-codes';
import { serif } from '@/lib/fonts';
import { cn } from '@/lib/utils';

export function AuthHeading({ title, accent, children }: { title: string; accent: string; children: React.ReactNode }) {
  return (
    <div className="mb-7 space-y-2 text-center">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] sm:text-3xl">
        {title} <span className={cn(serif.className, 'text-ember pr-1 font-normal tracking-[-0.01em]')}>{accent}</span>
      </h1>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  );
}

export function PasswordInput({ id = 'password', autoComplete, placeholder }: { id?: string; autoComplete: 'new-password' | 'current-password'; placeholder: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={id}
        type={visible ? 'text' : 'password'}
        required
        minLength={8}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="h-11 pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/**
 * The 6-digit code from the email. One field, so pasting and the phone's
 * "from Messages/Mail" autofill both work. With `submitWhenFull`, typing the
 * last digit submits the form.
 */
export function CodeInput({ submitWhenFull, disabled }: { submitWhenFull?: boolean; disabled?: boolean }) {
  const [value, setValue] = useState('');
  return (
    <Input
      id="code"
      name="code"
      required
      disabled={disabled}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern={`\\d{${CODE_LENGTH}}`}
      maxLength={CODE_LENGTH}
      placeholder={'·'.repeat(CODE_LENGTH)}
      aria-describedby="code-hint"
      value={value}
      onChange={(e) => {
        const next = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
        setValue(next);
        if (submitWhenFull && next.length === CODE_LENGTH) e.target.form?.requestSubmit();
      }}
      className="h-14 text-center font-mono text-2xl font-semibold tracking-[0.5em] tabular-nums placeholder:tracking-[0.5em] placeholder:text-muted-foreground/50 md:text-2xl"
    />
  );
}

/** "Send a new code", locked for `cooldown` seconds after each send (the first send has just happened). */
export function ResendCodeButton({ onResend, cooldown = 30 }: { onResend: () => Promise<boolean>; cooldown?: number }) {
  const [wait, setWait] = useState(cooldown);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  return (
    <button
      type="button"
      disabled={wait > 0 || sending}
      onClick={async () => {
        setSending(true);
        const sent = await onResend();
        setSending(false);
        if (sent) setWait(cooldown);
      }}
      className="inline-flex items-center gap-1.5 font-medium text-primary-ink hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
    >
      {sending ? <Spinner className="size-3.5" /> : <RotateCw className="size-3.5" />}
      {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
    </button>
  );
}

/** Better Auth's errors, in the site's words. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number }): string {
  if (error.status === 429) return 'Too many tries. Wait a minute, then try again.';
  switch (error.code) {
    case 'INVALID_OTP': return "That code isn't right. Check the email and try again.";
    case 'OTP_EXPIRED': return 'That code has expired. Send yourself a new one.';
    case 'TOO_MANY_ATTEMPTS': return 'Too many wrong codes. Send yourself a new one.';
    case 'INVALID_EMAIL_OR_PASSWORD': return "That email and password don't match an account.";
    default: return error.message || 'Something went wrong. Please try again.';
  }
}
