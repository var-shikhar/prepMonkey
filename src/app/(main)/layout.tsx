import { Announcement } from '@/components/habits/announcement';
import { MobileTabBar } from '@/components/layout/app-nav';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { InstallBanner } from '@/components/pwa/install-banner';
import { firstNameInitial } from '@/lib/leaderboard';
import { CURRENT_ANNOUNCEMENT } from '@/server/announcements';
import { getOrCreateProfile } from '@/server/profile';
import { getUser } from '@/server/session';

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  // "What's new" shows once to registered learners who have finished onboarding (the profile is cached per request).
  const profile = user && !user.isAnonymous ? await getOrCreateProfile(user.id) : null;
  const announce = profile?.onboardedAt && !profile.seenAnnouncements.includes(CURRENT_ANNOUNCEMENT);
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className={user ? 'flex-1 pb-28 md:pb-0' : 'flex-1'}>{children}</main>
      {user ? <MobileTabBar /> : <SiteFooter />}
      <InstallBanner aboveTabBar={Boolean(user)} />
      {announce && user && <Announcement id={CURRENT_ANNOUNCEMENT} boardName={firstNameInitial(user.name)} />}
    </div>
  );
}
