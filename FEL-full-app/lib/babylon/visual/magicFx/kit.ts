/**
 * THE EFFECTS KIT (lane/magic-fx, 2026-12-28): one a scene, shared by everything that draws an effect. It keeps the clock, the pen (batch.ts: two draws), the
 * effects that are running and the loose bits they leave in the air, all in pools made once. A view hands it a painter; the kit calls it once a frame, right
 * before the picture is taken, so a charge sits in the hand as the hand is drawn.
 *
 * An effect is a small function of its age (elements.ts, strikes.ts): nothing is simulated that can be worked out, so a dropped frame changes nothing.
 */
import type { AbstractMesh, Scene } from '@babylonjs/core';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { mountAtlas, type Tile } from './atlas';
import { BODY, GLOW, ORDER, Pen, type Layer, type RGB } from './batch';
import type { Look } from './palette';
import { fxAmount } from './switches';

export interface Fx {
  on: boolean; def: FxDef; look: Look; age: number; life: number; seed: number;
  /** Where, the ground under it, which way it goes (a unit line), how big, and how hard (0..1). */
  x: number; y: number; z: number; gy: number; dx: number; dy: number; dz: number; r: number; pw: number;
}
export interface FxDef { readonly life: number; /** Its size is the reach of a blow: never drawn smaller than it is, not even for reduced motion. */ readonly reach?: true; ground?(k: FxKit, f: Fx, u: number): void; air?(k: FxKit, f: Fx, u: number): void }
interface Bit { on: boolean; l: Layer; t: Tile; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; age: number; life: number; s0: number; s1: number; rot: number; spin: number; c: RGB; a: number }
/** A view's own drawing: `ground` first (marks lie under everything), then `air`. */
export interface Painter { ground?(k: FxKit): void; air?(k: FxKit): void }

/** A see-through floor at least this wide (metres) is drawn before the effects. The largest warning ring is well under it. */
export const SHEET_M = 40;
/** Nearer the eye than this (metres) a piece of a cone or a wave thins out. The play camera stands 7 to 8 m back, less in a tall phone view. */
export const NEAR_M = 4.6;
const NONE: FxDef = { life: 0 };
const BLANK: RGB = [1, 1, 1];
/** A steady number 0..1 for the i-th thing of an effect. */
export const h01 = (seed: number, i: number): number => { const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); };
export const outCubic = (u: number): number => { const v = 1 - Math.min(1, Math.max(0, u)); return 1 - v * v * v; };
export const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
/** Up over the first `up` of its life, down over the rest. */
export const swell = (u: number, up: number): number => (u <= 0 || u >= 1 ? 0 : u < up ? Math.sin(u / up * Math.PI / 2) : Math.cos((u - up) / (1 - up) * Math.PI / 2));

export class FxKit {
  readonly pen: Pen; now = 0; dt = 0; reduced = false; readonly phone: boolean;
  /** How many of the loose things to draw: 1 on a computer, less on a phone, fewer still for reduced motion. */
  share = 1;
  readonly fx: Fx[]; readonly bits: Bit[]; private readonly painters: Painter[] = []; private seq = 1; private off: (() => void) | null = null; private readonly tex;
  /** Where foes are winding up (x, z after each other): an effect near one is held back, so the wind-up is seen. */
  readonly wary = new Float32Array(32); waryN = 0;
  /** A ribbon's points, borrowed for one stroke at a time. */
  readonly pts = new Float32Array(3 * 40);

