import { certificateCard } from '@/components/seo/certificate-og';
import { OG_SIZE } from '@/components/seo/og-card';

export const alt = 'PrepMonkey readiness certificate';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function CertificateOpengraphImage({ params }: { params: Promise<{ id: string }> }) {
  return certificateCard((await params).id);
}
