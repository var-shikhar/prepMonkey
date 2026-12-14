// Better Auth server config: email + password, optional Google/GitHub, and
// guest (anonymous) sessions so people can try a quiz before signing up.
// When a guest creates an account, their progress moves with them. Each browser
// keeps one guest account (guest-device.ts), and idle guests are purged daily.
//
// When email is on (src/server/email.ts), an email + password account confirms
// its address with a 6-digit code before it can sign in, and a forgotten password
// is reset with one. The code is typed into the same tab, so a guest's progress
// still moves across when the code signs them in.

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { anonymous, emailOTP } from 'better-auth/plugins';
import { db } from '@/db';
import { account, session, user, verification } from '@/db/schema';
import { mergeGuestIntoUser } from '@/server/account-merge';
import { sendAuthCode, sendExistingAccountNotice } from '@/server/auth-emails';
import { emailEnabled } from '@/server/email';
import { CODE_LENGTH, CODE_TTL_MINUTES } from './auth-codes';
import { GUEST_EMAIL_DOMAIN, guestDevice } from './guest-device';

const adminEmails = new Set(
  (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
);

const socialProviders = {
  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET } }
    : {}),
  ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
    ? { github: { clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET } }
    : {}),
};

export const enabledSocialProviders = Object.keys(socialProviders) as ('google' | 'github')[];

export const auth = betterAuth({
  appName: 'PrepMonkey',
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  // Local dev servers hop ports when 3000 is busy; trust any localhost port outside production.
  trustedOrigins: process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002', 'http://localhost:3003'],
  database: drizzleAdapter(db, { provider: 'pg', schema: { user, session, account, verification } }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true, // ignored while requireEmailVerification is on: the code signs them in
    requireEmailVerification: emailEnabled,
    // With verification on, signing up with a taken address looks like a normal
    // sign-up, so the form never reveals who has an account. The owner is told instead.
    onExistingUserSignUp: async ({ user }) => { await sendExistingAccountNotice(user.email); },
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignIn: true, // signing in to an unconfirmed account sends a fresh code
    autoSignInAfterVerification: true,
  },
  // The email-OTP plugin's passwordless sign-in and email change are not offered.
  disabledPaths: ['/sign-in/email-otp', '/forget-password/email-otp', '/email-otp/request-email-change', '/email-otp/change-email'],
  socialProviders,
  user: {
    deleteUser: { enabled: true },
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'learner', input: false },
    },
  },
  session: {
    // Re-validate against the database at most every 5 minutes.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (data) => ({
          data: { ...data, role: adminEmails.has(String(data.email).toLowerCase()) ? 'admin' : 'learner' },
        }),
      },
    },
  },
  plugins: [
    anonymous({
      emailDomainName: GUEST_EMAIL_DOMAIN,
      generateName: () => 'Guest',
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await mergeGuestIntoUser(anonymousUser.user.id, newUser.user.id);
      },
    }),
    // Guests start through /guest/start, which reuses this browser's guest (see guest-device.ts).
    guestDevice(),
    ...(emailEnabled
      ? [emailOTP({
        otpLength: CODE_LENGTH,
        expiresIn: CODE_TTL_MINUTES * 60,
        storeOTP: 'hashed',
        disableSignUp: true, // codes never create accounts; sign-up is the form
        overrideDefaultEmailVerification: true, // verification sends a code, not a link
        sendVerificationOTP: async ({ email, otp, type }) => { await sendAuthCode(email, otp, type); },
      })]
      : []),
    nextCookies(), // must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
export type SessionUser = Session['user'];
