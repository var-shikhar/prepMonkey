import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, ShieldX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { certificateShareTitle } from '@/components/seo/certificate-og';
import { SITE_NAME } from '@/lib/site';
import { getCertificate } from '@/server/certificates';

// A result about one person: useful to whoever holds the code, not to search engines. The share
// title (what LinkedIn and WhatsApp show above the card) names them as "Ada L." at most.
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const share = await certificateShareTitle((await params).code);
  const robots = { index: false, follow: true };
  if (!share) return { title: 'Certificate verification', robots };
  const description = `Verified PrepMonkey readiness certificate: ${share.cert.scaled} on a full ${share.cert.examCode} practice exam (pass mark ${share.cert.passing}).`;
  return { title: share.title, description, robots, openGraph: { title: share.title, description, siteName: SITE_NAME, type: 'website' } };
}

export default async function VerifyCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const cert = await getCertificate(decodeURIComponent(code));
  if (!cert) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
        <ShieldX className="mx-auto size-12 text-destructive" />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em]">No certificate with that code</h1>
        <p className="mt-2 text-muted-foreground">Check the code for typos. Codes look like <span className="font-mono">CM-XXXXX-XXXXX</span>.</p>
        <Button asChild variant="outline" className="mt-6"><Link href="/verify">Try another code</Link></Button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <div className="glass rounded-3xl p-6 text-center sm:p-8">
        <BadgeCheck className="mx-auto size-12 text-success" />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.03em]">Valid certificate</h1>
        <dl className="mt-6 grid gap-3 text-left text-sm">
          <Row label="Candidate" value={cert.candidateName} />
          <Row label="Exam" value={`${cert.examCode} · ${cert.examTitle}`} />
          <Row label="Score" value={`${cert.scaled} (pass mark ${cert.passing} of ${cert.scaleMax.toLocaleString()})`} />
          <Row label="Difficulty" value={cert.difficultyLabel} />
          <Row label="Issued" value={new Date(cert.issuedAt).toLocaleDateString(undefined, { dateStyle: 'long' })} />
          <Row label="Code" value={cert.id} mono />
        </dl>
        <Button asChild variant="outline" className="mt-6"><Link href={`/certificates/${cert.id}`}>View certificate</Link></Button>
        <p className="mt-4 text-xs text-muted-foreground">PrepMonkey readiness certificates confirm a passing score on a full practice exam. They are not official vendor credentials.</p>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-hairline pb-2 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? 'text-right font-mono font-semibold' : 'text-right font-medium'}>{value}</dd>
    </div>
  );
}
