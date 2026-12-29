/**
 * FROM A CAST TO A CHANGE (lane/world-change; docs/WORLD-CHANGE-PLAN.md §4): what a spell, a slam or a landed bolt leaves behind.
 *
 * It LISTENS; no fight or magic rule is edited. After each fixed step it reads the bolts in the air (`MagicSystem.bolts`) and the
 * `spell:cast` event, for your own party only (a foe's or a stranger's magic never shapes the ground you stand on).
 *
 *   ice     no foe locked and water just ahead: a frozen path from your feet along your aim. Cast again to go on.
 *   earth   no foe locked: how you move picks the shape. Standing: a wall. Running: a ramp. In the air: a pillar to land on. In water:
 *           a stepping stone.
 *   others  the bolt MEETS THE GROUND, there it leaves its mark; cast in the air it comes down steeply and opens a crater too.
 *   slam    HEAVY: a hop and straight down (in the air: straight down). A crater under you, deeper from higher.
 *
 * THE BOLT'S FALL. Today a bolt with no target flies level for 20 m, through hills, and ends. Until the rule of the bolt itself says
 * otherwise (the exact change is in docs/handoff/world-change.md, for lane/open-fire or lane/fight-moves) this file tips such a bolt
 * down as it leaves the hand and ends it where it meets the ground or raised stone. A bolt with a target is left alone.
 *
 * Pure: no Babylon. Every number is a first cut [TUNE].
 */
import type { ActorId, AdventureActor, AdventureBus, Element, MoveInput } from '@/lib/babylon/adventure/contracts';
import type { ProjectilePool } from '@/lib/babylon/adventure/combat/projectiles';
import { RIM_OUT, type ChangeField, type NewStamp, type Stamp } from './state';
import type { Reaction } from './react';
import { resultOf, type Material, type Op, type PlaceClass, type Source, type StampKind } from './table';

/** What the rules ask of a place. */
export interface ChangePlace {
  cls: PlaceClass;
  /** The place's own land, unchanged (m). */
  terrainY(x: number, z: number): number;
  /** The water's face (m); -Infinity where there is none. */
  seaY: number;
  /** What a body stands on now (m). */
  surfaceY(x: number, z: number): number;
  materialAt(x: number, z: number): Material;
  /** A pier, a bridge, a floor: nothing is drawn or raised there. */
  deckAt(x: number, z: number): boolean;
  /** The nearest thing that stands on the land and would hang in the air over a hole (a palm, a rock), metres; Infinity = none near. */
  propDist(x: number, z: number): number;
  /** Would a bolt here run into something that stands (world.breaks)? */
  stops?(x: number, y: number, z: number): boolean;
  /** Does anyone who is not of the party stand within `r` (townsfolk, animals)? Stone never comes up under them. */
  someoneAt(x: number, z: number, r: number): boolean;
}

/** What happened, for the drawing and the sound. */
export interface ChangeEvent { kind: 'land' | 'slam' | 'path' | 'raise' | 'melt' | 'refused'; src: Source; x: number; y: number; z: number; r: number; ops: readonly Op[]; stamp: Stamp | null }

/** `lookM`: how far ahead the water may start; `onIceM`: the same when you are already on ice (a runner casts before the edge). */
export const FREEZE = { lookM: 4, onIceM: 9.5, lenM: 11, halfW: 2.2, minLenM: 3, dryY: 0.12 } as const;
export const RAISE = {
  wall: { ahead: 3, half: 0.35, len: 5, h: 1.9 }, ramp: { ahead: 1.4, half: 1.6, len: 5, h: 1.7 }, pillar: { half: 1.3, h: 1.6 },
  /** Run at this (m/s) or more and it is a ramp. */
  runMps: 4,
  stepTopY: 0.45, footY: -1.05,
} as const;
/** A bolt with no target: it meets level ground this far ahead (standing), and comes down this steeply from the air. */
export const FALL = { groundM: 8, steepest: 1.1, airSlope: 1.1, boltForce: 0.5, airForce: 0.85 } as const;
export const CRATER = { bolt: { r: 1.9, h: 0.4 }, slamR: [2.2, 3.1] as const, slamH: [0.4, 0.66] as const, slamFallM: [1.5, 6] as const, minR: 1.2, propGap: 0.5 } as const;
export const SLAM = { downMps: 27, armVy: 3, keepRun: 0.15, minAirM: 0.5 } as const;
/** The mark each op leaves: its radius (m). */
const MARK_R: Partial<Record<StampKind, number>> = { scorch: 2.1, bare: 2.3, glaze: 2.1, puddle: 1.7, bloom: 2.6, sway: 2.4, charge: 2.4, dim: 2.6, chalk: 1.6 };

const lerp = (a: number, b: number, k: number): number => a + (b - a) * Math.min(1, Math.max(0, k));

