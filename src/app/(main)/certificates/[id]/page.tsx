import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck } from 'lucide-react';
import { CertificateActions } from '@/components/certificates/certificate-actions';
import { CertificateCard } from '@/components/certificates/certificate-card';
import { certificateShareTitle } from '@/components/seo/certificate-og';
import { siteUrl } from '@/lib/site';
import { getCertificate } from '@/server/certificates';
import { getUser } from '@/server/session';

// Shareable by link, but it names a person, so search engines shouldn't index it.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  // The share title names the holder as "Ada L." at most; the certificate itself shows their chosen name.
  const share = await certificateShareTitle((await params).id);
  return share
    ? {
      title: share.title,
      description: `Verified PrepMonkey readiness certificate: ${share.cert.scaled} on ${share.cert.examTitle}.`,
      robots: { index: false, follow: true },
    }
    : { title: 'Certificate not found', robots: { index: false } };
}

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cert = await getCertificate(id);
  if (!cert) notFound();
  const user = await getUser();
  // The public address, not whichever host served this page (a preview deployment, localhost…).
  const verifyUrl = siteUrl(`/verify/${cert.id}`);
  const mine = user?.id === cert.userId;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 print:p-0">
      <div className="space-y-2 text-center print:hidden">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-3 py-1 text-sm font-medium text-success"><BadgeCheck className="size-4" /> Verified by PrepMonkey</p>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] sm:text-4xl">{mine ? 'Your readiness certificate' : 'Readiness certificate'}</h1>
      </div>
      <CertificateCard cert={cert} verifyUrl={verifyUrl} />
      <CertificateActions url={verifyUrl} title={`${cert.examCode} readiness certificate`} />
      {mine && user?.isAnonymous && (
        <p className="text-center text-sm text-muted-foreground print:hidden">
          You&apos;re browsing as a guest. <Link href="/sign-up" className="font-medium text-primary-ink hover:underline">Create a free account</Link> so you never lose this certificate.
        </p>
      )}
    </div>
  );
}
