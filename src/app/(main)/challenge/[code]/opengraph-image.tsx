import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { getChallenge } from '@/server/challenges';

export const alt = 'A PrepMonkey challenge';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** What a challenge link unfurls into in WhatsApp, Slack or X. No leaderboard names, only the challenge. */
export default async function ChallengeOpengraphImage({ params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge((await params).code);
  if (!c) return ogCard({ pill: 'Challenge', title: 'Take the same questions and beat the board' });
  const takers = c.leaderboard.length;
  return ogCard({
    pill: `You've been challenged · ${c.examCode}`,
    title: c.title,
    subtitle: `${c.examTitle}: same questions, can you beat the score?`,
    chips: [`${c.itemCount} questions`, c.minutes ? `${c.minutes} minutes` : 'Untimed', `Pass mark ${c.scale.passing}`, ...(takers > 1 ? [`${takers} have taken it`] : [])],
  });
}