/** The frozen path for a cast from (x, z) along `yaw`, or null when no water starts within reach. */
export function pathFor(p: ChangePlace, x: number, z: number, yaw: number): NewStamp | null {
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const open = (d: number): boolean => !p.deckAt(x + sx * d, z + sz * d) && p.terrainY(x + sx * d, z + sz * d) < FREEZE.dryY;
  let from = -1;
  const look = p.materialAt(x, z) === 'ice' ? FREEZE.onIceM : FREEZE.lookM;
  for (let d = 0; d <= look; d += 0.25) if (open(d) && p.materialAt(x + sx * d, z + sz * d) === 'water') { from = Math.max(0, d - 0.5); break; }
  if (from < 0) return null;
  let to = from + FREEZE.lenM;
  for (let d = from + FREEZE.minLenM; d < to; d += 0.5) if (!open(d)) { to = d; break; }   // up onto the next shore, and no further
  // the round ends reach half a width past the middle line: the line itself is that much shorter at the far end
  const len = Math.max(FREEZE.minLenM, to - from), mid = from + len / 2;
  return { k: 'floe', x: x + sx * mid, z: z + sz * mid, y: 0, r: FREEZE.halfW, len, yaw, h: 0, src: 'ice' };
}

/** The stone a cast raises: by how the caster moves. */
export function stoneFor(p: ChangePlace, a: Pick<AdventureActor, 'pos' | 'vel' | 'grounded'>, yaw: number): NewStamp {
  const sx = Math.sin(yaw), sz = Math.cos(yaw), run = Math.hypot(a.vel.x, a.vel.z);
  const at = (d: number): [number, number] => [a.pos.x + sx * d, a.pos.z + sz * d];
  if (!a.grounded) {
    // where the body will be in the time stone takes to come up
    const x = a.pos.x + a.vel.x * 0.4, z = a.pos.z + a.vel.z * 0.4;
    return base(p, 'pillar', x, z, yaw, RAISE.pillar.half, 0, RAISE.pillar.h);
  }
  if (run >= RAISE.runMps) { const [x, z] = at(RAISE.ramp.ahead + run * 0.35 + RAISE.ramp.len / 2); return base(p, 'ramp', x, z, yaw, RAISE.ramp.half, RAISE.ramp.len, RAISE.ramp.h); }
  const [x, z] = at(RAISE.wall.ahead);
  return base(p, 'wall', x, z, yaw, RAISE.wall.half, RAISE.wall.len, RAISE.wall.h);
}
function base(p: ChangePlace, k: 'wall' | 'ramp' | 'pillar', x: number, z: number, yaw: number, r: number, len: number, h: number): NewStamp {
  const y = p.terrainY(x, z);
  if (y < RAISE.footY + 0.2) return { k: 'pillar', x, z, y: RAISE.footY, r: RAISE.pillar.half, len: 0, yaw, h: RAISE.stepTopY - RAISE.footY, src: 'earth' };
  // a ramp or wall on a slope stands on the lowest ground under it, so no end hangs in the air
  const s = Math.sin(yaw), c = Math.cos(yaw), hl = len / 2;
  const foot = k === 'ramp' ? p.terrainY(x - s * hl, z - c * hl) : k === 'wall' ? Math.min(y, p.terrainY(x + c * hl, z - s * hl), p.terrainY(x - c * hl, z + s * hl)) : y;
  return { k, x, z, y: foot, r, len, yaw, h: h + (k === 'wall' ? Math.min(0.6, y - foot) : 0), src: 'earth' };
}

export interface CasterOptions {
  field: ChangeField;
  place: ChangePlace;
  /** Your own party's bodies (you and your partner). */
  mine: (id: ActorId) => boolean;
  actorOf: (id: ActorId) => AdventureActor | undefined;
  bolts: ProjectilePool;
  bus: AdventureBus;
  /** What shape a spell id has (magic.spells). */
  shapeOf: (spellId: string) => string | undefined;
  onEvent?: (e: ChangeEvent) => void;
  /** Is this cast an attack although nothing is locked (a foe stands ahead)? Then its bolt flies level, and ice makes no path. Stone still rises: it is cover. */
  atFoe?: (a: AdventureActor) => boolean;
  /** What the blow does to the marks lying there, before its own is laid (react.ts, world.changeReact). Absent = nothing. */
  react?: (src: Source, x: number, z: number, ops: readonly Op[]) => Reaction;
  /** A blow lands here, before the ground answers: what stands there may break (breaks.ts). True = something did. */
  strike?: (src: Source, x: number, z: number, force: number) => boolean;
}

interface Seen { live: boolean; life: number; x: number; y: number; z: number; el: Source; force: number; mine: boolean }

