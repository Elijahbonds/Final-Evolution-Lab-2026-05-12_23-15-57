// GAME SWEAT — the players get wetter as the game goes on (lane/variety-presentation, 2026-12-08; owner 2026-12-08: "variety +
// presentation", the gap to a console basketball game).
//
// What was there: A9.14's sweat (core/skinShading.mountSweat) — the HERO's skin shines with how hard they have been running, and dries
// when they rest. Nobody else sweats, and nothing builds over a game. This adds the slow layer underneath it: every player on the court
// (the hero and every AI body) carries a sweat level that rises with the minutes of LIVE play (not the intro, a replay or a pause),
// to full at `look.gameSweatFullMin`, and it shows as:
//   SKIN   — the same sheen A9.14 draws (roughness down, specular up) up to GAME_SWEAT_SKIN of the soaked skin, and a touch darker
//            (SKIN_DARKEN at full). On the hero, A9.14's effort sweat runs on top: the skin shows whichever is wetter.
//   KIT    — the jersey darkens (JERSEY_DARKEN at full) and loses a little roughness, the shorts half as much: soaked cloth.
// Uniform-only: a material's albedo colour (a uniform read at bind) and its roughness / specular (no define changes), so nothing
// recompiles, no draw is added and no texture is made. Writes are rare: when the level has moved a step (desktop and TV every second,
// a 0.02 step; phones every 5 s, a 0.1 step — the cheap version). Subtle on purpose: a late-game body reads damp, not drenched.
//
// Knobs (0 = no game sweat, as before): `look.gameSweat` 0 / 1 desktop and TV / 2 and phones; `look.gameSweatFullMin`.
// Modes: the 1v1 and the 3v3 (SWEAT_GAME_MODES) — the games that run for minutes. assumption: the others are too short to show it.

import { roughOver } from '../core/heroOne';
import { Color3, PBRMaterial } from '@babylonjs/core';
import type { Material, Observer, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { urlLook, type QualityTier } from '../scene/QualityTier';
import { SKIN_DRY, SKIN_SWEAT } from '../core/skinShading';
import { SLOT_KEYS } from '../core/playerIdentity';

/** look.gameSweat: 0 = off (as before); 1 = desktop and TV; 2 = phones too (the cheap cadence). */
export const GAME_SWEAT = 2;
/** look.gameSweatFullMin: minutes of live play until the sweat is full. assumption: a 1v1 to 11 runs 4–6 min, a 3v3 to 21 longer. */
export const GAME_SWEAT_FULL_MIN = 8;
/** How much of A9.14's soaked skin (SKIN_SWEAT) a full game's sweat reaches. */
export const GAME_SWEAT_SKIN = 0.7;
/** How much darker the skin is at full sweat (an albedo multiplier's complement). */
export const SKIN_DARKEN = 0.05;
/** How much darker the jersey is at full sweat; the shorts take SHORTS_SHARE of it. */
export const JERSEY_DARKEN = 0.14;
export const SHORTS_SHARE = 0.5;
/** How much roughness the soaked jersey loses at full sweat (absolute). */
export const JERSEY_SLICK = 0.08;
/** The modes that take it. */
export const SWEAT_GAME_MODES: ReadonlySet<string> = new Set(['onevone', 'threevthree']);

const num = (v: number | null, d: number): number => (v === null || !Number.isFinite(v) ? d : v);
export const readGameSweat = (): number => num(urlLook('look.gameSweat'), feel('look.gameSweat', GAME_SWEAT));
export const readGameSweatFullMin = (): number => num(urlLook('look.gameSweatFullMin'), feel('look.gameSweatFullMin', GAME_SWEAT_FULL_MIN));

/** Pure: the game's sweat (0..1) after `playSec` seconds of live play, full at `fullMin` minutes. Linear: a body is as wet as the
 *  game is old. A non-positive full time is "full at once" (the rig's late-game picture). */
export function gameSweatLevel(playSec: number, fullMin: number): number {
  if (!(playSec > 0)) return 0;
  if (!(fullMin > 0)) return 1;
  return Math.min(1, playSec / (fullMin * 60));
}

/** Pure: the skin's sweat to draw — the game's (scaled to GAME_SWEAT_SKIN) or the effort's, whichever is wetter. */
export function skinSweatFor(game01: number, effort01 = 0): number {
  return Math.max(Math.max(0, Math.min(1, effort01)), Math.max(0, Math.min(1, game01)) * GAME_SWEAT_SKIN);
}

/** Pure: the cadence a tier writes at: seconds between looks and the smallest step worth writing. */
export function sweatCadence(tier: QualityTier | string): { everySec: number; step: number } {
  return tier === 'mobile' ? { everySec: 5, step: 0.1 } : { everySec: 1, step: 0.02 };
}

// ── materials ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type Kind = 'skin' | 'jersey' | 'shorts';
interface MatRec { base: Color3; last: Color3; rough0: number }
const recs = new WeakMap<Material, MatRec>();

const kindOf = (meshName: string, mat: Material): Kind | null => {
  const n = mat.name.toLowerCase();
  if (n.startsWith('skin') && (mat.metadata as { felShaded?: boolean } | null)?.felShaded) return 'skin';
  if (meshName.startsWith('jersey_decal_')) return null;   // the number plate is a decal, not cloth
  const both = `${meshName} ${mat.name}`.toLowerCase();
  if (SLOT_KEYS.jersey.some((k) => both.includes(k))) return 'jersey';
  if (SLOT_KEYS.shorts.some((k) => both.includes(k))) return 'shorts';
  return null;
};

/** Darken a material's albedo to `factor` of what it had before this module first touched it. A colour someone else wrote since
 *  (a team tint) becomes the new base. */
function darken(mat: PBRMaterial, factor: number, rough?: number): void {
  let r = recs.get(mat);
  if (!r || !mat.albedoColor.equals(r.last)) r = { base: mat.albedoColor.clone(), last: mat.albedoColor.clone(), rough0: r?.rough0 ?? (mat.roughness ?? 1) };
  const c = r.base.scale(factor);
  mat.albedoColor.copyFrom(c);
  r.last = c.clone();
  if (rough !== undefined && mat.roughness != null) {
    const want = Math.max(0.05, r.rough0 - rough);
    if (Math.abs(mat.roughness - want) > 1e-3) mat.roughness = want;
  }
  recs.set(mat, r);
}

/** Write one body's sweat: `skin01` as the skin's sheen (null = leave the sheen to its owner), `game01` as the skin's and the kit's
 *  darkening. Returns the materials written. */
export function writeBodySweat(root: TransformNode, skin01: number | null, game01: number): number {
  const seen = new Set<Material>();
  for (const m of root.getChildMeshes(false)) {
    const mat = m.material;
    if (!(mat instanceof PBRMaterial) || seen.has(mat)) continue;
    const kind = kindOf(m.name, mat);
    if (!kind) continue;
    seen.add(mat);
    if (kind === 'skin') {
      if (skin01 !== null) {   // (the hero's sheen is A9.14's to write, with this level as its floor; the darkening is still ours)
        const k = Math.max(0, Math.min(1, skin01));
        mat.roughness = roughOver(mat, SKIN_DRY.roughness + (SKIN_SWEAT.roughness - SKIN_DRY.roughness) * k, SKIN_DRY.roughness);   // (hero-one: a body with a roughness map)
        mat.specularIntensity = SKIN_DRY.specular + (SKIN_SWEAT.specular - SKIN_DRY.specular) * k;
      }
      darken(mat, 1 - SKIN_DARKEN * game01);
    } else if (kind === 'jersey') darken(mat, 1 - JERSEY_DARKEN * game01, JERSEY_SLICK * game01);
    else darken(mat, 1 - JERSEY_DARKEN * SHORTS_SHARE * game01, JERSEY_SLICK * SHORTS_SHARE * game01);
  }
  return seen.size;
}

// ── the mount ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GameSweatHandle {
  /** the game's sweat now (0..1) */
  readonly level: number;
  /** the skin floor the hero's effort sweat (A9.14) draws on top of */
  readonly skinFloor: number;
  dispose(): void;
}

