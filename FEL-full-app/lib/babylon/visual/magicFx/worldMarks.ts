/**
 * MAGIC ON THE LAND ITSELF, AND BODIES ON THE FLOOR (lane/magic-fx, 2026-12-28), in the same shapes as every other spell.
 *
 * `drawChange` is for lane/world-change (`world.change`: freeze, raise, burn, bloom, and the slam). Their field keeps and draws what STAYS; this draws the moment
 * it happens. Join it with one line in lib/adventure/coast/zoneChangeOn.ts, in `burst` or first in `onEvent`:
 *     if (drawChange(scene, e)) return;   // (after their own shakes and notes; false = `fx.magicOne` is 0: their sparks and dust as they are)
 * The event is read by shape, so nothing is imported from there.
 */
import type { Scene } from '@babylonjs/core';
import type { Element } from '@/lib/babylon/adventure/contracts';
import { BODY, type RGB } from './batch';
import { ART, FIZZLE, SPLASH, hoop } from './elements';
import { clamp01, fxKitFor, h01, outCubic, type FxDef, type FxKit, type Painter } from './kit';
import { BLOW, LOOK } from './palette';
import { magicOneOn } from './switches';

const TAU = Math.PI * 2, { sin, cos } = Math;
/** Darker than sand and paving, or it is lost on them. */
const DUST: RGB = [0.56, 0.45, 0.33], FOLIAGE: RGB = [0.36, 0.72, 0.34], PETAL: readonly RGB[] = [[1, 0.84, 0.3], [1, 0.5, 0.66], [1, 1, 1], [0.7, 0.55, 1]];
/** A puff of dust thrown low and outward, one of a ring. */
const dust = (k: FxKit, x: number, y: number, z: number, s: number, a: number, i: number, c: RGB = DUST): void => k.pen.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', x, y, z, s, s * 0.7, 0, c, a);

