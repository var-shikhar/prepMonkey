import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection } from '@/components/legal/legal-page';
import { GUEST_IDLE_DAYS } from '@/server/guests';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What PrepMonkey collects, why, who else handles it, what others can see, and how to delete it.',
  alternates: { canonical: '/about/privacy' },
};

// Every statement here is checked against the code that does it. When a feature changes what it
// stores or shares, update this page in the same change.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" intro="What PrepMonkey collects, why, who else handles it, and how to delete it." updated="29 November 2026">
      <LegalSection id="who" title="Who we are">
        <p>
          PrepMonkey (prepmonkey.in) is an independent project run by Shikhar Varshney, an individual based in India. It is not a company.
          For anything about your data, write to <a href="mailto:shikharvarshney10@gmail.com">shikharvarshney10@gmail.com</a>.
        </p>
        <p>
          Grievance officer (for users in India): Shikhar Varshney, <a href="mailto:shikharvarshney10@gmail.com">shikharvarshney10@gmail.com</a>. We acknowledge complaints within 24 hours and resolve them within 15 days.
        </p>
      </LegalSection>

      <LegalSection id="collect" title="What we collect">
        <ul>
          <li><strong>Your account:</strong> your name and email, and a password hash if you sign up with email. If you sign in with Google or GitHub, we receive your name, email and profile picture from them.</li>
          <li><strong>Sign-in sessions:</strong> a session record with the IP address and browser (user agent) it was created from, so you stay signed in and we can spot misuse.</li>
          <li><strong>Your practice:</strong> the questions you were given, your answers, flags, time per question, scores, readiness, spaced-review schedule, saved questions, study plans, exam dates and notes.</li>
          <li><strong>Progress and rewards:</strong> daily activity, XP, streaks, badges and quests.</li>
          <li><strong>Timed-mock integrity checks:</strong> during a timed mock we count how often you leave the tab or window and exit full screen. The counts appear on your result, and on team assignments the team&apos;s managers can see them.</li>
          <li><strong>AI mock interviews:</strong> your answers, the transcript and the scores. Questions you ask the AI tutor are sent to our AI provider to answer, but we don&apos;t save them.</li>
          <li><strong>Feedback and support:</strong> reviews, support tickets and question reports you send, with the page they came from.</li>
          <li><strong>Teams, challenges and certificates:</strong> teams you create or join, challenges you create or take, and certificates you earn (with the name you chose to print on them).</li>
          <li><strong>Payments:</strong> if you upgrade, your plan and a Stripe customer reference. Card details go to Stripe, never to us.</li>
        </ul>
      </LegalSection>

      <LegalSection id="guests" title="Trying PrepMonkey as a guest">
        <p>
          A guest gets an anonymous account with the same practice data as above, and a signed cookie that lets this browser return to the same guest.
          If you create an account, your guest progress moves into it. Guests with no sign-in and no activity for {GUEST_IDLE_DAYS} days are deleted automatically,
          with everything they stored, in a nightly clean-up.
        </p>
      </LegalSection>

      <LegalSection id="why" title="Why we use it">
        <ul>
          <li>To run the service: score attempts, estimate readiness, schedule reviews, build study plans and issue certificates.</li>
          <li>To show progress and rankings: streaks, badges, XP and leaderboards.</li>
          <li>To answer you: support tickets, feedback and question reports.</li>
          <li>To keep it working and secure: sign-in, abuse prevention and fixing errors.</li>
          <li>To bill you, if you choose a paid plan.</li>
        </ul>
        <p>We do not sell your data, and we do not show ads.</p>
      </LegalSection>

      <LegalSection id="visible" title="What other people can see">
        <ul>
          <li><strong>Leaderboards</strong> show your first name and last initial (for example &ldquo;Ada L.&rdquo;), your score tier and XP. Turn off &ldquo;Show me on leaderboards&rdquo; in <Link href="/settings" className="text-primary hover:underline">Settings</Link> to leave every board.</li>
          <li><strong>Challenges</strong> you create carry your first name, and their boards show the first names and scores of everyone who took them. Anyone with the link can open a challenge.</li>
          <li><strong>Certificates</strong> show the name you chose, the exam, score and date to anyone with the link or verification code. Search engines are asked not to index them.</li>
          <li><strong>Teams:</strong> team managers see members&apos; names, emails, assignment scores and integrity counts. Other members see names.</li>
          <li><strong>Anonymous feedback:</strong> if you tick &ldquo;Hide my name from the team&rdquo; on a support ticket (guest tickets always are), the people reading it don&apos;t see your name or email. It stays linked to your account so we can limit spam.</li>
        </ul>
      </LegalSection>

      <LegalSection id="processors" title="Services that handle data for us">
        <ul>
          <li><strong>Vercel</strong> hosts the site. Vercel Web Analytics and Speed Insights measure page views and page speed without advertising cookies.</li>
          <li><strong>Neon</strong> hosts the Postgres database where everything above is stored.</li>
          <li><strong>Our AI provider</strong> (an external AI model provider, which may process data in the United States) receives the question, your message or your interview answers when you use an AI feature, to write a reply. Nothing is sent to it unless you use one.</li>
          <li><strong>Google and GitHub</strong>, only if you choose to sign in with them.</li>
          <li><strong>Stripe</strong>, only if you upgrade, to take and manage payments.</li>
        </ul>
        <p>
          These services may process data outside your country. Our database is hosted by Neon in the United States (AWS, US East), and Vercel serves the site from its global network.
        </p>
      </LegalSection>

      <LegalSection id="cookies" title="Cookies and storage on your device">
        <ul>
          <li><strong>Sign-in cookies</strong> keep you signed in. They are needed for the site to work.</li>
          <li><strong>A guest cookie</strong> (signed, 30 days) brings this browser back to the same guest account.</li>
          <li><strong>Local storage</strong> remembers your theme, practice preferences and whether you dismissed the install banner. It stays in your browser.</li>
        </ul>
        <p>We don&apos;t use advertising or cross-site tracking cookies.</p>
      </LegalSection>

      <LegalSection id="retention" title="How long we keep it">
        <ul>
          <li>Your account and practice history: until you delete your account.</li>
          <li>Idle guest accounts: deleted after {GUEST_IDLE_DAYS} days without activity.</li>
          <li>Feedback, support tickets and question reports: kept after you delete your account so we can act on them, but no longer linked to you.</li>
          <li>Server logs and backups: kept by our hosting providers for up to 30 days, then deleted.</li>
        </ul>
      </LegalSection>

      <LegalSection id="choices" title="Your choices and rights">
        <ul>
          <li><strong>Delete your account</strong> at any time in <Link href="/settings" className="text-primary hover:underline">Settings</Link>. This deletes your profile, attempts, progress, interviews, certificates, challenges you created and sessions straight away.</li>
          <li><strong>Leave leaderboards</strong> with the switch in Settings.</li>
          <li><strong>Change your name</strong> in Settings. Certificates keep the name you printed on them.</li>
          <li>
            You can ask for a copy of your data, a correction, or deletion, and you can withdraw consent, by writing to <a href="mailto:shikharvarshney10@gmail.com">shikharvarshney10@gmail.com</a>. We reply within 30 days.
            Depending on where you live (for example India&apos;s Digital Personal Data Protection Act, or the GDPR in the EU and UK) you may have further rights,
            including complaining to your data protection authority.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="children" title="Children">
        <p>PrepMonkey is meant for adults preparing for certifications and job interviews. You must be 18 or older to use it, or have a parent or guardian&apos;s consent if you are younger. If you believe a child under 18 has signed up without that consent, write to <a href="mailto:shikharvarshney10@gmail.com">shikharvarshney10@gmail.com</a> and we will delete the account.</p>
      </LegalSection>

      <LegalSection id="changes" title="Changes">
        <p>If we change what we collect or who we share it with, we&apos;ll update this page and the date at the top.</p>
      </LegalSection>
    </LegalPage>
  );
}
