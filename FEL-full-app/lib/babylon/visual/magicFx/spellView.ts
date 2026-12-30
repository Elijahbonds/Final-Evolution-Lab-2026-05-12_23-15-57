/**
 * SPELLS, DRAWN (lane/magic-fx, `fx.magicOne`): four beats. It is drawn in to the hand while the sim is casting, let go from the hand on the frame the sim lets
 * go, flies the sim's own line (the picture joins it within an eighth of a second), and lands on the body it struck. Reads the sim, writes nothing.
 */
import type { Scene } from '@babylonjs/core';
import type { ActorId, AdventureActor, AdventureBus, Element } from '@/lib/babylon/adventure/contracts';
import { fightStateOf } from '@/lib/babylon/adventure/combat/fightState';
import type { MagicSystem } from '@/lib/babylon/adventure/magic/index';
import { castLook } from '@/lib/babylon/adventure/magic/castLook';
import { ART, CONE, FIZZLE, MARK, RELEASE, SPLASH, WAVE, foeHead, foeTail, gather, hoop, ringOf } from './elements';
import { BODY, GLOW } from './batch';
import { Hands, type Point } from './hands';
import { clamp01, fxKitFor, outCubic, type FxKit, type Painter } from './kit';
import { INSIGHT_IN, LIFT_THROW, STILL_IN, STILL_OUT, WARD_POP, insight, lift, mindCharge, still, ward } from './mind';
import { FOE, LOOK, MIND, STAR } from './palette';
import { HIT_LIGHT, RISE } from './strikes';
import { SpellHeat } from './spellHeat';
import { heatOneOn, magicOneOn } from './switches';

/** How big a bolt is drawn (metres across its heart). The sim's own reach of it does not change. */
export const BOLT_SIZE = 0.66;
/** The picture leaves the hand and is on the sim's line this many seconds later. */
export const JOIN_SEC = 0.12;
const TRAIL = 14, STEP = 0.42, BARRIER_FULL = 40, INSIGHT_FULL = 5;

export interface SpellViewOptions { scene: Scene; bus: AdventureBus; magic: MagicSystem; actors: ReadonlyMap<ActorId, AdventureActor>; localPlayerId: ActorId; shake?: ((amp: number, ms: number) => void) | null }
interface Slot { live: boolean; age: number; seed: number; ox: number; oy: number; oz: number; x: number; y: number; z: number; dx: number; dy: number; dz: number; gy: number; hit: boolean; foe: boolean; el: Element | null; pts: Float32Array; n: number }
interface Aura { ward: number; share: number; sx: number; sz: number; sa: number; eye: number }

export class SpellView implements Painter {
  readonly kit: FxKit; private readonly hands: Hands; private readonly slots: Slot[]; private readonly auras = new Map<ActorId, Aura>(); private readonly offs: (() => void)[] = []; private readonly h: Point = { x: 0, y: 0, z: 0 }; private readonly h2: Point = { x: 0, y: 0, z: 0 };
  private slow = 0; private slowAge = 0; private holdAge = 0; private held: ActorId | null = null; private seq = 0;

  constructor(private readonly o: SpellViewOptions) {
    this.kit = fxKitFor(o.scene); this.hands = new Hands(o.scene); this.offs.push(this.kit.add(this));
    this.slots = o.magic.bolts.shots.map(() => ({ live: false, age: 0, seed: 0, ox: 0, oy: 0, oz: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, gy: 0, hit: false, foe: false, el: null, pts: new Float32Array(TRAIL * 3), n: 0 }));
    if (heatOneOn() && !this.kit.phone) { const heat = new SpellHeat(this.kit); this.offs.push(() => heat.dispose()); }
    const { bus, actors } = o, k = this.kit;
    this.offs.push(bus.on('spell:cast', (e) => { const a = actors.get(e.actorId); if (a && magicOneOn()) this.released(a, e.spellId, e.element); }));
    this.offs.push(bus.on('damage', (e) => {
      if (!magicOneOn()) return; const t = actors.get(e.targetId); if (!t) return; const from = e.sourceId ? actors.get(e.sourceId) : undefined, dx = from ? from.pos.x - t.pos.x : 0, dz = from ? from.pos.z - t.pos.z : 1, m = Math.hypot(dx, dz) || 1;
      const au = this.auras.get(t.id); if (au && au.ward > 0) { au.sx = dx / m; au.sz = dz / m; au.sa = 1; }
      if (e.source !== 'spell' || e.outcome === 'iframe' || e.outcome === 'dodged') return;
      let best: Slot | null = null, bd = t.radius + 2.6; for (let i = 0; i < this.slots.length; i++) { const p = o.magic.bolts.shots[i]; if (!p.active || p.ownerId !== e.sourceId) continue; const d = Math.hypot(p.x - t.pos.x, p.z - t.pos.z); if (d < bd) { bd = d; best = this.slots[i]; } }
      const el = e.element, big = Math.min(1.35, Math.max(0.8, t.height / 1.9)), y = best ? Math.min(t.pos.y + t.height * 0.85, Math.max(t.pos.y + 0.3, best.y)) : t.pos.y + t.height * 0.6, r = t.radius * 0.9;
      if (best) { best.hit = true; const x = t.pos.x - best.dx * r, z = t.pos.z - best.dz * r; this.land(best.foe ? null : el, x, y, z, t.pos.y, best.dx, best.dz, big, e.sourceId === o.localPlayerId || e.targetId === o.localPlayerId); }
      else k.start(HIT_LIGHT, el ? LOOK[el] : MIND, t.pos.x + dx / m * r, y, t.pos.z + dz / m * r, t.pos.y, -dx / m, 0.2, -dz / m, big * 1.3);
    }));
    for (const ev of ['revive', 'level', 'fusion'] as const) this.offs.push(bus.on(ev, (e: { actorId: ActorId; active?: boolean }) => { const a = actors.get(e.actorId); if (a && magicOneOn() && e.active !== false) { const el = ev === 'fusion' ? a.stats.element : null; k.start(RISE, el ? LOOK[el] : STAR, a.pos.x, a.pos.y + 1, a.pos.z, a.pos.y, 0, 1, 0, ev === 'fusion' ? 1.35 : 1); } }));
  }

