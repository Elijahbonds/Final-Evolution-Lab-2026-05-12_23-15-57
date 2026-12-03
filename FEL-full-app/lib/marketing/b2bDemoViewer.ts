// lib/marketing/b2bDemoViewer.ts — PASSION-6: who is asking, decided on the server for the demo page and its intake route.
// The caller reads the session and the cookie jar (so each one visibly establishes who is calling); this turns them into one band.
// Signed in: the account's own birth year (one column) decides. Signed out: a browser carrying an age-block cookie is refused,
// anyone else is a visitor (the form's own "I am 18 or older" box is then the answer). Server only.
import 'server-only';
import { prisma } from '@/lib/db';
import { AGE_BLOCK_COOKIE } from '@/lib/privacy/ageScreen';
import { hasTryMinorFlag } from '@/lib/privacy/tryMinorFlag';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { bandForDobYear, type ViewerBand } from './b2bDemo';

export type CookieJar = { get(name: string): { value?: string } | undefined };

export async function viewerBand(session: { user?: unknown } | null | undefined, jar: CookieJar): Promise<ViewerBand> {
  if (session) {
    const id = (session.user as { id?: string } | undefined)?.id;
    if (!id || typeof id !== 'string') return 'no_user';
    return bandForDobYear(await readDobYear(prisma, id, 'b2b_demo'));
  }
  return jar.get(AGE_BLOCK_COOKIE) || hasTryMinorFlag(jar) ? 'flagged' : 'anon';
}
