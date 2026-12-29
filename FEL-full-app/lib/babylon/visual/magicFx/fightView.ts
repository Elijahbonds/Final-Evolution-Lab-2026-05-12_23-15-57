/**
 * STRIKES, GUARDS, FALLS AND WHAT FOES THROW, DRAWN (lane/magic-fx, `fx.hitsOne`). The ground circles under a wind-up are not touched and always lie on top; near
 * a foe that is winding up every effect is held back. Reads the sim, writes nothing.
 */
import type { Scene } from '@babylonjs/core';
import type { ActorId, AdventureActor, AdventureBus, DamageEvent } from '@/lib/babylon/adventure/contracts';
import { fightStateOf } from '@/lib/babylon/adventure/combat/fightState';
import type { CombatSystem } from '@/lib/babylon/adventure/combat/index';
import { FIZZLE, RELEASE, foeHead, foeTail, gather } from './elements';
import { BODY, GLOW } from './batch';
import { Hands, type Point } from './hands';
import { clamp01, fxKitFor, outCubic, type FxKit, type Painter } from './kit';
import { LOOK } from './palette';
import { BLOW, BROKEN, FALL, FOE, GUARD, HELD, HIT_FINISH, HIT_HEAVY, HIT_LAUNCH, HIT_LIGHT, PARRY, SLIP, SLIPPED, STAR, claws, sweep } from './strikes';
import { LIMB_MOVES_MPS, limbOf } from './strikeLimb';
import { hitsOneOn, limbOneOn } from './switches';
import { sceneModeId } from '../../scene/lookPolicy';

/** A blow this strong is a heavy one (the view's own hit-stop line). */
const HEAVY = 20;
/** A hand or foot faster than this against the body leaves its own streak (metres a second); slower, the strike's arc is drawn. assumption: by eye. */
const FAST = 4.5;
/** A blow neither thrown nor taken by the player (the partner's, a rival's on another) is drawn this much smaller: it must not cover the foe the player is reading. */
export const OTHERS = 0.6;
const ENDS = ['RightHand', 'LeftHand', 'RightFoot', 'LeftFoot'] as const, TRAIL = 12;
interface Shot { live: boolean; age: number; pts: Float32Array; n: number; x: number; y: number; z: number; gy: number; dx: number; dz: number }
interface Swing { seen: string; side: number; n: number; end: number; prev: Float32Array; pts: Float32Array; had: boolean }
export interface FightViewOptions { scene: Scene; bus: AdventureBus; combat: CombatSystem; actors: ReadonlyMap<ActorId, AdventureActor>; localPlayerId: ActorId }

export class FightView implements Painter {
  readonly kit: FxKit; private readonly hands: Hands; private readonly shots: Shot[]; private readonly struck = new Map<ActorId, number>(); private readonly swings = new Map<ActorId, Swing>(); private readonly offs: (() => void)[] = []; private readonly q: Point = { x: 0, y: 0, z: 0 };
  constructor(private readonly o: FightViewOptions) {
    this.kit = fxKitFor(o.scene); this.hands = new Hands(o.scene); this.offs.push(this.kit.add(this)); this.shots = o.combat.projectiles.shots.map(() => ({ live: false, age: 0, pts: new Float32Array(TRAIL * 3), n: 0, x: 0, y: 0, z: 0, gy: 0, dx: 0, dz: 1 }));
    this.offs.push(o.bus.on('ko', (e) => { const t = o.actors.get(e.actorId); if (t && hitsOneOn()) this.kit.start(FALL, t.team === o.actors.get(o.localPlayerId)?.team ? GUARD : STAR, t.pos.x, t.pos.y + 0.5, t.pos.z, t.pos.y, 0, 1, 0, Math.min(1.8, Math.max(0.7, t.height / 1.8))); }));
  }

