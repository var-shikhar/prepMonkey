// One guest account per browser. "Try it as a guest" calls POST /api/auth/guest/start
// instead of Better Auth's /sign-in/anonymous, which makes a new user row on every call.
// The first call creates the guest and remembers its id in a signed, httpOnly cookie;
// later calls from the same browser (after "Leave guest session", or once the session
// has expired) sign back into that same guest, so its progress is still there.
// Guests left idle are deleted by purgeIdleGuests (src/server/guests.ts).

import { randomUUID } from 'node:crypto';
import type { BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthEndpoint, getSessionFromCtx } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';

export const GUEST_EMAIL_DOMAIN = 'guest.quizzmonkey.app';
const COOKIE = 'pm_guest';
/** Longer than the idle purge window, so the cookie never outlives a guest by much. */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export const guestDevice = () =>
  ({
    id: 'guest-device',
    endpoints: {
      startGuest: createAuthEndpoint('/guest/start', { method: 'POST' }, async (ctx) => {
        const current = await getSessionFromCtx(ctx, { disableRefresh: true });
        if (current?.user.isAnonymous) return ctx.json({ resumed: true });
        if (current) throw new APIError('BAD_REQUEST', { message: 'You are already signed in.' });

        const adapter = ctx.context.internalAdapter;
        const rememberedId = await ctx.getSignedCookie(COOKIE, ctx.context.secret);
        const remembered = rememberedId ? await adapter.findUserById(rememberedId) : null;
        const resumed = Boolean(remembered && (remembered as { isAnonymous?: boolean }).isAnonymous);

        const guest = resumed
          ? remembered!
          : await adapter.createUser({
            email: `temp-${randomUUID()}@${GUEST_EMAIL_DOMAIN}`,
            emailVerified: false,
            isAnonymous: true,
            name: 'Guest',
            createdAt: new Date(),
            updatedAt: new Date(),
          }, { method: 'anonymous' });
        if (!guest) throw new APIError('INTERNAL_SERVER_ERROR', { message: 'Could not start a guest session.' });

        const session = await adapter.createSession(guest.id);
        if (!session) throw new APIError('INTERNAL_SERVER_ERROR', { message: 'Could not start a guest session.' });
        await setSessionCookie(ctx, { session, user: guest });
        await ctx.setSignedCookie(COOKIE, guest.id, ctx.context.secret, {
          httpOnly: true,
          sameSite: 'lax',
          secure: process.env.NODE_ENV === 'production',
          path: '/',
          maxAge: COOKIE_MAX_AGE,
        });
        return ctx.json({ resumed });
      }),
    },
  }) satisfies BetterAuthPlugin;