  private hostile(a: AdventureActor): boolean { const me = this.o.actors.get(this.o.localPlayerId); return !!me && a.id !== me.id && a.team !== me.team; }
  /** The hand the spell leaves (its cast table), or a hand's place in front of the chest. */
  private hand(a: AdventureActor, bone: 'RightHand' | 'LeftHand' | 'both'): Point {
    const h = this.h, q = this.h2, s = Math.sin(a.facingYaw), c = Math.cos(a.facingYaw); let ok = this.hands.at(a.id, bone === 'LeftHand' ? 'LeftHand' : 'RightHand', h);
    if (ok && bone === 'both' && this.hands.at(a.id, 'LeftHand', q)) { h.x = (h.x + q.x) / 2; h.y = (h.y + q.y) / 2; h.z = (h.z + q.z) / 2; }
    if (ok && Math.hypot(h.x - a.pos.x, h.z - a.pos.z) > a.radius + 2.5) ok = false;   // (a body still being placed)
    if (!ok) { const side = bone === 'both' ? 0 : 0.24; h.x = a.pos.x + s * (a.radius + 0.12) + c * side; h.y = a.pos.y + a.height * 0.62; h.z = a.pos.z + c * (a.radius + 0.12) - s * side; } else { h.x += s * 0.14; h.y += 0.04; h.z += c * 0.14; }
    return h;
  }
  private yaw(a: AdventureActor): number { const t = a.lock ? this.o.actors.get(a.lock.actorId) : undefined; return t ? Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) : a.facingYaw; }

  private released(a: AdventureActor, spellId: string, el: Element | null): void {
    const spell = this.o.magic.spells.get(spellId), k = this.kit; if (!spell) return; const yaw = this.yaw(a), dx = Math.sin(yaw), dz = Math.cos(yaw), foe = this.hostile(a), look = foe ? FOE : el ? LOOK[el] : MIND, mine = a.id === this.o.localPlayerId, h = this.hand(a, castLook(spell).bone);
    switch (spell.shape) {
      case 'cone': k.start(CONE[el ?? 'light'], look, a.pos.x, h.y, a.pos.z, a.pos.y, dx, 0, dz, spell.rangeM); k.start(RELEASE, look, h.x, h.y, h.z, a.pos.y, dx, 0, dz, 1.1); if (mine) this.o.shake?.(0.05, 160); break;
      case 'nova': k.start(WAVE[el ?? 'light'], look, a.pos.x, a.pos.y + 1, a.pos.z, a.pos.y, dx, 0, dz, spell.radiusM ?? 4); if (el) k.start(MARK[el], look, a.pos.x, a.pos.y, a.pos.z, a.pos.y, dx, 0, dz, 1.5); if (mine) this.o.shake?.(0.08, 220); break;
      case 'bolt': case 'grab': k.start(RELEASE, look, h.x, h.y, h.z, a.pos.y, dx, 0, dz, 0.75); break;
      default: if (spell.mind === 'foresight') k.start(INSIGHT_IN, look, a.pos.x, a.pos.y + a.height * 0.92, a.pos.z, a.pos.y, dx, 0, dz); else if (spell.mind === 'slowTime') k.start(STILL_IN, look, a.pos.x, a.pos.y, a.pos.z, a.pos.y, dx, 0, dz, 3.4);
    }
  }
  private land(el: Element | null, x: number, y: number, z: number, gy: number, dx: number, dz: number, r: number, near: boolean): void {
    const e = el ?? 'shadow', look = el ? LOOK[el] : FOE, k = this.kit; if (el) { k.toEye(k.start(SPLASH[e], look, x, y, z, gy, dx, 0.1, dz, r), 0.35); if (y - gy < 2.4) k.start(MARK[e], look, x, y, z, gy, dx, 0, dz, r); } else k.start(HIT_LIGHT, FOE, x, y, z, gy, dx, 0.2, dz, 1.8 * r);
    if (near) this.o.shake?.(0.05, 120);
  }

  ground(k: FxKit): void {
    if (!magicOneOn()) return; const me = this.o.actors.get(this.o.localPlayerId), on = !!me && this.o.magic.slowTimeActive(me.id); if (me && this.slow > 0.5 && !on && this.slowAge > 0) { k.start(STILL_OUT, MIND, me.pos.x, me.pos.y, me.pos.z, me.pos.y, 0, 0, 1, 3.4); this.slowAge = -1; }
    if (on) this.slowAge = Math.max(0, this.slowAge) + k.dt; this.slow = clamp01(this.slow + k.dt * (on ? 4 : -5)); if (me && this.slow > 0) still(k, me.pos.x, me.pos.y, me.pos.z, this.slow, Math.max(0, this.slowAge));
  }
  air(k: FxKit): void {
    const { magic, actors } = this.o; if (!magicOneOn()) { for (const s of this.slots) s.live = false; return; }
    for (const a of actors.values()) this.body(k, a);
    this.hold(k);
    for (let i = 0; i < this.slots.length; i++) {
      const p = magic.bolts.shots[i], s = this.slots[i];
      if (!p.active) { if (s.live) { s.live = false; if (!s.hit) k.start(FIZZLE, s.foe ? FOE : s.el ? LOOK[s.el] : MIND, s.x, s.y, s.z, s.gy, s.dx, 0, s.dz); } continue; }
      if (!s.live || s.hit) {   // just fired: it starts at the hand
        const a = actors.get(p.ownerId); s.live = true; s.hit = false; s.age = 0; s.n = 0; s.seed = ++this.seq % 97; s.el = p.spec.element; s.foe = !!a && this.hostile(a); s.gy = a ? a.pos.y : p.y - 1; if (a) { const h = this.hand(a, 'RightHand'); s.ox = h.x - p.x; s.oy = h.y - p.y; s.oz = h.z - p.z; } else s.ox = s.oy = s.oz = 0;
      }
      s.age += k.dt; const v = Math.hypot(p.vx, p.vy, p.vz) || 1, w = 1 - outCubic(s.age / JOIN_SEC); s.dx = p.vx / v; s.dy = p.vy / v; s.dz = p.vz / v; s.x = p.x + s.ox * w; s.y = p.y + s.oy * w; s.z = p.z + s.oz * w;
      this.flight(k, s);
    }
  }

  private flight(k: FxKit, s: Slot): void {
    const q = s.pts, L = s.el ? LOOK[s.el] : MIND, A = s.el ? ART[s.el] : null, z = BOLT_SIZE;
    if (!s.n || Math.hypot(q[0] - s.x, q[1] - s.y, q[2] - s.z) >= STEP) { q.copyWithin(3, 0, (TRAIL - 1) * 3); q[0] = s.x; q[1] = s.y; q[2] = s.z; s.n = Math.min(TRAIL, s.n + 1); if (A && !s.foe && s.n > 1) A.shed(k, s.x, s.y, s.z); }
    const n = Math.min(s.n + 1, TRAIL), p = k.pts; p[0] = s.x; p[1] = s.y; p[2] = s.z; for (let i = 3; i < n * 3; i++) p[i] = q[i - 3];
    k.lit(s.x, s.gy, s.z, 2.4, s.foe ? FOE.main : L.main, 0.6);
    if (s.foe) { if (n > 2) foeTail(k, n, z); foeHead(k, s.x, s.y, s.z, s.dx, s.dy, s.dz, z * 1.15, s.age, s.gy); } else if (A) { if (n > 2) A.tail(k, n, z); A.head(k, s.x, s.y, s.z, s.dx, s.dy, s.dz, z, s.age, s.seed, false); } else mindCharge(k, s.x, s.y, s.z, 1);
  }

  /** What a body wears: a charge in the hand, the ward, the open eye. */
  private body(k: FxKit, a: AdventureActor): void {
    const c = this.o.magic.castingOf(a.id), fs = fightStateOf(a);
    if (c) {
      const look = castLook(c.spell), t = clamp01(c.t01 * c.spell.castSec / Math.max(0.05, look.releaseSec)), h = this.hand(a, look.bone), yaw = this.yaw(a), foe = this.hostile(a), el = c.spell.kind === 'partner' ? a.stats.element ?? this.partnerElement(a) : c.spell.element, s = BOLT_SIZE * (0.3 + 0.62 * outCubic(t)), dx = Math.sin(yaw), dz = Math.cos(yaw);
      k.lit(h.x, a.pos.y, h.z, 2.8 * t, foe ? FOE.main : el ? LOOK[el].main : MIND.main, 0.7 * t);
      // the body hides its own hand from the camera behind it: a ring closing on the feet says how far the cast is
      if (!foe) { const r = 1.35 - 0.8 * t, on = 0.35 + 0.6 * t; if (el) ringOf(k, el, a.pos.x, a.pos.y + 0.034, a.pos.z, 0, 1, 0, r, on, 1); else hoop(k, BODY, a.pos.x, a.pos.y + 0.034, a.pos.z, 0, 1, 0, r, MIND.main, on); }
      if (foe) foeHead(k, h.x, h.y, h.z, dx, 0, dz, s, k.now, a.pos.y); else if (el) { gather(k, h.x, h.y, h.z, LOOK[el], t, 0.95); ART[el].head(k, h.x, h.y, h.z, dx, 0, dz, s, k.now, 1, true); if (el === 'fire' || el === 'light') k.pen.sprite(GLOW, 'dot', h.x, h.y, h.z, 1.5 * t, 1.5 * t, 0, LOOK[el].main, 0.35 * t); } else mindCharge(k, h.x, h.y, h.z, t);
    }
    const warded = fs.barrierHp > 0, eyed = fs.foresightSec > 0; let au = this.auras.get(a.id); if (!warded && !eyed && !au) return; if (!au) { au = { ward: 0, share: 1, sx: 0, sz: 1, sa: 0, eye: 0 }; this.auras.set(a.id, au); }
    const cy = a.pos.y + a.height * 0.5; au.sa = Math.max(0, au.sa - k.dt * 4);
    if (warded) { au.ward = Math.min(1, au.ward + k.dt * 3.4); au.share = clamp01(fs.barrierHp / BARRIER_FULL); } else if (au.ward > 0) { if (fs.barrierSec > 0) { au.ward = 0; k.start(WARD_POP, MIND, a.pos.x, cy, a.pos.z, a.pos.y, 0, 0, 1, a.radius + 0.62); } else au.ward = Math.max(0, au.ward - k.dt * 3.5); }
    if (au.ward > 0) ward(k, a.pos.x, a.pos.y, a.pos.z, a.radius + 0.62, a.height, au.share, au.ward * (fs.barrierSec < 1 && warded && !k.reduced ? 0.75 + 0.25 * Math.cos(fs.barrierSec * 9) : 1), au.sx, au.sz, au.sa);
    au.eye = clamp01(au.eye + k.dt * (eyed ? 5 : -5)); if (au.eye > 0) insight(k, a.pos.x, a.pos.y + a.height + 0.32, a.pos.z, a.pos.y, fs.foresightSec / INSIGHT_FULL, au.eye);
    if (au.ward <= 0 && au.eye <= 0) this.auras.delete(a.id);
  }
  private partnerElement(a: AdventureActor): Element | null { const p = a.partnerId ? this.o.actors.get(a.partnerId) : undefined; return p?.stats.element ?? null; }

  private hold(k: FxKit): void {
    const me = this.o.actors.get(this.o.localPlayerId), id = me ? this.o.magic.holdingOf(me.id) : null, t = id ? this.o.actors.get(id) : undefined;
    if (me && t) { this.holdAge += k.dt; this.held = id; const h = this.hand(me, 'RightHand'); lift(k, h.x, h.y, h.z, t.pos.x, t.pos.y + t.height * 0.5, t.pos.z, me.pos.y, Math.max(0.5, t.height * 0.55), this.holdAge); return; }
    if (this.held && me) { const b = this.o.actors.get(this.held); if (b && fightStateOf(b).thrownSec > 0) { const v = Math.hypot(b.vel.x, b.vel.z), yaw = v > 1 ? Math.atan2(b.vel.x, b.vel.z) : me.facingYaw; k.start(LIFT_THROW, MIND, b.pos.x, b.pos.y + b.height * 0.5, b.pos.z, me.pos.y, Math.sin(yaw), 0, Math.cos(yaw), 0.9); this.o.shake?.(0.05, 120); } }
    this.held = null; this.holdAge = 0;
  }
  dispose(): void { for (const f of this.offs) f(); this.offs.length = 0; this.hands.clear(); this.auras.clear(); }
}
