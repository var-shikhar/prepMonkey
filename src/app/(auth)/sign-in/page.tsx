import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { enabledSocialProviders } from '@/lib/auth';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { emailEnabled } from '@/server/email';
import { getUser } from '@/server/session';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: true } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getUser();
  if (user && !user.isAnonymous) redirect(safeRedirectPath(next, '/dashboard'));
  return <AuthForm mode="sign-in" next={next} providers={enabledSocialProviders} isGuest={Boolean(user?.isAnonymous)} canResetPassword={emailEnabled} />;
}
