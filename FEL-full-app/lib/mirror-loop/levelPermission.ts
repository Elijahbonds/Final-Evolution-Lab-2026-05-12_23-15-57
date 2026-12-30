/**
 * lib/mirror-loop/levelPermission.ts — quality pass 30 (wave 8), a loose end of item #44: THE LEVEL CHECK ON IPHONES.
 *
 * Safari on iPhone hands a page the phone's tilt only after the page asks, and it only lets a page ask from inside a tap. The
 * capture guide never asked, so its "Phone level" check read "not checked" on every iPhone. This is the asking, and nothing else:
 * the browser's own standard call (DeviceOrientationEvent.requestPermission), made from the athlete's tap on a clearly named
 * button (components/mirror-loop/level-ask.tsx), only while mirrorLoop.captureGuide is on.
 *
 * Saying no leaves the check "not checked", which costs no trust and blocks nothing. A browser that needs no asking (Android,
 * desktop) is never shown the button. The tilt is two angles, read on the device by the guide and dropped: nothing is stored or
 * sent, here or there.
 */

/** The one browser object this reads. A test passes a plain object. */
export interface MotionWindow { DeviceOrientationEvent?: { requestPermission?: unknown } | null }

const browser = (): MotionWindow | null => (typeof window === 'undefined' ? null : (window as unknown as MotionWindow));

/** True only where the browser will not share the tilt until the page asks (iPhone and iPad Safari). */
export function motionAskNeeded(win: MotionWindow | null = browser()): boolean {
  try { return typeof win?.DeviceOrientationEvent?.requestPermission === 'function'; } catch { return false; }
}

export type MotionAnswer = 'granted' | 'denied';

/**
 * Ask the browser. MUST be called straight from a tap: the browser's call is made before anything is awaited, because Safari
 * refuses a request that does not come from a user's own gesture. Anything but a plain "granted" (a no, a thrown error, a browser
 * with nothing to ask) is 'denied': the check stays "not checked".
 */
export function askMotion(win: MotionWindow | null = browser()): Promise<MotionAnswer> {
  let asked: unknown;
  try {
    const ask = win?.DeviceOrientationEvent?.requestPermission;
    if (typeof ask !== 'function') return Promise.resolve('denied');
    asked = (ask as () => unknown).call(win!.DeviceOrientationEvent);
  } catch { return Promise.resolve('denied'); }
  return Promise.resolve(asked).then((a) => (a === 'granted' ? 'granted' : 'denied'), () => 'denied' as const);
}

export const LEVEL_ASK_COPY = {
  button: 'Turn on the level check',
  why: 'Your phone will ask if this page may read its tilt. It is read on this phone and never sent.',
  denied: 'Level check left off. Nothing else changes.',
} as const;
