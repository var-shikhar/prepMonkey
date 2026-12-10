import { ChartNoAxesColumnIncreasing, Compass, House, MessagesSquare, Route, Trophy, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** other path prefixes that should light this item up */
  match?: string[];
  badge?: string;
}

/**
 * The whole app hangs off five destinations (six for learners with AI
 * interviews). Everything else (saved questions, certificates, settings,
 * admin) lives one level down, so the top level fits a phone's tab bar.
 * Leaderboards get their own tab: tucked inside Progress, learners didn't find them.
 */
const HOME: NavItem = { href: '/dashboard', label: 'Home', icon: House };
const PLAN: NavItem = { href: '/planner', label: 'Plan', icon: Route };
const EXPLORE: NavItem = { href: '/explore', label: 'Explore', icon: Compass, match: ['/exams'] };
const INTERVIEWS: NavItem = { href: '/interviews', label: 'Interviews', icon: MessagesSquare, badge: 'AI' };
const RANKS: NavItem = { href: '/leaderboard', label: 'Ranks', icon: Trophy };
const PROGRESS: NavItem = { href: '/progress', label: 'Progress', icon: ChartNoAxesColumnIncreasing, match: ['/attempt'] };

export function appNav({ interviews }: { interviews: boolean }): NavItem[] {
  return interviews ? [HOME, PLAN, EXPLORE, INTERVIEWS, RANKS, PROGRESS] : [HOME, PLAN, EXPLORE, RANKS, PROGRESS];
}

// Visitors get real, crawlable hub pages (search engines build sitelinks from these),
// plus the landing page's FAQ. Explore and Interviews are app pages for signed-in people.
export const MARKETING_NAV = [
  { href: '/exams', label: 'Mock tests' },
  { href: '/ai-interview-questions', label: 'AI interviews' },
  { href: '/interview-questions', label: 'Interview questions' },
  { href: '/certifications', label: 'Certifications' },
  { href: '/#faq', label: 'FAQ' },
];

export function isActive(item: Pick<NavItem, 'href' | 'match'>, pathname: string) {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
