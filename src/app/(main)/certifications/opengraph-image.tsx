import { OG_SIZE, ogCard } from '@/components/seo/og-card';
import { certificationHubHeading } from '@/lib/seo';
import { listExams } from '@/server/exams';

export const alt = 'Certification practice exams on PrepMonkey';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function CertificationsOpengraphImage() {
  const certs = (await listExams()).filter((e) => e.category === 'certification');
  return ogCard({
    pill: 'Certifications',
    title: certificationHubHeading(certs),
    chips: [...certs.slice(0, 4).map((c) => c.code), 'Every option explained'],
  });
}
