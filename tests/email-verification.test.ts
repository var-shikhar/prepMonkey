import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

// Email verification and password reset with 6-digit codes, through Better Auth's
// real HTTP handler on PGlite. Emails are captured instead of sent.
process.env.BETTER_AUTH_SECRET = 'test-secret-for-email-verification-0123456789';
process.env.BETTER_AUTH_URL = 'http://localhost:3000';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ set: () => {}, get: () => undefined }), headers: async () => new Headers() }));
vi.mock('@/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  return { db: drizzle({ client: new PGlite(), schema, casing: 'snake_case' }), schema, usingPglite: () => true };
});
const sent: { label: string; to: string; subject: string; text: string }[] = [];
vi.mock('@/server/email', () => ({
  emailEnabled: true,
  sendEmail: async (email: { label: string; to: string; subject: string; text: string }) => { sent.push(email); return true; },
}));

const { db } = await import('@/db');
const { activityDay, user } = await import('@/db/schema');
const { eq, sql } = await import('drizzle-orm');
const { auth } = await import('@/lib/auth');

const ORIGIN = 'http://localhost:3000';

/** A browser: keeps the cookies Better Auth sets and sends them back. */
function browser() {
  const jar = new Map<string, string>();
  return async function call(path: string, body?: unknown) {
    const res = await auth.handler(new Request(`${ORIGIN}/api/auth${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/json',
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';');
      const [name, ...rest] = pair.split('=');
      if (attrs.some((a) => /max-age=0\b/i.test(a.trim()))) jar.delete(name.trim());
      else jar.set(name.trim(), rest.join('='));
    }
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  };
}

/** The code in the newest email of this kind to this address. */
function lastCode(to: string, label: string) {
  const email = sent.findLast((e) => e.to === to && e.label === label);
  const code = email?.subject.match(/^(\d{6}) is your/)?.[1];
  if (!code) throw new Error(`no ${label} code sent to ${to}`);
  return code;
}

const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

beforeAll(async () => {
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  await migrate(db as never, { migrationsFolder: 'drizzle' });
});

beforeEach(() => { sent.length = 0; });

describe('sign-up with email verification', () => {
  const email = 'nina@example.com';
  const password = 'correct horse battery';

  test('sign-up emails a code and does not sign in', async () => {
    const call = browser();
    const res = await call('/sign-up/email', { email, password, name: 'Nina' });
    expect(res.status).toBe(200);
    expect(res.data.token).toBeNull();
    expect(sent.map((e) => e.label)).toEqual(['email verification']);
    expect(sent[0].text).not.toContain('Nina'); // nothing the sign-up form typed goes into the email
    expect((await call('/get-session')).data).toBeNull();
    const [row] = await db.select().from(user).where(eq(user.email, email));
    expect(row.emailVerified).toBe(false);
  });

  test('signing in before confirming is refused and sends a fresh code', async () => {
    const res = await browser()('/sign-in/email', { email, password });
    expect(res.status).toBe(403);
    expect(res.data.code).toBe('EMAIL_NOT_VERIFIED');
    expect(sent.map((e) => e.label)).toEqual(['email verification']);
  });

  test('a wrong code is refused; the right one confirms the email and signs in', async () => {
    const call = browser();
    await call('/email-otp/send-verification-otp', { email, type: 'email-verification' });
    const code = lastCode(email, 'email verification');

    const bad = await call('/email-otp/verify-email', { email, otp: wrong(code) });
    expect(bad.status).toBe(400);
    expect(bad.data.code).toBe('INVALID_OTP');

    const ok = await call('/email-otp/verify-email', { email, otp: code });
    expect(ok.status).toBe(200);
    expect(ok.data.token).toBeTruthy();
    expect((await call('/get-session')).data.user.email).toBe(email);
    const [row] = await db.select().from(user).where(eq(user.email, email));
    expect(row.emailVerified).toBe(true);

    expect((await browser()('/sign-in/email', { email, password })).status).toBe(200);
  });

  test('signing up with a taken email looks the same, and tells the owner instead', async () => {
    const res = await browser()('/sign-up/email', { email, password: 'some other password', name: 'Mallory' });
    expect(res.status).toBe(200);
    expect(res.data.token).toBeNull();
    expect(sent.map((e) => e.label)).toEqual(['existing account']);
    expect(sent[0].text).toContain('http://localhost:3000/forgot-password');
    expect((await browser()('/sign-in/email', { email, password: 'some other password' })).status).toBe(401);
  });
});

describe('password reset with a code', () => {
  const email = 'omar@example.com';

  test('the code sets a new password and signs out other sessions', async () => {
    const owner = browser();
    await owner('/sign-up/email', { email, password: 'first password 1', name: 'Omar' });
    await owner('/email-otp/verify-email', { email, otp: lastCode(email, 'email verification') });
    expect((await owner('/get-session')).data?.user.email).toBe(email);

    const call = browser();
    expect((await call('/email-otp/request-password-reset', { email })).status).toBe(200);
    const code = lastCode(email, 'password reset');
    expect((await call('/email-otp/reset-password', { email, otp: wrong(code), password: 'second password 2' })).status).toBe(400);
    expect((await call('/email-otp/reset-password', { email, otp: code, password: 'second password 2' })).status).toBe(200);

    expect((await call('/sign-in/email', { email, password: 'first password 1' })).status).toBe(401);
    expect((await call('/sign-in/email', { email, password: 'second password 2' })).status).toBe(200);
    // Revoked in the database; the session cookie cache (auth.ts) can still vouch for it for up to 5 minutes.
    expect((await owner('/get-session?disableCookieCache=true')).data).toBeNull();
  });

  test('an unknown email gets the same answer and no email', async () => {
    const res = await browser()('/email-otp/request-password-reset', { email: 'nobody@example.com' });
    expect(res.status).toBe(200);
    expect(sent).toEqual([]);
  });
});

describe('guests and switched-off paths', () => {
  test("a guest's progress moves to the account once its code is entered", async () => {
    const call = browser();
    expect((await call('/guest/start', {})).status).toBe(200);
    const guestId = (await call('/get-session')).data.user.id;
    await db.insert(activityDay).values({ userId: guestId, day: '2026-12-01', xp: 40, items: 4 });

    const email = 'gita@example.com';
    await call('/sign-up/email', { email, password: 'guest to account', name: 'Gita' });
    expect((await call('/get-session')).data.user.id).toBe(guestId); // still the guest until the code

    await call('/email-otp/verify-email', { email, otp: lastCode(email, 'email verification') });
    const me = (await call('/get-session')).data.user;
    expect(me.email).toBe(email);
    expect(me.isAnonymous).toBeFalsy();
    expect(await db.select().from(user).where(eq(user.id, guestId))).toEqual([]);
    const [day] = await db.select().from(activityDay).where(eq(activityDay.userId, me.id));
    expect(day.xp).toBe(40);
  });

  test('codes never go to guest addresses, and passwordless sign-in is off', async () => {
    const call = browser();
    await call('/guest/start', {});
    const guestEmail = (await call('/get-session')).data.user.email;
    await call('/email-otp/send-verification-otp', { email: guestEmail, type: 'email-verification' });
    await call('/email-otp/send-verification-otp', { email: 'nina@example.com', type: 'sign-in' });
    expect(sent).toEqual([]);
    expect((await browser()('/sign-in/email-otp', { email: 'nina@example.com', otp: '000000' })).status).toBe(404);
  });
});

test('the migration trusts existing accounts, not guests', async () => {
  await db.insert(user).values([
    { id: 'old-1', name: 'Old', email: 'old@example.com', emailVerified: false },
    { id: 'guest-1', name: 'Guest', email: 'temp-1@guest.quizzmonkey.app', emailVerified: false, isAnonymous: true },
  ]);
  await db.execute(sql.raw(readFileSync('drizzle/0012_verify_existing_emails.sql', 'utf8')));
  const rows = await db.select({ id: user.id, emailVerified: user.emailVerified }).from(user).where(sql`${user.id} in ('old-1', 'guest-1')`);
  expect(Object.fromEntries(rows.map((r) => [r.id, r.emailVerified]))).toEqual({ 'old-1': true, 'guest-1': false });
});
