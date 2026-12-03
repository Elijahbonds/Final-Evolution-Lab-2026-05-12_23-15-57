// lib/coach-business/feeCardViewer.ts — PASSION-7: who is looking at the fee card, decided on the server. The page reads the session and
// the cookie jar (so it visibly establishes who is asking); this turns them into one band. Signed in: the account's own birth year (one
// column, explicit select) decides. Signed out: a browser carrying an age-block cookie is refused, anyone else is a visitor. Server only.
import 'server-only';
import { prisma } from '@/lib/db';
import { AGE_BLOCK_COOKIE } from '@/lib/privacy/ageScreen';
import { hasTryMinorFlag } from '@/lib/privacy/tryMinorFlag';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { bandForDobYear, type ViewerBand } from './feeCard';

export type CookieJar = { get(name: string): { value?: string } | undefined };

export async function feeCardBand(session: { user?: unknown } | null | undefined, jar: CookieJar): Promise<ViewerBand> {
  if (session) {
    const id = (session.user as { id?: string } | undefined)?.id;
    if (!id || typeof id !== 'string') return 'no_user';
    return bandForDobYear(await readDobYear(prisma, id, 'fee_card'));
  }
  return jar.get(AGE_BLOCK_COOKIE) || hasTryMinorFlag(jar) ? 'flagged' : 'anon';
}
