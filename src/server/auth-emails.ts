// The emails sign-in sends: a 6-digit code to confirm a new account's address, a
// code to reset a forgotten password, and a note to an existing account's owner
// when someone tries to sign up with their address. Each has an HTML and a
// plain-text version. None includes anything a stranger typed (such as the
// name on a sign-up form), so they can't be used to send someone else a message.

import 'server-only';
import { CODE_TTL_MINUTES } from '@/lib/auth-codes';
import { GUEST_EMAIL_DOMAIN } from '@/lib/guest-device';
import { SITE_NAME, siteUrl } from '@/lib/site';
import { sendEmail } from './email';

type CodeType = 'email-verification' | 'forget-password' | 'sign-in' | 'change-email';

/** Links back to the app itself (BETTER_AUTH_URL), so a local server's emails point at localhost. */
const appUrl = (path: string) => `${(process.env.BETTER_AUTH_URL?.trim() || siteUrl()).replace(/\/+$/, '')}${path}`;

/** Guests have made-up addresses on GUEST_EMAIL_DOMAIN; mail to them would only bounce. */
const deliverable = (to: string) => !to.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`);

export async function sendAuthCode(to: string, otp: string, type: CodeType): Promise<boolean> {
  if (!deliverable(to)) return false;
  if (type === 'email-verification') {
    return sendEmail({
      label: 'email verification',
      to,
      subject: `${otp} is your ${SITE_NAME} code`,
      ...render({
        preheader: `Enter it to confirm your email address. It expires in ${CODE_TTL_MINUTES} minutes.`,
        heading: 'Confirm your email',
        intro: [`Enter this code on ${SITE_NAME} to confirm that this email address is yours.`],
        code: otp,
        outro: [`It expires in ${CODE_TTL_MINUTES} minutes and works once.`],
        footer: "If this wasn't you, you can ignore this email. Nobody can use an account with your address without this code.",
      }),
    });
  }
  if (type === 'forget-password') {
    return sendEmail({
      label: 'password reset',
      to,
      subject: `${otp} is your ${SITE_NAME} password reset code`,
      ...render({
        preheader: `Enter it to choose a new password. It expires in ${CODE_TTL_MINUTES} minutes.`,
        heading: 'Reset your password',
        intro: [`Enter this code on ${SITE_NAME} to choose a new password.`],
        code: otp,
        outro: [
          `It expires in ${CODE_TTL_MINUTES} minutes and works once.`,
          'Choosing a new password signs you out everywhere else.',
        ],
        footer: "If you didn't ask to reset your password, you can ignore this email. Your password stays the same.",
      }),
    });
  }
  // Passwordless sign-in and email change are switched off in auth.ts, so their codes are never sent.
  return false;
}

/** Sign-up with a taken address answers like a fresh sign-up (so it never reveals who has an account); the owner gets this. */
export async function sendExistingAccountNotice(to: string): Promise<boolean> {
  if (!deliverable(to)) return false;
  return sendEmail({
    label: 'existing account',
    to,
    subject: `You already have a ${SITE_NAME} account`,
    ...render({
      preheader: 'Sign in instead, or choose a new password if you forgot it.',
      heading: 'You already have an account',
      intro: [
        `Someone just tried to create a ${SITE_NAME} account with this email address, but there's already an account for it.`,
        'If that was you, sign in instead. If you forgot your password, you can choose a new one.',
      ],
      action: { label: 'Sign in', href: appUrl('/sign-in') },
      secondary: { label: 'Reset your password', href: appUrl('/forgot-password') },
      footer: "If this wasn't you, you can ignore this email. Nothing about your account has changed.",
    }),
  });
}

// ---------------------------------------------------------------- layout

type Content = {
  preheader: string;
  heading: string;
  intro: string[];
  code?: string;
  outro?: string[];
  action?: { label: string; href: string };
  secondary?: { label: string; href: string };
  footer: string;
};

// The site's light palette in hex (email clients don't read oklch), and system fonts.
const C = { page: '#f6f1e7', card: '#ffffff', line: '#e9e0cf', ink: '#2e2119', muted: '#7d6c5e', brand: '#d4621c', well: '#fbf7ef' };
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,'Liberation Mono',monospace";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const para = (text: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${C.ink};">${esc(text)}</p>`;

function render(c: Content): { html: string; text: string } {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(c.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${C.card};border:1px solid ${C.line};border-radius:18px;font-family:${SANS};">
<tr><td style="padding:32px 32px 12px;">
<p style="margin:0 0 28px;font-size:16px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">Prep<span style="color:${C.brand};">Monkey</span></p>
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">${esc(c.heading)}</h1>
${c.intro.map(para).join('\n')}
${c.code ? `<p style="margin:22px 0;padding:18px 0;background:${C.well};border:1px solid ${C.line};border-radius:14px;text-align:center;font-family:${MONO};font-size:34px;font-weight:700;letter-spacing:10px;color:${C.ink};">${esc(c.code)}</p>` : ''}
${(c.outro ?? []).map(para).join('\n')}
${c.action ? `<p style="margin:22px 0 14px;"><a href="${esc(c.action.href)}" style="display:inline-block;padding:12px 22px;background:${C.brand};border-radius:12px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">${esc(c.action.label)}</a></p>` : ''}
${c.secondary ? `<p style="margin:0 0 14px;font-size:14px;"><a href="${esc(c.secondary.href)}" style="color:${C.brand};font-weight:600;">${esc(c.secondary.label)}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 32px 28px;border-top:1px solid ${C.line};font-size:12.5px;line-height:1.6;color:${C.muted};">${esc(c.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    c.heading,
    '',
    ...c.intro.flatMap((p) => [p, '']),
    ...(c.code ? [`    ${c.code}`, ''] : []),
    ...(c.outro ?? []).flatMap((p) => [p, '']),
    ...(c.action ? [`${c.action.label}: ${c.action.href}`] : []),
    ...(c.secondary ? [`${c.secondary.label}: ${c.secondary.href}`] : []),
    ...(c.action || c.secondary ? [''] : []),
    '--',
    c.footer,
  ].join('\n');

  return { html, text };
}
