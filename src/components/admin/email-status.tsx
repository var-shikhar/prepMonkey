import { BadgeCheck, MailWarning } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Whether an account has confirmed its email address. Confirmed is a quiet check,
 * since nearly everyone is; not confirmed is a chip, so it stands out in a list.
 * Google and GitHub sign-ups arrive confirmed by the provider.
 */
export function EmailStatus({ verified, className }: { verified: boolean; className?: string }) {
  if (verified) {
    return (
      <span title="Email verified" className={cn('inline-flex shrink-0 items-center text-success', className)}>
        <BadgeCheck className="size-4" aria-hidden />
        <span className="sr-only">Email verified</span>
      </span>
    );
  }
  return (
    <span
      title="This account hasn't entered the code we emailed, so it can't sign in yet"
      // Dark text on the amber tint in light mode: amber text on cream is too faint to read.
      className={cn('inline-flex shrink-0 items-center gap-1 rounded-full border border-warning/50 bg-warning/15 px-1.5 py-px text-[0.7rem] font-medium whitespace-nowrap text-warning-foreground dark:border-warning/40 dark:bg-warning/10 dark:text-warning', className)}
    >
      <MailWarning className="size-3 text-warning" aria-hidden /> Not verified
    </span>
  );
}
