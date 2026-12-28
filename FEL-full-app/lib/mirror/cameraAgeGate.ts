// cameraAgeGate — quality pass 6, item #43: an 18+ rule for the Mirror's camera, BUILT AND OFF, waiting on the owner.
//
// WHY IT EXISTS. Plan item #43 says Mirror, Quick Screen and Measure must enforce 18+ before the camera opens. The Quick Screen
// and Measure do (lib/screen/store.ts cameraAllowed, read by assess-app.tsx startCamera). THE MIRROR DOES NOT, and that is a
// recorded decision, not a slip: app/play/mirror/page.tsx, "THE MIRROR RUNS ON THE DEVICE FOR EVERYONE" (R-HEALTH-CLIENT, FE PM
// 2026-09-30; owner 2026-09-29), and owner decision 1 of 2026-10-07 keeps an under-18's Mirror progress on the device. An
// under-18 or unknown-age account therefore reaches the Mirror's camera today (nothing of theirs is saved or sent).
//
// The two decisions disagree, and this pass does not pick one. This is the rule #43 describes, ready behind a SERVER switch:
//
//   MIRROR_CAMERA_ADULTS_ONLY unset (the default)   the Mirror exactly as it is today.
//   MIRROR_CAMERA_ADULTS_ONLY=1                     only a verified adult (the database's birth year, more than 18 years: the same
//                                                   strict rule as every save gate) gets the Mirror. Under 18, no birth year, an
//                                                   unreadable year or a failed read get a camera-free card: the harness, and with
//                                                   it the only getUserMedia call, is never rendered.
//
// A server env flag, not a feel knob: an age rule must not be something a browser panel can turn off. Fails closed when on:
// anything that is not exactly "an adult" is refused.
//
// Pure but for reading the one env name.
import type { YouthGate } from './screenCorrectives';

export const MIRROR_CAMERA_ADULTS_ONLY_ENV = 'MIRROR_CAMERA_ADULTS_ONLY';

/** The switch, read the way lib/flags.ts reads every env switch (1 / true / on / yes). Default OFF. */
export function mirrorCameraAdultsOnly(env: Record<string, string | undefined> = process.env): boolean {
  const v = (env[MIRROR_CAMERA_ADULTS_ONLY_ENV] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

export type MirrorCameraAnswer = 'open' | 'refused';

/**
 * Whether the Mirror (and so its camera) is rendered for this account. `youth` is youthGateFor(User.dobYear): null is a verified
 * adult; 'minor' and 'unknownAge' are not. With the switch on, ONLY null opens it: any other value, a missing one included, is
 * refused.
 */
export function mirrorCameraAnswer(youth: YouthGate | undefined, adultsOnly: boolean): MirrorCameraAnswer {
  if (!adultsOnly) return 'open';
  return youth === null ? 'open' : 'refused';
}