  constructor(readonly scene: Scene, tier: string) {
    this.phone = tier === 'mobile'; this.tex = mountAtlas(scene, this.phone); this.pen = new Pen(scene, this.tex, this.phone ? [704, 416] : [1600, 960]);
    this.fx = Array.from({ length: this.phone ? 24 : 40 }, () => ({ on: false, def: NONE, look: null as unknown as Look, age: 0, life: 1, seed: 0, x: 0, y: 0, z: 0, gy: 0, dx: 0, dy: 0, dz: 1, r: 1, pw: 1 }));
    this.bits = Array.from({ length: this.phone ? 90 : 260 }, () => ({ on: false, l: 0 as Layer, t: 'dot' as Tile, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, age: 0, life: 1, s0: 0, s1: 0, rot: 0, spin: 0, c: BLANK, a: 1 }));
    const ob = scene.onBeforeRenderObservable.add(() => this.frame()); this.off = () => scene.onBeforeRenderObservable.remove(ob);
  }
  add(p: Painter): () => void { this.painters.push(p); return () => { const i = this.painters.indexOf(p); if (i >= 0) this.painters.splice(i, 1); if (!this.painters.length) this.dispose(); }; }

  /** Starts an effect. The oldest makes room when the pool is full. */
  start(def: FxDef, look: Look, x: number, y: number, z: number, gy: number, dx: number, dy: number, dz: number, r = 1, pw = 1): Fx {
    let f = this.fx[0], best = -1; for (const q of this.fx) { if (!q.on) { f = q; break; } const s = q.age / q.life; if (s > best) { best = s; f = q; } }
    f.on = true; f.def = def; f.look = look; f.age = 0; f.life = def.life; f.seed = (this.seq = this.seq % 997 + 1); f.x = x; f.y = y; f.z = z; f.gy = gy; f.r = r * (this.reduced && !def.reach ? 0.75 : 1); f.pw = pw;
    const L = Math.hypot(dx, dy, dz) || 1; f.dx = dx / L; f.dy = dy / L; f.dz = dz / L; return f;
  }
  /** Brings an effect `d` metres toward the eye, so a big body does not swallow the flash on its own skin. */
  toEye(f: Fx, d: number): Fx { const E = this.pen.E, x = E[0] - f.x, y = E[1] - f.y, z = E[2] - f.z, m = Math.hypot(x, y, z); if (m > d * 2) { f.x += x / m * d; f.y += y / m * d; f.z += z / m * d; } return f; }
  /** Leaves one loose bit in the air. Dropped when there is no room. */
  bit(l: Layer, t: Tile, x: number, y: number, z: number, vx: number, vy: number, vz: number, g: number, life: number, s0: number, s1: number, c: RGB, a = 1, spin = 0): void {
    if (this.reduced) return; for (const b of this.bits) if (!b.on) { b.on = true; b.l = l; b.t = t; b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.g = g; b.age = 0; b.life = life; b.s0 = s0; b.s1 = s1; b.rot = spin ? this.seq++ % 6 : 0; b.spin = spin; b.c = c; b.a = a; return; }
  }
  /** A count for this tier and this player. */
  n(full: number): number { return Math.max(1, Math.round(full * this.share)); }
  /** A number that changes a dozen times a second, for lightning's shape. Never its brightness; and still for reduced motion. */
  jit(seed: number): number { return this.reduced ? seed : seed + Math.floor(this.now * 14) * 7.31; }

  /** The light a thing throws on the ground. Mostly laid over it in its own colour: light only ADDED to pale sand or paving turns white and loses its hue. One smaller layer on a phone: it is the widest thing drawn, so the dearest. */
  lit(x: number, gy: number, z: number, size: number, c: RGB, a: number): void { this.pen.flat(BODY, 'pool', x, gy + 0.022, z, size * (this.phone ? 0.75 : 1), 0, c, a * 0.6); if (!this.phone) this.pen.flat(GLOW, 'pool', x, gy + 0.0225, z, size * 0.7, 0, c, a * 0.3); }

