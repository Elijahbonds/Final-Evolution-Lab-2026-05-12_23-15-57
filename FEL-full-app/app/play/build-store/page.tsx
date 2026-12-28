import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { isBuildStoreV1Enabled } from '@/lib/build-store-v1/flags';
import { buildStoreAccess } from '@/lib/build-store-v1/gate';
import { BUILD_STORE_COPY } from '@/lib/build-store-v1/catalog';
import { BuildStoreRoom } from '@/components/build-store-v1/build-store-room';

export const dynamic = 'force-dynamic';
export const metadata = { title: BUILD_STORE_COPY.metaTitle };

/**
 * FEL Build Store V1 — Server-side gated 1-room store (Cyber C-11 & C-12):
 *   - FEL_BUILD_STORE_V1_ENABLED !== '1' -> 404 before any session or DB read
 *   - signed-out visitor                 -> redirect to login
 *   - under 13 (from DB User.dobYear)    -> 404 (including direct URL)
 *   - unknown age                        -> age prompt, never the store
 *   - 13+ (teen or verified adult)       -> free V1 store (V1.2 paid & Section 6 remain OFF & unrendered)
 */
export default async function BuildStorePage() {
  if (!isBuildStoreV1Enabled()) notFound();
  const session = await getServerSession(authOptions);
  const me = (session?.user as { id?: string } | undefined)?.id;
  if (!me) redirect(loginPath('/play/build-store'));
  const access = buildStoreAccess({
    storeOn: true,
    dobYear: await readDobYear(prisma, me, 'build_store_v1_page'),
  });
  if (access.kind === 'not-found') notFound();
  return <BuildStoreRoom agePrompt={access.kind === 'age-prompt'} />;
}
