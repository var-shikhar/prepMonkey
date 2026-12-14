// Transactional email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// Without RESEND_API_KEY, development prints each email to the server console
// instead of sending it, so sign-up works locally with no setup. Production
// without a key switches email off (emailEnabled), and with it email
// verification and password reset (see src/lib/auth.ts).

import 'server-only';

export const emailEnabled = Boolean(process.env.RESEND_API_KEY?.trim()) || process.env.NODE_ENV !== 'production';

/** Resend's shared test sender: it only delivers to the address that owns the Resend account. */
const TEST_SENDER = 'PrepMonkey <onboarding@resend.dev>';

/** `label` names the email in logs, which never see the subject (it can hold a sign-in code). */
export type Email = { label: string; to: string; subject: string; html: string; text: string };

/** Sends one email. Never throws: failures are logged as "[email]" lines and reported as false. */
export async function sendEmail(email: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    if (process.env.NODE_ENV === 'production') return false;
    console.info(`[email] RESEND_API_KEY is not set, so this was printed, not sent.\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return true;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM?.trim() || TEST_SENDER,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    console.error(`[email] Resend refused the ${email.label} email (HTTP ${res.status}): ${await res.text()}`);
  } catch (err) {
    console.error(`[email] Could not reach Resend for the ${email.label} email:`, err);
  }
  return false;
}