  private readonly sheets: AbstractMesh[] = []; private look = 0;
  /**
   * A wide flat see-through floor (World 1's paving, a cloud sea) sorts after the kit by default and would be painted OVER every effect standing on it: found in
   * the first film, where spells showed on grass and monsters and nowhere on the court. Such sheets are told to go first. Looked for now and then, because
   * places stream in; given back when the kit goes.
   */
  private floorsFirst(): void {
    if (this.look-- > 0) return; this.look = 90;
    for (const m of this.scene.meshes) {
      if (m.alphaIndex !== Number.MAX_VALUE || m.infiniteDistance || !m.material || !m.isEnabled()) continue; const b = m.getBoundingInfo().boundingBox, lo = b.minimumWorld, hi = b.maximumWorld;
      if (hi.y - lo.y > 1.5 || Math.max(hi.x - lo.x, hi.z - lo.z) < SHEET_M || !m.material.needAlphaBlendingForMesh(m)) continue; m.alphaIndex = ORDER - 1; this.sheets.push(m);
    }
  }

  /**
   * How strongly one piece of a wide effect may be drawn where it stands: held back by a foe that is winding up THERE (not at the effect's middle), and thinned
   * within a few metres of the eye, where a knee-high flame would fill a phone.
   */
  room(x: number, y: number, z: number): number { const E = this.pen.E, d = Math.hypot(E[0] - x, E[1] - y, E[2] - z); return this.hold(x, z) * (d < NEAR_M ? Math.max(0.12, (d - 1.6) / (NEAR_M - 1.6)) : 1); }

  private hold(x: number, z: number): number { for (let i = 0; i < this.waryN; i++) { const dx = this.wary[i * 2] - x, dz = this.wary[i * 2 + 1] - z; if (dx * dx + dz * dz < 9) return 0.55; } return 1; }

  frame(): void {
    const amount = fxAmount(), dt = this.dt = Math.min(0.05, Math.max(0, this.scene.getEngine().getDeltaTime() / 1000)), pen = this.pen; this.now += dt; this.reduced = motionPolicy().reduced; this.share = (this.phone ? 0.6 : 1) * (this.reduced ? 0.5 : 1) * Math.min(1.25, 0.4 + 0.6 * amount);
    this.floorsFirst(); pen.begin(this.scene.activeCamera); pen.glowGain = Math.min(1.25, amount) * (this.reduced ? 0.6 : 1);
    pen.gain = 1; for (const p of this.painters) p.ground?.(this);
    for (const f of this.fx) { if (!f.on) continue; f.age += dt; if (f.age >= f.life) { f.on = false; continue; } if (f.def.ground) { pen.gain = this.hold(f.x, f.z); f.def.ground(this, f, f.age / f.life); } }
    for (const b of this.bits) {
      if (!b.on) continue; b.age += dt; const u = b.age / b.life; if (u >= 1) { b.on = false; continue; }
      b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rot += b.spin * dt; const s = b.s0 + (b.s1 - b.s0) * u; pen.gain = 1; pen.sprite(b.l, b.t, b.x, b.y, b.z, s, s, b.rot, b.c, b.a * (u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88));
    }
    pen.gain = 1; for (const p of this.painters) p.air?.(this);
    for (const f of this.fx) if (f.on && f.def.air) { pen.gain = this.hold(f.x, f.z); f.def.air(this, f, f.age / f.life); }
    pen.gain = 1; pen.end();
  }
  dispose(): void { if (!this.off) return; this.off(); this.off = null; kits.delete(this.scene); this.painters.length = 0; for (const m of this.sheets) m.alphaIndex = Number.MAX_VALUE; this.sheets.length = 0; this.pen.dispose(); this.tex.dispose(); }
}

const kits = new WeakMap<Scene, FxKit>();
/** The scene's kit, made at the first ask (so never while every switch is 0). It goes with its last painter. */
export function fxKitFor(scene: Scene): FxKit { let k = kits.get(scene); if (!k) { k = new FxKit(scene, String(scene.metadata?.felTier ?? 'desktop')); kits.set(scene, k); (scene.metadata ??= {}).felMagicFx = k; } return k; }
/** The kit if there is one. */
export const fxKitOf = (scene: Scene): FxKit | null => kits.get(scene) ?? null;
