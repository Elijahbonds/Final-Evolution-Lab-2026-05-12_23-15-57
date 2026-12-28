/**
 * THE FIGHT MODES' HITS IN THE SAME SHAPES (lane/magic-fx, `fx.fightOne`): combat/combatFx.ts hands its hits over, and a weapon's streak becomes the whole sheet
 * its blade cuts. 0 = neither is built.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { BODY, GLOW } from './batch';
import { fxKitFor, type FxDef, type FxKit, type Painter } from './kit';
import { lookOf, type Look } from './palette';
import { BLOW, BROKEN, GUARD, HELD, HIT_FINISH, HIT_HEAVY, HIT_LIGHT, PARRY } from './strikes';

type Kind = 'light' | 'medium' | 'heavy' | 'special' | 'guard' | 'break' | 'parry';
const HOW: Readonly<Record<Kind, { def: FxDef; r: number; look: Look }>> = {
  light: { def: HIT_LIGHT, r: 1, look: BLOW }, medium: { def: HIT_LIGHT, r: 1.35, look: BLOW }, heavy: { def: HIT_HEAVY, r: 1, look: BLOW }, special: { def: HIT_FINISH, r: 1, look: BLOW },
  guard: { def: HELD, r: 0.85, look: GUARD }, break: { def: BROKEN, r: 1, look: BLOW }, parry: { def: PARRY, r: 0.9, look: GUARD },
};
/** Keeps the scene's kit alive for a mode with no view of its own, and draws a hit with it. */
export class FightHits implements Painter {
  private readonly kit: FxKit; private readonly off: () => void;
  constructor(scene: Scene) { this.kit = fxKitFor(scene); this.off = this.kit.add(this); }
  /** `at` the contact, `from` the striker: the blow runs on from him; a guard faces him. */
  hit(at: { x: number; y: number; z: number }, from: { x: number; z: number } | null, kind: Kind, tint?: string): void {
    const h = HOW[kind]; let dx = from ? at.x - from.x : 0, dz = from ? at.z - from.z : 1; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const back = kind === 'guard' || kind === 'break' || kind === 'parry' ? -1 : 1, off = back < 0 ? 0.36 : 0.22;
    this.kit.start(h.def, tint ? lookOf(tint) : h.look, at.x - dx * off, at.y, at.z - dz * off, Math.max(0, at.y - 1.2), dx * back, back > 0 ? 0.1 : 0, dz * back, h.r);
  }
  air(): void { /* its hits are the kit's own */ }
  dispose(): void { this.off(); }
}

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
