// heroBody — WHICH BODY A PLAYER WEARS, decided once (EVERYONE-BODY-MOCAP-OPPONENTS, 2026-09-14).
//
// The owner saw two of himself in a dunk duel. Two facts made that happen, and this module is the answer to both:
//
//   1. Every hero spawn resolved to /models/elijah-meshy.glb — the OWNER'S body scan — for every signed-in player and
//      every guest. The scan is one mesh with the jacket, shorts, shoes and hair baked in, so nothing a player chose
//      in the creator could show on it. Owner decision (2026-09-14): the scan is HIS body only; everyone else plays
//      the kit body (male or female, fel-kit-*.glb) the creator dresses and scales. Guests get the neutral male kit.
//   2. Opponents only got a different body when the mode happened to pass a tint. A second untinted hero spawn
//      (dunk duel P2) loaded the player's own file. The rule is now "an opponent is never the player's body",
//      decided in CharacterLibrary against this module's `isPlayerBodyUrl`, not per mode.
//
// WHO IS THE OWNER is a SERVER decision: `FEL_SCAN_OWNER_EMAILS` (comma-separated) is read by
// /api/v1/hero-body, never shipped to the client, and never written in the repo. The client only ever sees
// `body: 'scan' | 'kit-male' | 'kit-female'`.
//
// Pure: no Babylon, no fetch. The fetch lives in playerIdentity.resolveIdentity.

import { clampCosmetic } from './playFrame';

export type HeroBodyKind = 'scan' | 'kit-male' | 'kit-female';
export type BodyType = 'male' | 'female';

export const SCAN_BODY_URL = '/models/elijah-meshy.glb';

/**
 * ANATOMY-WIRE-1 (anatomy plan §12.3/§12.5/§13.5, 2026-11-09): the knob `heroBody.femaleRig` — WHICH RIG the female kit
 * body wears. 'v0' is the kit as it has shipped; 'rerig-v1' / 'rerig-v2' are the same body (same mesh, names, hierarchy,
 * rotations, skin weights and morphs) with her 22 joints moved onto her anatomy and the inverse binds recomputed, so
 * clips need no edits. 'rerig-v2' is 'rerig-v1' plus a 15 mm Neck forward (Gameplay ANA-GP-5). Off by default ('v0')
 * until the owner's GO. Going from 'v0' to 'rerig-v2' is a full bind-pose change on all 22 joints. These files are FEL's
 * own MPFB kit body, not the CC BY-SA anatomy overlay.
 */
export type FemaleRig = 'v0' | 'rerig-v1' | 'rerig-v2';
export const FEMALE_RIGS: readonly FemaleRig[] = ['v0', 'rerig-v1', 'rerig-v2'];
export const DEFAULT_FEMALE_RIG: FemaleRig = 'v0';
/** The knob itself. Flip only with the owner's GO; every caller below follows it (desktop and the phone file). */
export const HERO_FEMALE_RIG = DEFAULT_FEMALE_RIG as FemaleRig;
/** The female kit's files for each rig: the desktop file and its phone file. */
export const FEMALE_KIT_FILES: Readonly<Record<FemaleRig, { desktop: string; mobile: string }>> = {
  v0: { desktop: '/models/candidates/fel-kit-female.glb', mobile: '/models/candidates/fel-kit-female.mobile.glb' },
  'rerig-v1': { desktop: '/models/candidates/fel-kit-female.rerig-v1.glb', mobile: '/models/candidates/fel-kit-female.mobile.rerig-v1.glb' },
  'rerig-v2': { desktop: '/models/candidates/fel-kit-female.rerig-v2.glb', mobile: '/models/candidates/fel-kit-female.mobile.rerig-v2.glb' },
};
/** The female kit's files for a rig (the knob's by default). */
export function femaleKitFiles(rig: FemaleRig = HERO_FEMALE_RIG): { desktop: string; mobile: string } {
  return FEMALE_KIT_FILES[rig];
}

/**
 * Anatomy overlay version knob spelling (plan §13.5). The overlay GLBs themselves are NOT wired here — the CC BY-SA
 * share-alike ban still blocks them until the owner answers his card. This type exists so the fail-closed pairing
 * helper below has a typed argument.
 */
export type AnatomyOverlayVersion = 'off' | 'v21' | 'v22';

/**
 * Gameplay ANA-GP-14 / 3D Art pairing rule: the *female* anatomy overlay only attaches when `femaleRig === 'rerig-v2'`.
 * Returns true for overlay `'v22'` only when `rig === 'rerig-v2'`; otherwise warns and returns false. Prep2 needs no
 * pairing — callers that attach the prep2 overlay do not use this helper.
 */
export function canAttachFemaleOverlay(overlay: AnatomyOverlayVersion, rig: FemaleRig): boolean {
  if (overlay === 'v22' && rig === 'rerig-v2') return true;
  if (overlay === 'off') return false;
  console.warn(
    `[anatomy] refusing female overlay '${overlay}' while heroBody.femaleRig='${rig}' (need 'rerig-v2')`,
  );
  return false;
}

export const KIT_BODY_URL: Record<BodyType, string> = {
  male: '/models/candidates/fel-kit-male.glb',
  female: femaleKitFiles().desktop,   // heroBody.femaleRig (default 'v0': '/models/candidates/fel-kit-female.glb')
};
export const BODY_TYPES: readonly BodyType[] = ['male', 'female'];
export const DEFAULT_BODY_TYPE: BodyType = 'male';

