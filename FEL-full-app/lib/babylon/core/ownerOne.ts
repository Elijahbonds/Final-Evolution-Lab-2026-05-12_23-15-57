// OWNER-ONE (lane/owner-one, 2026-12-25; the owner: yes to rebuilding his own character to match the new bodies, and yes, it is him). His own
// likeness as a finished body, built only from the scan already in the game (scripts/avatar/hero-one/specs/owner_one.json), on the same 22 joints.
//
// `art.ownerOne` (0): 1 puts it where the scan stands today, for the account the SERVER says owns the scan (heroBody.ts: `body: 'scan'`), and for
// nobody else: no other player, guest, opponent, preset, builder face or townsperson. At 0 nothing here runs past the knob's read and no file is
// fetched. The scan's files stay, and are what loads if this one will not. This file is the only place its files are named (ownerOne.test.ts).
//
// Pure: no Babylon, no fetch.
import { feel } from '../../feel-panel/feel';
import { OWNER_ONE } from './heroOneSwitch';
import { clampCosmetic, playScales, type PlayContext, type PlayScales, type ProportionInput } from './playFrame';

export { OWNER_ONE };
export const OWNER_ONE_URL = '/models/players/owner-one/owner-one.glb';
export const OWNER_ONE_MOBILE_URL = '/models/players/owner-one/owner-one.mobile.glb';

/** The scan stands 1.786 m to the top of its hair, this body 1.725 m. Its 22 joints are the scan's own, to the millimetre (the scan is taller
 *  above the neck only), so the difference is drawn the way every player's height is (playFrame.ts): in the places that show a height. A
 *  basketball court, and any ranked session, draws every body at exactly 1.0, this one too: reach is the same for everyone. */
export const OWNER_ONE_HEIGHT = 1.036;

/** The page's own ?art.ownerOne=, else the panel's or the shipped value. It can only ever change what the scan's account sees. */
export function readOwnerOne(): number {
  try { const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('art.ownerOne'); if (q && Number.isFinite(Number(q))) return Number(q); } catch { /* no address to read */ }
  return feel('art.ownerOne', OWNER_ONE);
}
/** Pure: the finished body's file for the scan's account, or null (another account, knob off, a place that stays as it is). */
export function ownerOneUrl(kind: string | null | undefined, tier: string | null | undefined, on: number, frozen = false): string | null {
  return kind === 'scan' && on >= 0.5 && !frozen ? (tier === 'mobile' ? OWNER_ONE_MOBILE_URL : OWNER_ONE_URL) : null;
}
export function isOwnerOneUrl(url: string | null | undefined): boolean { return url === OWNER_ONE_URL || url === OWNER_ONE_MOBILE_URL; }

/** Pure: how he is drawn here: his height over whatever height and build his account saved, inside the range every player has. */
export function ownerOneScales(p: ProportionInput | null | undefined, ctx: PlayContext): PlayScales {
  return playScales({ heightScale: clampCosmetic(p?.heightScale, 'height') * OWNER_ONE_HEIGHT, buildScale: p?.buildScale }, ctx);
}