  /** A strike's outcome (the combat view hands it over in place of its own sparks). */
  hit(e: DamageEvent): void {
    const { actors, localPlayerId } = this.o, t = actors.get(e.targetId), k = this.kit; if (!t) return; const s = e.sourceId ? actors.get(e.sourceId) : undefined; let dx = s ? s.pos.x - t.pos.x : Math.sin(t.facingYaw), dz = s ? s.pos.z - t.pos.z : Math.cos(t.facingYaw); const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
    const eye = 0.25 + t.radius * 0.5, r = t.radius, x = t.pos.x + dx * r, y = t.pos.y + t.height * (0.56 + 0.12 * Math.sin(k.now * 91)), z = t.pos.z + dz * r, gy = t.pos.y, big = Math.min(1.5, Math.max(0.75, t.height / 1.9)), onMe = e.targetId === localPlayerId, look = e.element ? LOOK[e.element] : onMe ? FOE : BLOW;
    switch (e.outcome) {
      case 'hit': k.toEye(k.start(e.finisher ? HIT_FINISH : e.launch ? HIT_LAUNCH : e.amount >= HEAVY ? HIT_HEAVY : HIT_LIGHT, look, x, y, z, gy, -dx, e.launch ? 0.8 : 0.1, -dz, onMe || e.sourceId === localPlayerId ? big : big * OTHERS), eye); break;
      case 'parried': k.toEye(k.start(PARRY, GUARD, x + dx * 0.25, t.pos.y + t.height * 0.68, z + dz * 0.25, gy, dx, 0, dz, big), eye); break;
      case 'blocked': k.start(HELD, GUARD, t.pos.x + dx * (t.radius + 0.28), t.pos.y + t.height * 0.6, t.pos.z + dz * (t.radius + 0.28), gy, dx, 0, dz, big); break;
      case 'guardBreak': k.toEye(k.start(BROKEN, BLOW, x + dx * 0.2, t.pos.y + t.height * 0.6, z + dz * 0.2, gy, dx, 0, dz, big), eye); break;
      case 'dodged': { const v = Math.hypot(t.vel.x, t.vel.z), way = v > 1; /* (the shapes it leaves lie along the way it went; standing, across the blow) */ k.start(SLIPPED, SLIP, t.pos.x, gy + 1, t.pos.z, gy, way ? t.vel.z / v : dx, 0, way ? -t.vel.x / v : dz, big); break; }
      default: break;
    }
  }

  ground(k: FxKit): void {   // who is winding up, before anything is drawn
    k.waryN = 0; if (!hitsOneOn()) return; for (const a of this.o.actors.values()) { if ((a.kind !== 'monster' && a.kind !== 'boss') || k.waryN >= 16) continue; const t = this.o.combat.telegraphOf(a.id); if (t && t.phase === 'windup') { k.wary[k.waryN * 2] = a.pos.x; k.wary[k.waryN * 2 + 1] = a.pos.z; k.waryN++; } }
  }
  air(k: FxKit): void {
    const { combat, actors } = this.o, on = hitsOneOn();
    if (!on) { for (const s of this.shots) s.live = false; return; }
    for (const a of actors.values()) { if (a.stats.hp.cur <= 0) continue; if (a.kind === 'monster' || a.kind === 'boss') this.foe(k, a); else this.swing(k, a); }
    for (let i = 0; i < this.shots.length; i++) {
      const p = combat.projectiles.shots[i], s = this.shots[i];
      if (!p.active) { if (s.live) { s.live = false; k.start(FIZZLE, FOE, s.x, s.y, s.z, s.gy, s.dx, 0, s.dz, 1.2); } continue; }
      const own = actors.get(p.ownerId); if (!s.live) { s.live = true; s.age = 0; s.n = 0; s.gy = own ? own.pos.y : p.y - 1; k.start(RELEASE, FOE, p.x, p.y, p.z, s.gy, p.vx, 0, p.vz, 0.8); } s.age += k.dt; s.x = p.x; s.y = p.y; s.z = p.z; const v = Math.hypot(p.vx, p.vz) || 1; s.dx = p.vx / v; s.dz = p.vz / v; const me = actors.get(this.o.localPlayerId); if (me && Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < 5) s.gy = me.pos.y;
      const q = s.pts; if (!s.n || Math.hypot(q[0] - s.x, q[1] - s.y, q[2] - s.z) >= 0.3) { q.copyWithin(3, 0, (TRAIL - 1) * 3); q[0] = s.x; q[1] = s.y; q[2] = s.z; s.n = Math.min(TRAIL, s.n + 1); }
      const n = Math.min(s.n + 1, TRAIL), b = k.pts; b[0] = s.x; b[1] = s.y; b[2] = s.z; for (let j = 3; j < n * 3; j++) b[j] = q[j - 3]; if (n > 2) foeTail(k, n, 0.7); foeHead(k, s.x, s.y, s.z, s.dx, 0, s.dz, 0.78, s.age, s.gy);
    }
  }