export class ChangeCaster {
  private readonly seen: Seen[];
  private readonly offs: (() => void)[] = [];
  private slam: { armed: boolean; down: boolean; topY: number } = { armed: false, down: false, topY: 0 };
  /** Casts that shaped the world at the hand: their bolt is stopped as it leaves. */
  private readonly spent = new Set<ActorId>();

  constructor(private readonly o: CasterOptions) {
    this.seen = o.bolts.shots.map(() => ({ live: false, life: 0, x: 0, y: 0, z: 0, el: 'light' as Source, force: 0, mine: false }));
    this.offs.push(o.bus.on('spell:cast', (e) => this.cast(e.actorId, e.spellId, e.element)));
  }

  dispose(): void { for (const f of this.offs) f(); this.offs.length = 0; }

  private cast(id: ActorId, spellId: string, el: Element | null): void {
    if (!el || !this.o.mine(id) || this.o.place.cls === 'still') return;
    const a = this.o.actorOf(id);
    if (!a) return;
    const shape = this.o.shapeOf(spellId);
    if (shape === 'cone' || shape === 'nova') {
      const d = shape === 'cone' ? 3 : 0;
      this.touch(el, a.pos.x + Math.sin(a.facingYaw) * d, a.pos.z + Math.cos(a.facingYaw) * d, shape === 'nova' ? 1 : 0.7);
      return;
    }
    if (shape !== 'bolt' || a.lock) return;   // at a foe a spell is an attack
    if (el === 'ice') {
      if (this.o.atFoe?.(a)) return;
      const s = pathFor(this.o.place, a.pos.x, a.pos.z, a.facingYaw);
      if (s && this.put(s, 'path', ['floe'])) this.spent.add(id);
    } else if (el === 'earth') {
      if (this.o.place.cls !== 'wild') return;
      const s = stoneFor(this.o.place, a, a.facingYaw);
      if (this.o.place.deckAt(s.x, s.z) || this.o.place.someoneAt(s.x, s.z, Math.max(s.r, s.len / 2) + 0.8)) this.emit({ kind: 'refused', src: 'earth', x: s.x, y: s.y, z: s.z, r: s.r, ops: [], stamp: null });
      else if (this.put(s, 'raise', [s.k])) this.spent.add(id);
    }
  }

  private put(s: NewStamp, kind: ChangeEvent['kind'], ops: readonly Op[]): boolean {
    const r = this.o.field.add(s, this.o.place.cls === 'soft');
    this.emit({ kind: r.ok ? kind : 'refused', src: s.src, x: s.x, y: this.o.place.surfaceY(s.x, s.z), z: s.z, r: s.r, ops, stamp: r.ok ? r.stamp : null });
    return r.ok;
  }
  private emit(e: ChangeEvent): void { this.o.onEvent?.(e); }

  /** `src` meets the ground at (x, z). */
  touch(src: Source, x: number, z: number, force: number, crater: { r: number; h: number } = CRATER.bolt): void {
    const { place, field } = this.o, soft = place.cls === 'soft';
    if (place.cls === 'still') return;
    const broke = !!this.o.strike?.(src, x, z, force);
    const y = this.topAt(x, z), deck = place.deckAt(x, z);
    const ops = deck ? [] : resultOf(src, place.materialAt(x, z), place.cls, force);
    if (broke && src === 'earth') ops.length = 0;
    let last: Stamp | null = null;
    const done: Op[] = [];
    for (const q of this.o.react?.(src, x, z, ops).reached ?? []) field.add({ k: 'charge', x: q.x, z: q.z, y, r: q.r, len: 0, yaw: 0, h: 0, src }, soft);
    for (const op of ops) {
      if (op === 'melt') { if (field.melt(x, z, 0.4)) done.push(op); continue; }
      if (op === 'crater') {
        // a hole keeps clear of what stands on the land, or a palm would hang in the air over it
        const r = Math.min(crater.r, (place.propDist(x, z) - CRATER.propGap) / RIM_OUT);
        if (r < CRATER.minR) continue;
        const a = field.add({ k: 'crater', x, z, y: place.terrainY(x, z), r, len: 0, yaw: 0, h: crater.h * Math.min(1, r / crater.r + 0.15), src }, soft);
        if (a.ok) { last = a.stamp; done.push(op); }
        continue;
      }
      if (op === 'floe') {   // an ice bolt come down on open water: a round of ice to land on
        const a = field.add({ k: 'floe', x, z, y: 0, r: FREEZE.halfW, len: 0, yaw: 0, h: 0, src }, soft);
        if (a.ok) { last ??= a.stamp; done.push(op); }
        continue;
      }
      if (op in MARK_R) {
        const a = field.add({ k: op as StampKind, x, z, y, r: MARK_R[op as StampKind]!, len: 0, yaw: 0, h: 0, src }, soft);
        if (a.ok) { last ??= a.stamp; done.push(op); }
      } else done.push(op);
    }
    this.emit({ kind: src === 'slam' ? 'slam' : 'land', src, x, y, z, r: last?.r ?? 1, ops: done, stamp: last });
  }