export interface GameSweatOpts {
  modeId: string;
  tier: QualityTier;
  /** the bodies to sweat (the harness: characterRoots), read at each write */
  bodies: () => TransformNode[];
  /** the hero's root, whose skin A9.14 owns when `heroSkinOwned` */
  hero: () => TransformNode | null;
  heroSkinOwned: boolean;
  /** live play: the clock runs only while this is true (the harness: playing, no replay or celebration on screen) */
  live: () => boolean;
}

/** Mount the game's sweat. Null when the mode takes none or the switch is off on this tier. */
export function mountGameSweat(scene: Scene, o: GameSweatOpts): GameSweatHandle | null {
  if (!SWEAT_GAME_MODES.has(o.modeId)) return null;
  const sw = readGameSweat();
  if (!(sw >= 0.5) || (o.tier === 'mobile' && sw < 1.5)) return null;
  const { everySec, step } = sweatCadence(o.tier);
  let playSec = 0, acc = 0, level = 0, written = -1;
  const topOf = (n: TransformNode): TransformNode => { let r = n; while (r.parent) r = r.parent as TransformNode; return r; };
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    if (!o.live()) return;
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    playSec += dt; acc += dt;
    if (acc < everySec) return;
    acc = 0;
    level = gameSweatLevel(playSec, readGameSweatFullMin());
    if (Math.abs(level - written) < step && !(level >= 1 && written < 1)) return;
    written = level;
    const hero = o.hero(); const heroTop = hero ? topOf(hero) : null;
    for (const b of o.bodies()) {
      const top = topOf(b);
      writeBodySweat(top, o.heroSkinOwned && top === heroTop ? null : skinSweatFor(level), level);
    }
  });
  return {
    get level() { return level; },
    get skinFloor() { return skinSweatFor(level); },
    dispose() { scene.onBeforeRenderObservable.remove(obs); },
  };
}