/** The scan's phone file (Ship Pass 6: the decimated bake, 54k verts, 1K textures): the same 22 bones, rest pose and skin as
 *  SCAN_BODY_URL. CharacterLibrary loads it in its place on the mobile tier (bodyUrlForTier) — and so does anything that
 *  fetches the body ahead of a spawn (the library stage's early start), so the two always ask for the same file. */
export const SCAN_BODY_MOBILE_URL = '/models/elijah-meshy.mobile.glb';

/** DEMO-SPEED-2 (coordinator 2026-10-28, owner call 1): the kit bodies' phone files. Baked from KIT_BODY_URL with
 *  `scripts/avatar/import-mpfb.mts <kit> <out> --textures-only` (skin 1024², every other map 512² — the sizes the phone
 *  texture cap already uploaded them at): nodes, skins, inverse binds, vertices, morph targets and materials are the
 *  kit file's, unchanged (GATE 0: heroBody.test, poseGuard.test). 2.1 MB each, against 2.9 / 3.0 MB. */
export const KIT_BODY_MOBILE_URL: Record<BodyType, string> = {
  male: '/models/candidates/fel-kit-male.mobile.glb',
  female: femaleKitFiles().mobile,    // heroBody.femaleRig (default 'v0': '/models/candidates/fel-kit-female.mobile.glb')
};

/** DEMO-MODELS-1 (owner, 2026-11-09): the coach body, prep2 1.73 m (the owner's approved likeness on the builder body), and its
 *  phone file. Copied byte for byte (sha256 051adcc0…7643 / e05d1822…9244; lib/babylon/core/demoModels.ts says who wears it,
 *  each use behind its own server setting). Same 22 joints and rest pose as SCAN_BODY_URL. */
export const COACH_BODY_URL = '/models/coach/fel-elijah-coach.prep2.glb';
export const COACH_BODY_MOBILE_URL = '/models/coach/fel-elijah-coach.prep2.mobile.glb';

/** THE RULE for a body's phone file: on the mobile tier the scan, the coach and the kit bodies load their phone files; every
 *  other file and every other tier load as asked. */
export function bodyUrlForTier(url: string, tier: string | null | undefined): string {
  if (tier !== 'mobile') return url;
  if (url === SCAN_BODY_URL) return SCAN_BODY_MOBILE_URL;
  if (url === COACH_BODY_URL) return COACH_BODY_MOBILE_URL;
  if (url === KIT_BODY_URL.male) return KIT_BODY_MOBILE_URL.male;
  if (url === KIT_BODY_URL.female) return KIT_BODY_MOBILE_URL.female;
  return url;
}

export function urlForHeroBody(kind: HeroBodyKind): string {
  return kind === 'scan' ? SCAN_BODY_URL : KIT_BODY_URL[kind === 'kit-female' ? 'female' : 'male'];
}

/** Every file that IS a player body — an opponent spawn must never land on one of these. */
export function isPlayerBodyUrl(url: string): boolean {
  return url === SCAN_BODY_URL || url === KIT_BODY_URL.male || url === KIT_BODY_URL.female
    || url === SCAN_BODY_MOBILE_URL || url === KIT_BODY_MOBILE_URL.male || url === KIT_BODY_MOBILE_URL.female
    || url === COACH_BODY_URL || url === COACH_BODY_MOBILE_URL;
}

/** Parse the server allowlist. Case- and whitespace-insensitive; empty entries dropped. */
export function parseOwnerEmails(raw: string | undefined | null): Set<string> {
  return new Set((raw ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
}

export function bodyTypeOf(v: unknown): BodyType {
  return v === 'female' || v === 'Female' ? 'female' : DEFAULT_BODY_TYPE;
}

/** Does this account own a scan body? The server's question (the allowlist never leaves it). */
export function ownsScan(email: string | null | undefined, owners: Set<string>): boolean {
  return !!email && owners.has(email.trim().toLowerCase());
}

/**
 * The decision. `email` is the signed-in account's (null for a guest); `frame` is the saved creator frame
 * (`AthleteBuild.frame`), or null when the player has never saved one.
 *
 * `preferred` (IMPROVE (2026-10-06), CREATOR-PLAN phase 4a) is the ACTIVE SLOT's body (lib/creator/look/slots.ts), null
 * when no slot is active. A slot can choose the kit body even on the scan owner's account (his Gojo is not his scan);
 * `'scan'` is honoured ONLY for an account that owns one — anyone else's `'scan'` is the frame's kit body, as if unset.
 */
export function decideHeroBody(
  email: string | null | undefined, owners: Set<string>, frame: Record<string, unknown> | null,
  preferred: 'male' | 'female' | 'scan' | null = null,
): HeroBodyKind {
  if (preferred === 'male') return 'kit-male';
  if (preferred === 'female') return 'kit-female';
  if (ownsScan(email, owners)) return 'scan';
  return bodyTypeOf(frame?.bodyType) === 'female' ? 'kit-female' : 'kit-male';
}

/** The creator frame's scales (percent on the rows) as the multipliers applyIdentity takes; null when unset. REACH-FREEZE
 *  (2026-09-29): height and build clamp to the cosmetic range (a save made at the old 88–118 % loads, clamped), and reach is 1
 *  whatever the frame carries — a saved reachScale is ignored, never migrated. */
export function proportionsFromFrame(frame: Record<string, unknown> | null): { heightScale: number; buildScale: number; reachScale: 1 } | null {
  if (!frame) return null;
  const pct = (k: string) => {
    const v = frame[k];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v / 100 : 1;
  };
  return { heightScale: clampCosmetic(pct('heightScale'), 'height'), buildScale: clampCosmetic(pct('buildScale'), 'build'), reachScale: 1 };
}
