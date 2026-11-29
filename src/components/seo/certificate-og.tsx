import 'server-only';
import { firstNameInitial } from '@/lib/leaderboard';
import { getCertificate } from '@/server/certificates';
import { ogCard } from './og-card';

/**
 * The card a learner's shared certificate link unfurls into. A certificate exists only because
 * its holder chose to create and share it; even so, the card names them as "Ada L." at most.
 */
export async function certificateCard(code: string) {
  const cert = await getCertificate(decodeURIComponent(code));
  if (!cert) return ogCard({ pill: 'Readiness certificate', title: 'Verify a PrepMonkey readiness certificate' });
  return ogCard({
    pill: `${cert.examCode} readiness certificate`,
    title: `${firstNameInitial(cert.candidateName)} passed a full ${cert.examCode} mock`,
    subtitle: cert.examTitle,
    chips: [`Score ${cert.scaled} / ${cert.scaleMax.toLocaleString('en-US')}`, `Pass mark ${cert.passing}`, cert.difficultyLabel, 'Verified by PrepMonkey'],
  });
}

/** The share title for a certificate link: first name and last initial, never the full name. */
export async function certificateShareTitle(code: string) {
  const cert = await getCertificate(decodeURIComponent(code));
  return cert ? { title: `${firstNameInitial(cert.candidateName)} · ${cert.examCode} readiness certificate`, cert } : null;
}
