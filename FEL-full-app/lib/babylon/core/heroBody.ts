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
import { feel } from '@/lib/feel-panel/feel';   // owner-picks-1208: art.phoneKtx2
import { forgeHeroFileFor } from './heroPhoneFile';   // quality pass 8 (#54): perf.heroPhoneFile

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

/**
 * owner-picks-1208 (owner card v29, 2026-12-08, e-ktx2 "Install it (already approved)"): the kit bodies' phone files with their maps at
 * FULL size, KTX2. Today's phone files halve every map (skin 2048² → 1024², hair, eyes, shoes and clothes 1024² → 512²) to hold texture
 * memory; a KTX2 (Basis) map stays compressed on the GPU (ASTC 4×4 / ETC2 / BC7: 1 byte a pixel against RGBA's 4), so the full-size
 * maps cost what the halved RGBA ones did (skin 2048² ≈ 5.6 MB). Built from KIT_BODY_URL by the same texture pass as the phone files,
 * with the art pipeline's KTX2 settings (`scripts/avatar/import-mpfb.mts <kit> <out> --textures-only --ktx2 --skin-px 2048 --other-px 1024`,
 * scripts/art/ktx2Map.mts): nodes, skins, inverse binds, vertices, morph targets and materials are the kit file's (GATE 0: heroBody.test).
 * Only the female rig as shipped ('v0') has one: a re-rigged female keeps her own phone file. CharacterLibrary falls back to the full
 * file if this one will not load (a device whose KTX2 decode fails plays the full file under the phone texture cap, as before).
 */
export const KIT_BODY_PHONE_KTX2_URL: Readonly<Record<BodyType, string | null>> = {
  male: '/models/candidates/fel-kit-male.mobile-ktx2.glb',
  female: HERO_FEMALE_RIG === 'v0' ? '/models/candidates/fel-kit-female.mobile-ktx2.glb' : null,
};
/** Knob `art.phoneKtx2`: 1 = on the mobile tier the kit bodies load their full-size KTX2 phone files; 0 = the halved phone files, as before.
 *  SHIPS 0 (owner card v29's rule: on only if the phone texture-memory rows stay within their limits). Measured on the 1v1 phone row
 *  (scripts/probes/_perf-sweep.mts, the rows' method): the GPU's real texture memory goes DOWN, 132 → 126 MB, but the rows count every
 *  map at 4 bytes a pixel as if uncompressed (mobileBudget.json's basis), and on that count the row reads 132 → 161 MB against its 156.
 *  The owner's call: count compressed maps at their real rate in the rows (as the runtime PerfMonitor already does), then turn it on.
 *  lane/phone-ktx2 (2026-12-15, owner p-ktx2count): the rows now count KTX2 at its real size (1v1 with the knob on: 126 MB of 156, inside
 *  every row upright and sideways), but the knob STAYS 0: on the phone close-up the face is no sharper with it on (PSNR to desktop 48.4 dB
 *  today, 48.0 on), because the face's skin map is the skin library's -1024.jpg (playerIdentity) and the eyes a 256 px procedural map,
 *  not this file's maps. Details in docs/FEEL-PANEL.md "phone-ktx2". */
export const PHONE_KTX2 = 0;
/** Pure: the knob's value → on. */
export function phoneKtx2On(v: number = feel('art.phoneKtx2', PHONE_KTX2)): boolean { return v >= 0.5; }

/** DEMO-MODELS-1 (owner, 2026-11-09): the coach body, prep2 1.73 m (the owner's approved likeness on the builder body), and its
 *  phone file. Copied byte for byte (sha256 051adcc0…7643 / e05d1822…9244; lib/babylon/core/demoModels.ts says who wears it,
 *  each use behind its own server setting). Same 22 joints and rest pose as SCAN_BODY_URL. */
export const COACH_BODY_URL = '/models/coach/fel-elijah-coach.prep2.glb';
export const COACH_BODY_MOBILE_URL = '/models/coach/fel-elijah-coach.prep2.mobile.glb';

/** THE RULE for a body's phone file: on the mobile tier the scan, the coach and the kit bodies load their phone files; every
 *  other file and every other tier load as asked. */
export function bodyUrlForTier(url: string, tier: string | null | undefined, ktx2: boolean = phoneKtx2On()): string {
  if (tier !== 'mobile') return url;
  if (url === SCAN_BODY_URL) return SCAN_BODY_MOBILE_URL;
  if (url === COACH_BODY_URL) return COACH_BODY_MOBILE_URL;
  // owner-picks-1208 (art.phoneKtx2): the full-size KTX2 phone file where the body has one; else the halved phone file, as before
  if (url === KIT_BODY_URL.male) return (ktx2 && KIT_BODY_PHONE_KTX2_URL.male) || KIT_BODY_MOBILE_URL.male;
  if (url === KIT_BODY_URL.female) return (ktx2 && KIT_BODY_PHONE_KTX2_URL.female) || KIT_BODY_MOBILE_URL.female;
  // quality pass 8 (#54, perf.heroPhoneFile, ships 0): the forge hero's phone file; off (and every other file) = `url`, as before
  return forgeHeroFileFor(url, tier);
}

/** The bodies that have a phone file, for a check that reads a page's requests (lib/qa/bodyFiles.ts): the full file, its phone files, who
 *  wears it. Kept here so no other file has to name a body's file. */
export const PLAYER_BODY_FILES: readonly { full: string; phone: string[]; who: string }[] = [
  { who: 'the owner\'s scan', full: SCAN_BODY_URL, phone: [SCAN_BODY_MOBILE_URL] },
  ...(['male', 'female'] as const).map((b) => ({
    who: `the ${b} kit body`, full: KIT_BODY_URL[b], phone: [KIT_BODY_MOBILE_URL[b], KIT_BODY_PHONE_KTX2_URL[b]].filter((f): f is string => !!f),
  })),
  { who: 'the coach body', full: COACH_BODY_URL, phone: [COACH_BODY_MOBILE_URL] },
];

export function urlForHeroBody(kind: HeroBodyKind): string {
  return kind === 'scan' ? SCAN_BODY_URL : KIT_BODY_URL[kind === 'kit-female' ? 'female' : 'male'];
}

/** Every file that IS a player body — an opponent spawn must never land on one of these. */
export function isPlayerBodyUrl(url: string): boolean {
  return url === SCAN_BODY_URL || url === KIT_BODY_URL.male || url === KIT_BODY_URL.female
    || url === SCAN_BODY_MOBILE_URL || url === KIT_BODY_MOBILE_URL.male || url === KIT_BODY_MOBILE_URL.female
    || (!!KIT_BODY_PHONE_KTX2_URL.male && url === KIT_BODY_PHONE_KTX2_URL.male) || (!!KIT_BODY_PHONE_KTX2_URL.female && url === KIT_BODY_PHONE_KTX2_URL.female)   // owner-picks-1208
    || url === COACH_BODY_URL || url === COACH_BODY_MOBILE_URL;
}

/** A kit body in any of its files (lane/skin-true): the skin on it is the player's pick, put on by applySkinMap. */
const KIT_FILES = new Set<string>([...Object.values(KIT_BODY_URL), ...Object.values(KIT_BODY_MOBILE_URL), ...Object.values(KIT_BODY_PHONE_KTX2_URL).filter((u): u is string => !!u)]);
export const isKitBodyUrl = (url: string): boolean => KIT_FILES.has(url);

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
