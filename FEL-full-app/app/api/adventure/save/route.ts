import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAdventureCloudSaveEnabled } from '@/lib/flags';
import { NOT_FOUND, getAdventureCloudSave, putAdventureCloudSave, type CloudAnswer } from '@/lib/babylon/adventure/save/cloudRoute';
import { adventureSaveDeps, sessionUserId } from '@/lib/babylon/adventure/save/cloudDeps';

export const dynamic = 'force-dynamic';

const send = (a: CloudAnswer) => NextResponse.json(a.body, { status: a.status, headers: a.headers });
const signedIn = async () => sessionUserId(await getServerSession(authOptions));

/**
 * STORY CLOUD SAVE (owner 2026-12-03; docs/CLOUD-SAVE-OWNER-STEPS.md). The signed-in VERIFIED ADULT's Adventure save, one per
 * account (the AdventureSave table). The logic is lib/babylon/adventure/save/cloudRoute.ts:
 *   GET               → { account, save, rev }            (save and rev null when there is none)
 *   PUT { baseRev, save } → { account, rev } | 409 { error: 'conflict', account, current }
 * A teen, an unknown age or a missing birth year: 403 device_only (the save stays on the device). A guest: 401.
 * ADVENTURE_CLOUD_SAVE_ENABLED off (the default): both verbs are a 404, checked before the session is read.
 */
export async function GET() {
  if (!isAdventureCloudSaveEnabled()) return send(NOT_FOUND);
  return send(await getAdventureCloudSave(adventureSaveDeps(await signedIn())));
}

export async function PUT(req: Request) {
  if (!isAdventureCloudSaveEnabled()) return send(NOT_FOUND);
  const userId = await signedIn();
  const text = await req.text().catch(() => '');
  return send(await putAdventureCloudSave(adventureSaveDeps(userId), text));
}
