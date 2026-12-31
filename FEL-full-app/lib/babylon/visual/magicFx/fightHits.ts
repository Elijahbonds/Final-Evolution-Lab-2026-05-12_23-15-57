/**
 * THE FIGHT MODES' HITS IN THE SAME SHAPES (lane/magic-fx, `fx.fightOne`): combat/combatFx.ts hands its hits over, and a weapon's streak becomes the whole sheet
 * its blade cuts. 0 = neither is built.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { BODY, GLOW } from './batch';
import { drawAura, type AuraState } from './fightAura';
import { clamp01, fxKitFor, h01, outCubic, type FxDef, type FxKit, type Painter } from './kit';
import { lookOf, type Look } from './palette';
import { SLAM } from './worldMarks';
import { BLOW, BROKEN, GUARD, HELD, HIT_FINISH, HIT_HEAVY, HIT_LIGHT, PARRY } from './strikes';

type Kind = 'light' | 'medium' | 'heavy' | 'special' | 'guard' | 'break' | 'parry';
const HOW: Readonly<Record<Kind, { def: FxDef; r: number; look: Look }>> = {
  light: { def: HIT_LIGHT, r: 1, look: BLOW }, medium: { def: HIT_LIGHT, r: 1.35, look: BLOW }, heavy: { def: HIT_HEAVY, r: 1, look: BLOW }, special: { def: HIT_FINISH, r: 1, look: BLOW },
  guard: { def: HELD, r: 0.85, look: GUARD }, break: { def: BROKEN, r: 1, look: BLOW }, parry: { def: PARRY, r: 0.72, look: GUARD },
};
/** Specials landing within this many seconds of one another are one blow on a crowd. */
const SAME_MOMENT = 0.2;
/** How much of the glow is left where it is painted into the body (phones). First value, by eye. */
const FOLD = 0.6;
/** Keeps the scene's kit alive for a mode with no view of its own, and draws a hit with it. */
export class FightHits implements Painter {
  private readonly kit: FxKit; private readonly off: () => void;
  constructor(scene: Scene) { this.kit = fxKitFor(scene); this.off = this.kit.add(this); if (this.kit.phone) this.kit.pen.fold = FOLD; }
  /** `at` the contact, `from` the striker: the blow runs on from him; a guard faces him. */
  hit(at: { x: number; y: number; z: number }, from: { x: number; z: number } | null, kind: Kind, tint?: string): void {
    const h = this.room(kind); let dx = from ? at.x - from.x : 0, dz = from ? at.z - from.z : 1; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const back = kind === 'guard' || kind === 'break' || kind === 'parry' ? -1 : 1, off = back < 0 ? 0.36 : 0.22;
    this.kit.start(h.def, tint ? lookOf(tint) : h.look, at.x - dx * off, at.y, at.z - dz * off, Math.max(0, at.y - 1.2), dx * back, back > 0 ? 0.1 : 0, dz * back, h.r);
  }
  private lastAt = -1; private many = 0;
  /** One special that lands on a whole crowd: the first rival has the full crossing cuts, the second smaller ones, the rest a flash each, or eight of them hide everyone they hit. */
  private room(kind: Kind): { def: FxDef; r: number; look: Look } {
    const h = HOW[kind]; if (kind !== 'special') return h; const t = this.kit.now; this.many = this.lastAt >= 0 && t - this.lastAt < SAME_MOMENT ? this.many + 1 : 0; this.lastAt = t;
    return this.many === 0 ? h : this.many === 1 ? { ...h, r: h.r * 0.6 } : { def: HIT_LIGHT, r: 1.5, look: h.look };
  }
  /** A body thrown on the floor. */
  slam(at: { x: number; y: number; z: number }, k: number, tint?: string): void { this.kit.start(SLAM, tint ? lookOf(tint) : BLOW, at.x, at.y, at.z, at.y, 0, 0, 1, 2.1 * k); }
  /** Smoke: a few soft lobes that swell and thin, never a grey ball. */
  puff(at: { x: number; y: number; z: number }, k: number, tint?: string): void { this.kit.start(PUFF, lookOf(tint ?? '#e4ddd0'), at.x, at.y, at.z, Math.max(0, at.y - 0.6), 0, 1, 0, k); }
  /** Chunks of what gave way. */
  debris(at: { x: number; y: number; z: number }, k: number, tint?: string): void { this.kit.start(CHUNKS, lookOf(tint ?? '#6b5a48'), at.x, at.y, at.z, 0, 0, 1, 0, k); }
  /** Gone from here, there now: the shape of the body left along the way, faint where it left and full where it lands. */
  blink(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, tint?: string): void { const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz), l = lookOf(tint ?? '#cfe8ff'); if (d > 0.2) this.kit.start(FLICKER, l, from.x, from.y, from.z, from.y, dx, 0, dz, d); this.puff({ x: to.x, y: to.y + 0.3, z: to.z }, 0.9, tint); }
  private readonly auras = new Map<string, AuraState>();
  /** The fighter's meter this tick, 0 to 1; 0 takes it away. */
  aura(key: string, x: number, y: number, z: number, level: number, hex: string): void { const a = this.auras.get(key); if (level <= 0) { this.auras.delete(key); return; } if (a) { a.x = x; a.y = y; a.z = z; a.level = level; a.hex = hex; } else this.auras.set(key, { x, y, z, level, hex }); }
  /** (its hits are the kit's own) */
  air(k: FxKit): void { let i = 3; for (const a of this.auras.values()) drawAura(k, a, i += 7); }
  dispose(): void { this.off(); }
}

