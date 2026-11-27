// Daily cron (vercel.json): deletes guest accounts left idle for a week.
// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; without the secret set the route is closed.

import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { purgeIdleGuests } from '@/server/guests';

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const deleted = await purgeIdleGuests();
  console.info(`[cron] purged ${deleted} idle guest account(s)`);
  return NextResponse.json({ deleted });
}