/** FREEZE. The cold runs out along the path (r = its length, pw = half its width): frost flowers open behind it, blades stand up along both edges, mist rolls at its head. */
export const FREEZE_RUN: FxDef = {
  life: 1.15, reach: true,
  ground(k, f, u) { const n = Math.max(2, Math.round(f.r / 1.9)), head = outCubic(u * 1.7) * f.r; for (let i = 0; i < n; i++) { const d = (i + 0.5) / n * f.r, w = clamp01((head - d) / 1.4); if (w > 0) k.pen.flat(BODY, 'frost', f.x + f.dx * d, f.gy + 0.09, f.z + f.dz * d, f.pw * 2.3 * w, i * 1.3 + f.seed, [0.93, 0.99, 1], 0.95 * clamp01((1 - u) * 2.2)); } },
  air(k, f, u) {
    const head = outCubic(u * 1.7) * f.r, n = Math.round(f.r / (k.phone ? 1.5 : 1.05)), px = -f.dz, pz = f.dx;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const d = (i + 0.3 + 0.4 * h01(f.seed, i * 2 + s)) / n * f.r, w = clamp01((head - d) / f.r * 1.15); if (w <= 0 || w >= 1) continue; const x = f.x + f.dx * d + px * s * f.pw * 0.95, z = f.z + f.dz * d + pz * s * f.pw * 0.95; k.pen.gain = k.room(x, f.gy, z); ART.ice.sprout(k, x, f.gy, z, px * s * 0.8, pz * s * 0.8, w, 0.42 + 0.22 * h01(f.seed, i + 9), i + s); }
    k.pen.gain = 1; const a = clamp01((1 - u) * 1.6); for (let i = 0; i < k.n(7); i++) { const o = (i / 6 - 0.5) * 2 * f.pw; dust(k, f.x + f.dx * head + px * o, f.gy + 0.25, f.z + f.dz * head + pz * o, 0.7 + 0.4 * h01(f.seed, i), 0.75 * a, i, [0.92, 0.98, 1]); }
  },
};
/** RAISE. The ground splits along the stone's foot (r = half its length, pw = half its thickness; it runs ACROSS its way when `across`), dust bursts from both sides, rubble hops. */
export const STONE_RISE: FxDef = {
  life: 0.85, reach: true,
  ground(k, f, u) { k.pen.flat(BODY, 'crack', f.x, f.gy + 0.03, f.z, (f.r + f.pw) * 1.8, f.seed, [0.2, 0.14, 0.09], 0.85 * clamp01((1 - u) * 2)); },
  air(k, f, u) {
    const n = k.phone ? 5 : 8, px = -f.dz, pz = f.dx, a = clamp01(1.15 - u * 1.2), out = outCubic(u * 1.6), t = u * f.life;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const o = ((i + 0.5) / n * 2 - 1) * f.r, q = f.pw + 0.15 + out * (0.7 + 0.5 * h01(f.seed, i)), x = f.x + f.dx * o + px * s * q, z = f.z + f.dz * o + pz * s * q; dust(k, x, f.gy + 0.25 + out * 0.45, z, 0.7 + out * 0.9, 0.8 * a, i); const y = f.gy + (2.4 + 1.8 * h01(f.seed, i + 20)) * t - 6 * t * t; if (y > f.gy) k.pen.rock(x, y, z, 0.12 + 0.16 * h01(f.seed, i + 30), t * 9 + i, t * 7, i, i % 2 ? LOOK.earth.main : LOOK.earth.deep, 1); }
  },
};
/** BURN. The splash of a fire bolt, then the ground goes on burning for a moment inside the ring it scorched. */
export const GROUND_BURN: FxDef = {
  life: 2.1, reach: true,
  ground(k, f, u) { k.lit(f.x, f.gy, f.z, f.r * 2.6, LOOK.fire.main, clamp01((1 - u) * 1.3) * 0.8); },
  air(k, f, u) { const n = k.phone ? 6 : 10; for (let i = 0; i < n; i++) { const born = 0.25 * h01(f.seed, i + 40), w = clamp01((u - born) / (0.45 + 0.3 * h01(f.seed, i + 50))); if (w <= 0 || w >= 1) continue; const th = i / n * TAU * 1.62 + f.seed, q = f.r * Math.sqrt((i + 0.4) / n) * 0.9, x = f.x + cos(th) * q, z = f.z + sin(th) * q; k.pen.gain = k.room(x, f.gy, z); ART.fire.sprout(k, x, f.gy, z, 0, 0, w, 0.62 + 0.3 * h01(f.seed, i), f.seed + i); } k.pen.gain = 1; },
};
/** BLOOM. One quiet shaft of light, a green ring running out, leaves unrolling in it and petals turning up out of the ground. */
export const BLOOM_UP: FxDef = {
  life: 1.5, reach: true,
  ground(k, f, u) { const q = f.r * outCubic(u * 1.6), a = clamp01(1.2 - u * 1.3); hoop(k, BODY, f.x, f.gy + 0.04, f.z, 0, 1, 0, q, FOLIAGE, a); hoop(k, BODY, f.x, f.gy + 0.041, f.z, 0, 1, 0, q * 0.86, LOOK.light.deep, a * 0.7); k.lit(f.x, f.gy, f.z, f.r * 2.4, LOOK.light.main, a * 0.8); },
  air(k, f, u) {
    ART.light.sprout(k, f.x, f.gy, f.z, 0, 0, clamp01(u * 1.7), f.r * 0.62, f.seed); const n = k.n(16);
    for (let i = 0; i < n; i++) { const w = clamp01(u * 1.35 - 0.35 * h01(f.seed, i)); if (w <= 0 || w >= 1) continue; const th = h01(f.seed, i + 10) * TAU + w * 2.4, q = f.r * (0.2 + 0.75 * h01(f.seed, i + 20)) * (0.6 + 0.4 * w), y = f.gy + 0.1 + (0.5 + 1.3 * h01(f.seed, i + 30)) * outCubic(w), s = 0.2 * Math.min(1, w * 6) * (1 - w * 0.3); k.pen.sprite(BODY, 'leaf', f.x + cos(th) * q, y, f.z + sin(th) * q, s * 1.5, s, th * 2 + w * 5, i % 4 === 3 ? FOLIAGE : PETAL[i % 4], clamp01((1 - w) * 3)); }
  },
};
/** A SLAM. A wall of dust runs out over the floor behind one hard ring; stones jump. The floor's crack is the mode's (or the land's) own. */
export const SLAM: FxDef = {
  life: 0.7, reach: true,
  ground(k, f, u) { const q = f.r * outCubic(u * 1.5); hoop(k, BODY, f.x, f.gy + 0.035, f.z, 0, 1, 0, q, f.look.main, clamp01(1.1 - u * 1.4)); hoop(k, BODY, f.x, f.gy + 0.036, f.z, 0, 1, 0, q * 0.8, f.look.deep, clamp01(0.7 - u * 1.2)); },
  air(k, f, u) { const n = k.phone ? 9 : 15, q = f.r * outCubic(u * 1.5) * 0.86, a = clamp01(1.1 - u * 1.15), t = u * f.life; for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed, x = f.x + cos(th) * q, z = f.z + sin(th) * q; dust(k, x, f.gy + 0.22 + 0.2 * u * f.r, z, f.r * (0.5 + 0.35 * u), 0.7 * a, i); if (i % 2) { const r = 1.1 + 1.6 * h01(f.seed, i), y = f.gy + (2.6 + 1.6 * h01(f.seed, i + 9)) * t - 6 * t * t; if (y > f.gy) k.pen.rock(f.x + cos(th) * r * t * 2, y, f.z + sin(th) * r * t * 2, 0.1 + 0.13 * h01(f.seed, i + 5), t * 9 + i, t * 6, i, [0.5, 0.42, 0.34], 1); } } },
};

