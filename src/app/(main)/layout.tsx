import { Announcement } from '@/components/habits/announcement';
import { StreakRisk } from '@/components/habits/streak-risk';
import { dayKey } from '@/lib/streak';
import { MobileTabBar } from '@/components/layout/app-nav';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { InstallBanner } from '@/components/pwa/install-banner';
import { firstNameInitial } from '@/lib/leaderboard';
import { CURRENT_ANNOUNCEMENT, CURRENT_ANNOUNCEMENT_SINCE } from '@/server/announcements';
import { getOrCreateProfile, getStreak } from '@/server/profile';
import { getUser } from '@/server/session';

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  // "What's new" shows once to registered learners who onboarded before it launched (the profile is cached per request).
  const profile = user && !user.isAnonymous ? await getOrCreateProfile(user.id) : null;
  const announce = profile?.onboardedAt && profile.onboardedAt < CURRENT_ANNOUNCEMENT_SINCE && !profile.seenAnnouncements.includes(CURRENT_ANNOUNCEMENT);
  // Evening nudge (6 pm onwards in the learner's time zone) when a streak would end at midnight.
  const streak = user ? await getStreak(user.id) : null;
  const tz = profile?.timezone ?? 'UTC';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: tz }).format(new Date()));
  const atRisk = streak && streak.current > 0 && !streak.activeToday && streak.pending === 0 && hour >= 18;
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only rounded-lg bg-background px-4 py-2 text-sm font-medium shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:outline-2 focus:outline-ring">
        Skip to content
      </a>
      <SiteHeader />
      {atRisk && <StreakRisk days={streak.current} day={dayKey(new Date(), tz)} hoursLeft={24 - hour} />}
      <main id="main" tabIndex={-1} className={user ? 'flex-1 pb-28 outline-none md:pb-0' : 'flex-1 outline-none'}>{children}</main>
      {user ? <MobileTabBar interviews={Boolean(profile?.interviewAccess || user.role === 'admin')} /> : <SiteFooter />}
      <InstallBanner aboveTabBar={Boolean(user)} />
      {announce && user && <Announcement id={CURRENT_ANNOUNCEMENT} boardName={firstNameInitial(user.name)} />}
    </div>
  );
}
