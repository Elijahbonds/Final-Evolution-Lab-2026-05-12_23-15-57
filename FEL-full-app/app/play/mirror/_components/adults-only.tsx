// quality pass 6, item #43: what an under-18 or unknown-age account sees in place of the Mirror when the owner turns
// MIRROR_CAMERA_ADULTS_ONLY on (lib/mirror/cameraAgeGate.ts; off by default, so nobody sees this today). No camera, no camera
// ask, no number. The words are the Quick Screen's own for the same moment (lib/screen/copy.ts), already reviewed.
import Link from 'next/link';
import { Title } from '@/components/ui/fel/title';
import { KID_NO_CAMERA_BODY, KID_NO_CAMERA_TITLE } from '@/lib/screen/copy';

export const MIRROR_ADULTS_ONLY_BACK = 'Back to Train';

export function MirrorAdultsOnly() {
  return (
    <main data-mirror-adults-only className="mx-auto max-w-md px-4 pt-10 text-white">
      <section className="rounded-3xl border border-fel-wire-15 bg-white/[0.04] p-5">
        <Title kind="sheet">{KID_NO_CAMERA_TITLE}</Title>
        <p className="mt-2 text-[16px] leading-snug text-fel-white-75">{KID_NO_CAMERA_BODY}</p>
      </section>
      <Link href="/train" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md border border-fel-wire-20 px-4 text-[16px] font-bold">{MIRROR_ADULTS_ONLY_BACK}</Link>
    </main>
  );
}