  /** A foe: the shot it is drawing in, and the claw lines of its blow. */
  private foe(k: FxKit, a: AdventureActor): void {
    const t = this.o.combat.telegraphOf(a.id); if (!t) { this.struck.delete(a.id); return; }
    if (t.phase === 'windup') { this.struck.delete(a.id); if (t.kind === 'projectile') { const x = a.pos.x + t.lineX * (a.radius + 0.3), y = a.pos.y + a.height * 0.6, z = a.pos.z + t.lineZ * (a.radius + 0.3); gather(k, x, y, z, FOE, t.t01, 1); foeHead(k, x, y, z, t.lineX, 0, t.lineZ, 0.24 + 0.5 * t.t01, k.now, a.pos.y); } return; }
    if (t.kind === 'projectile') return; let at = this.struck.get(a.id); if (at === undefined) { at = k.now; this.struck.set(a.id, at); } const u = (k.now - at) / 0.34; if (u >= 1) return;
    if (t.kind === 'nova') { const r = t.range * outCubic(u); k.pen.flat(BODY, 'ring', a.pos.x, a.pos.y + 0.026, a.pos.z, r * 2.5, 0, FOE.main, 1 - u); return; }
    claws(k, a.pos.x, a.pos.y + a.height * 0.55, a.pos.z, t.lineX, t.lineZ, Math.min(2.6, Math.max(1, t.range * 0.8)), Math.max(1.2, t.arcDeg * Math.PI / 180), u);
  }

  /** A fighter's strike: the streak of the hand or foot that is moving, or the strike's own arc where none is. */
  private swing(k: FxKit, a: AdventureActor): void {
    const fs = fightStateOf(a), mv = fs.move; let w = this.swings.get(a.id); if (!mv) { if (w) { w.seen = ''; w.n = 0; w.had = false; } return; } if (!w) { w = { seen: '', side: 1, n: 0, end: -1, prev: new Float32Array(12), pts: new Float32Array(TRAIL * 3), had: false }; this.swings.set(a.id, w); }
    if (w.seen !== mv.id || fs.moveT < 0.02) { if (w.seen !== mv.id) w.side = -w.side; w.seen = mv.id; w.n = 0; w.end = -1; w.had = false; }
    // Which end of the body is moving, and how fast, against the body itself.
    let best = -1, bv = FAST, named = limbOneOn(sceneModeId(this.o.scene)) ? ENDS.indexOf(limbOf(mv.id) ?? 'RightHand') : -1, nv = 0; if (named >= 0 && !limbOf(mv.id)) named = -1; const q = this.q; for (let i = 0; i < 4; i++) { if (!this.hands.at(a.id, ENDS[i], q)) break; const x = q.x - a.pos.x, y = q.y - a.pos.y, z = q.z - a.pos.z; if (w.had && k.dt > 0) { const v = Math.hypot(x - w.prev[i * 3], y - w.prev[i * 3 + 1], z - w.prev[i * 3 + 2]) / k.dt; if (v > bv && v < 40) { bv = v; best = i; } if (i === named && v < 40) nv = v; } w.prev[i * 3] = x; w.prev[i * 3 + 1] = y; w.prev[i * 3 + 2] = z; } w.had = true;
    if (named >= 0 && (nv > LIMB_MOVES_MPS || w.end === named)) best = named;   // (`fx.limbOne`: the end that lands it, once it moves, whatever else is faster)
    const from = mv.startupSec * 0.5, to = mv.startupSec + mv.activeSec + 0.1, u = (fs.moveT - from) / (to - from); if (u < 0 || u >= 1) return; const heavy = mv.weight !== 'light', el = a.stats.element, look = heavy && el ? LOOK[el] : BLOW;
    if (best >= 0 && best !== w.end) { w.end = best; w.n = 0; }
    if (w.end >= 0 && this.hands.at(a.id, ENDS[w.end], q)) {
      const p = w.pts; p.copyWithin(3, 0, (TRAIL - 1) * 3); p[0] = q.x; p[1] = q.y; p[2] = q.z; w.n = Math.min(TRAIL, w.n + 1); const b = k.pts; b.set(p.subarray(0, w.n * 3)); const s = heavy ? 0.42 : 0.26, f = clamp01(1.4 - u);
      if (w.n > 2) { k.pen.ribbon(BODY, 'line', b, w.n, s * 1.3, 0.02, look.deep, 0.7 * f, look.deep, 0); k.pen.ribbon(BODY, 'energy', b, w.n, s, 0.02, look.main, 0.95 * f, look.main, 0); k.pen.ribbon(GLOW, 'line', b, w.n, s * 0.4, 0.01, look.core, 0.9 * f, look.main, 0); } return;
    }
    sweep(k, a.pos.x, a.pos.y + a.height * (mv.slam ? 0.7 : 0.58), a.pos.z, Math.sin(a.facingYaw), Math.cos(a.facingYaw), Math.min(1.7, Math.max(0.95, mv.range * 0.62)), Math.min(4.2, Math.max(1.1, mv.arcDeg * Math.PI / 180)), u, w.side, mv.launch ? 1.2 : heavy ? 0.45 : 0.15, look, heavy ? 1 : 0.8);
  }
  dispose(): void { for (const f of this.offs) f(); this.offs.length = 0; this.hands.clear(); this.swings.clear(); this.struck.clear(); this.kit.waryN = 0; }
}
