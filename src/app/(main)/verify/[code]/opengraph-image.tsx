import { certificateCard } from '@/components/seo/certificate-og';
import { OG_SIZE } from '@/components/seo/og-card';

export const alt = 'PrepMonkey readiness certificate';
export const size = OG_SIZE;
export const contentType = 'image/png';

/** What a shared verify link (the one "Share on LinkedIn" posts) unfurls into. */
export default async function VerifyOpengraphImage({ params }: { params: Promise<{ code: string }> }) {
  return certificateCard((await params).code);
}