/** Keeps the kit alive for the scene's life. */
const holders = new WeakMap<Scene, Painter>();
export function holdKit(scene: Scene): FxKit { const k = fxKitFor(scene); if (!holders.has(scene)) { const p: Painter = {}; holders.set(scene, p); const off = k.add(p); scene.onDisposeObservable.addOnce(() => { off(); holders.delete(scene); }); } return k; }

/** What world-change tells (its ChangeEvent, as much of it as is read). */
export interface LandChange { kind: string; src: Element | 'slam'; x: number; y: number; z: number; r: number; ops?: readonly string[]; stamp?: { k: string; r: number; len: number; yaw: number; /** the level it was made at: for ice, the water's */ y?: number } | null }
/** Draws it. False = the switch is off and nothing was built. */
export function drawChange(scene: Scene, e: LandChange): boolean {
  if (!magicOneOn()) return false; const k = holdKit(scene), s = e.stamp, yaw = s?.yaw ?? 0, X = sin(yaw), Z = cos(yaw);
  if (e.kind === 'refused') { k.start(FIZZLE, e.src === 'slam' ? BLOW : LOOK[e.src], e.x, e.y + 0.4, e.z, e.y, 0, 1, 0); return true; }
  if (e.kind === 'slam') { k.start(SLAM, BLOW, e.x, e.y, e.z, e.y, 0, 0, 1, Math.max(1.6, e.r * 1.25)); return true; }
  if (e.kind === 'path' && s) { const l = Math.max(2, s.len); const y = Math.max(e.y, (s.y ?? e.y) + 0.06);   /* (over deep water the event's own height is the sea floor's) */ k.start(FREEZE_RUN, LOOK.ice, e.x - X * l / 2, y, e.z - Z * l / 2, y, X, 0, Z, l, s.r); return true; }
  if (e.kind === 'raise' && s && !(s.len > 0)) { k.start(SLAM, LOOK.earth, e.x, e.y, e.z, e.y, 0, 0, 1, s.r * 1.9); return true; }   // a pillar is round, and so is what it throws up
  if (e.kind === 'raise') { const across = s?.k === 'wall', half = s && s.len > 0 ? s.len / 2 : (s?.r ?? 1); k.start(STONE_RISE, LOOK.earth, e.x, e.y, e.z, e.y, across ? Z : X, 0, across ? -X : Z, half, s?.r ?? 0.8); return true; }
  const el = e.src === 'slam' ? 'earth' : e.src; k.start(SPLASH[el], LOOK[el], e.x, e.y + 0.35, e.z, e.y, 0, 1, 0, 0.95);
  if (e.src === 'fire') k.start(GROUND_BURN, LOOK.fire, e.x, e.y, e.z, e.y, 0, 1, 0, Math.max(1.2, e.r * 0.85)); if (e.src === 'light') k.start(BLOOM_UP, LOOK.light, e.x, e.y, e.z, e.y, 0, 1, 0, Math.max(1.4, e.r)); if (e.ops?.includes('crater')) k.start(SLAM, BLOW, e.x, e.y, e.z, e.y, 0, 0, 1, 2.2);
  return true;
}
