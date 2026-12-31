// THE SLINGSHOT ON A PHONE (lane/touch-3v3, 2026-12-30). The kickoff return's meter said "SLINGSHOT READY — L1" on every device, and a
// phone has no L1. Now it names the device's own button, and behind touch.footballSling the TRUCK button is SLING while the meter is full
// (one press fires it and empties the meter, so TRUCK is back at once). No new button; the press is the pad's own L1.
import { feel } from '@/lib/feel-panel/feel';
import { PAD_LABELS, type PadFamily } from '@/lib/input/padLabels';
import type { ControlsDevice } from '@/lib/ui/controlsScreen';
import type { VerbButton } from './modeVerbs';

/** touch.footballSling: 1 = TRUCK reads SLING while the meter is full; 0 = no button for it on a phone, as before. */
export const FOOTBALL_SLING_BUTTON = 1;   // 1 since 2026-12-31: played with real touches in the real mode (scripts/probes/touch-3v3/sling.mjs)
export const footballSlingOn = (): boolean => feel('touch.footballSling', FOOTBALL_SLING_BUTTON) >= 0.5;
const FULL = 100;

/** The full meter's words. On a phone without the button there is nothing to press, so it only keeps its name. */
export function slingReadyLabel(device: ControlsDevice, family: PadFamily | null = null): string {
  if (device === 'touch') return footballSlingOn() ? 'SLINGSHOT READY — SLING' : 'SLINGSHOT';
  return `SLINGSHOT READY — ${PAD_LABELS[device === 'keys' ? 'keyboard' : family ?? 'generic'].L1}`;
}
/** `keep` on both faces: the button never changes under a finger (TouchOverlay Verb). */
export function footballSlingOverrides(meter: unknown): { B: Partial<VerbButton> } | undefined {
  if (!footballSlingOn() || typeof meter !== 'number') return undefined;
  return meter >= FULL ? { B: { label: 'SLING', emit: { t: 'button', btn: 'L1', pressed: true }, hold: false, keep: true } } : { B: { keep: true } };
}
