import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isBirthDateEnabled } from '@/lib/flags';
import { addBirthday, birthdayWouldMatter, prismaBirthStore } from '@/lib/age/accountBirth';

export const dynamic = 'force-dynamic';

/**
 * An account that has only a birth year adds its birthday (owner, 2026-12-26: "Build everything up to the database
 * step"). Every method is a 404 while BIRTH_DATE_ENABLED is off. The rules are lib/age/accountBirth.ts addBirthday:
 * month and day only, in the year already on file, set once.
 *   GET   { ask }                 would a birthday change anything for this account today? Never the year or the date.
 *   POST  { month, day }          200 { ok, adult } | 400 bad_date | 409 already | 403 | 503 not_ready
 * No response, log line or error from this route carries the year, the date or an age.
 */
const STATUS = { off: 404, no_year: 409, under_13: 403, already: 409, bad_date: 400, not_ready: 503 } as const;

async function userId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  return typeof id === 'string' && id ? id : null;
}

export async function GET() {
  if (!isBirthDateEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const id = await userId();
  if (!id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const store = prismaBirthStore(prisma);
  const year = await store.readYear(id);
  const hasDate = (await store.readDate(id)) !== null;
  return NextResponse.json({ ask: birthdayWouldMatter(year, hasDate) });
}

export async function POST(req: Request) {
  if (!isBirthDateEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const id = await userId();
  if (!id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { month?: unknown; day?: unknown } | null;
  const r = await addBirthday(prismaBirthStore(prisma), id, { month: body?.month, day: body?.day }, { dateOn: true });
  if (!r.ok) return NextResponse.json({ error: r.why }, { status: STATUS[r.why] });
  return NextResponse.json({ ok: true, adult: r.adult });
}
