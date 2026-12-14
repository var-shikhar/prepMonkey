import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { emailEnabled } from '@/server/email';
import { getUser } from '@/server/session';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false, follow: true } };

/** Resetting a password needs email (RESEND_API_KEY); without it this page doesn't exist. */
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!emailEnabled) notFound();
  const { next } = await searchParams;
  const user = await getUser();
  if (user && !user.isAnonymous) redirect(safeRedirectPath(next, '/dashboard'));
  return <ResetPasswordForm next={next} />;
}