  /** HEAVY, before the step reads the input: a hop and a slam. Writes only the player's own input and `impulse`. */
  press(inp: MoveInput, a: AdventureActor): void {
    const s = this.slam;
    if (inp.attackHeavy && !s.armed && !s.down && !a.ridingId && a.stunSec <= 0 && (a.state === 'ground' || a.state === 'air')) {
      s.armed = true; s.topY = a.pos.y;
      if (a.state === 'ground') inp.jump = true;
    }
    if (s.armed) inp.jumpHeld = true;   // the whole hop
    if (s.armed || s.down) { inp.attackHeavy = false; inp.move.x *= SLAM.keepRun; inp.move.y *= SLAM.keepRun; }
  }

  /** After each step of the host, for the player `me`. */
  step(me: AdventureActor): void {
    this.stepSlam(me);
    this.stepBolts();
    this.spent.clear();
  }

  get slamming(): boolean { return this.slam.armed || this.slam.down; }

  private stepSlam(a: AdventureActor): void {
    const s = this.slam;
    if (!s.armed && !s.down) return;
    if (a.ridingId || a.stunSec > 0 || (a.state !== 'air' && a.state !== 'ground')) { s.armed = s.down = false; return; }
    s.topY = Math.max(s.topY, a.pos.y);
    if (s.down) {
      if (a.state !== 'ground') return;
      s.down = false;
      const fall = (s.topY - a.pos.y - CRATER.slamFallM[0]) / (CRATER.slamFallM[1] - CRATER.slamFallM[0]);
      this.touch('slam', a.pos.x, a.pos.z, 1, { r: lerp(CRATER.slamR[0], CRATER.slamR[1], fall), h: lerp(CRATER.slamH[0], CRATER.slamH[1], fall) });
      return;
    }
    if (a.state === 'air' && a.vel.y <= SLAM.armVy) {
      a.impulse ??= { x: 0, y: 0, z: 0 };
      a.impulse.x -= a.vel.x * (1 - SLAM.keepRun); a.impulse.z -= a.vel.z * (1 - SLAM.keepRun); a.impulse.y -= SLAM.downMps + a.vel.y;
      s.armed = false; s.down = true;
    }
  }

  private stepBolts(): void {
    const { bolts, place, field } = this.o;
    for (let k = 0; k < bolts.shots.length; k++) {
      const b = bolts.shots[k], w = this.seen[k];
      const fresh = b.active && (!w.live || b.lifeSec > w.life);
      if (w.live && (!b.active || fresh) && w.mine) this.landed(w);   // it hit a body or ran out
      if (!b.active) { w.live = false; continue; }
      if (fresh) {
        w.mine = this.o.mine(b.ownerId); w.el = b.spec.element ?? 'light'; w.force = FALL.boltForce;
        const a = this.o.actorOf(b.ownerId);
        if (w.mine && this.spent.has(b.ownerId)) { b.active = false; w.live = false; continue; }   // it went into the ground at the hand
        if (w.mine && a && !a.lock && !this.o.atFoe?.(a) && place.cls !== 'still' && b.spec.element) {
          const flat = Math.hypot(b.vx, b.vz) || 1;
          // at the ground that really lies there, up or down a hill (level aim sailed off Reef Rock's top and faded in the air)
          if (a.grounded) { const n = FALL.groundM / flat, y = this.topAt(b.x + b.vx * n, b.z + b.vz * n); b.vy = -flat * Math.max(-FALL.steepest, Math.min(FALL.steepest, (b.y - y) / FALL.groundM)); }
          else { b.vy = -flat * FALL.airSlope; w.force = FALL.airForce; }
        }
      }
      const g = this.topAt(b.x, b.z);
      w.live = true; w.life = b.lifeSec; w.x = b.x; w.y = b.y; w.z = b.z;
      if (b.y <= g + 0.05 || field.stoneOver(b.x, b.y, b.z) || (w.mine && place.stops?.(b.x, b.y, b.z))) {
        b.active = false; w.live = false;
        if (w.mine) this.landed(w);
      }
    }
  }

  /** What a bolt meets: the ground, or the face of the water over it. */
  private topAt(x: number, z: number): number { return Math.max(this.o.place.seaY, this.o.place.surfaceY(x, z)); }

  private landed(w: Seen): void {
    if (w.y - this.topAt(w.x, w.z) > 3) return;   // spent high in the air
    this.touch(w.el, w.x, w.z, w.force);
  }
}