const PUFF: FxDef = { life: 0.6, air(k, f, u) { const n = k.phone ? 4 : 7, a = clamp01((1 - u) * 1.3) * Math.min(1, u * 10) * 0.6; for (let i = 0; i < n; i++) { const th = i / n * Math.PI * 2 + f.seed, q = f.r * (0.12 + 0.42 * outCubic(u)), s = f.r * (0.4 + 0.45 * u) * (0.8 + 0.4 * h01(f.seed, i)); k.pen.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', f.x + Math.cos(th) * q, f.y + u * 0.35 * f.r + 0.15 * h01(f.seed, i + 5), f.z + Math.sin(th) * q, s, s, th + u, i % 3 ? f.look.main : f.look.core, a); } } };
const CHUNKS: FxDef = { life: 0.95, air(k, f, u) { const n = k.phone ? 7 : 14, t = u * f.life, a = clamp01((1 - u) * 4); for (let i = 0; i < n; i++) { const th = h01(f.seed, i) * Math.PI * 2, v = 1.2 + 2.2 * h01(f.seed, i + 20), y = f.y + (1.4 + 2.4 * h01(f.seed, i + 40)) * t - 5.5 * t * t; if (y > f.gy) k.pen.rock(f.x + Math.cos(th) * v * t, y, f.z + Math.sin(th) * v * t, (0.09 + 0.15 * h01(f.seed, i + 60)) * Math.min(1.5, f.r), t * 9 + i, t * 7, i, i % 2 ? f.look.main : f.look.deep, a); } } };
/** r = how far it went. The ghosts go out one after another, from where it left. */
const FLICKER: FxDef = { life: 0.45, reach: true, air(k, f, u) { const n = k.reduced ? 2 : k.phone ? 3 : 5; for (let i = 0; i < n; i++) { const v = i / Math.max(1, n - 1) * 0.92, a = clamp01(0.25 + 0.75 * v - u * (1.5 - 0.6 * v)), x = f.x + f.dx * f.r * v, z = f.z + f.dz * f.r * v; if (a <= 0) continue; k.pen.sprite(BODY, 'orb', x, f.gy + 0.8, z, 0.62, 1.5, 0, f.look.main, a * 0.6); k.pen.sprite(BODY, 'orb', x, f.gy + 1.5, z, 0.3, 0.36, 0, f.look.main, a * 0.75); k.pen.sprite(BODY, 'orb', x, f.gy + 0.86, z, 0.22, 1, 0, f.look.core, a * 0.6); } const m = f.r * 0.5; k.pen.stroke(BODY, 'leaf', f.x, f.gy + 0.95, f.z, f.x + f.dx * f.r, f.gy + 0.95, f.z + f.dz * f.r, Math.min(0.5, m), Math.min(0.5, m), f.look.main, clamp01(0.7 - u * 1.8)); } };

const N = 13;
/** A blade's cut: the sheet between its tip and its foot over the last few frames, in the fighter's colour. `strength()` 0..1, read each frame. */
export class BladeCut implements Painter {
  private readonly tip = new Float32Array(N * 3); private readonly foot = new Float32Array(N * 3); private n = 0; private readonly off: () => void; private readonly look: Look;
  constructor(scene: Scene, private readonly tipNode: TransformNode, private readonly prop: TransformNode, hex: string, private readonly strength: () => number, /** how much of the prop, from the tip, cuts */ private readonly share: number) { this.look = lookOf(hex); this.off = fxKitFor(scene).add(this); }
  air(k: FxKit): void {
    const s = this.strength(); if (s <= 0.02) { this.n = 0; return; } const t = this.tip, f = this.foot, a = this.tipNode.computeWorldMatrix(true).m, b = this.prop.getWorldMatrix().m; t.copyWithin(3, 0, (N - 1) * 3); f.copyWithin(3, 0, (N - 1) * 3);
    for (let i = 0; i < 3; i++) { t[i] = a[12 + i]; f[i] = a[12 + i] + (b[12 + i] - a[12 + i]) * this.share; } this.n = Math.min(N, this.n + 1); const L = this.look, n = this.n; if (n < 2) return;
    // The cut is a flat sheet, so from the side it is a hair: the way the tip went is drawn as well, always broadside to the eye.
    k.pen.ribbon(BODY, 'line', t, n, 0.2, 0.05, L.main, 0.95 * s, L.deep, 0); k.pen.ribbon(BODY, 'line', t, n, 0.1, 0.02, L.core, s, L.main, 0);
    k.pen.web(BODY, 'solid', t, f, n, L.main, L.deep, 0.5 * s); k.pen.web(BODY, 'solid', t, f, n, L.main, L.main, 0.85 * s, 0.62); k.pen.web(GLOW, 'solid', t, f, n, L.core, L.main, 0.75 * s, 0.86);
  }
  dispose(): void { this.off(); }
}
