/**
 * lane/br-online (ADVENTURE PLAN phase D): one BRMatch written onto another. The page that runs the match sends two things:
 *
 *   the FRAME, 30 a second, packed: the zone's clock, every body, the shots in the air, and per person the last input used and their
 *   exact velocity (what a page needs to check its own prediction). Positions are whole centimetres. A body's health and meters
 *   ride only when they changed, and every body's whole record goes about twice a second, so a lost frame heals itself.
 *   the SLOW state, in patches, as it changes: each fighter's status, kit, place, knockouts, summon and downed clocks; the items on
 *   the ground; the opened chests; the end. Each patch is numbered; a page that misses one asks for the whole (slowOf).
 *
 * Bodies are named by number: a fighter by their seat, their summoned partner by 16 + seat.
 * Pure: no Babylon, no sockets, no clock.
 */

import { ELEMENTS, MOVEMENT_STATES, type ActorId, type AdventureActor, type Element, type MovementState, type Vec3 } from '../contracts';
import type { StyleBlend } from '@/lib/babylon/combat/schools';
import type { BRFighter, BRMatch, BRPhase, FighterStatus } from './match';
import { spendShard } from './bond';
import { kitAttrs, kitGear, type Kit } from './kit';
import { BASE_ATTRS } from './match';
import { setZone, type ZoneStage } from './zone';

const SUMMON_AT = 16;
const STAGES: readonly ZoneStage[] = ['wait', 'shrink', 'closed'];
const PHASES: readonly BRPhase[] = ['drop', 'play', 'over'];
const STATUSES: readonly FighterStatus[] = ['dropping', 'alive', 'downed', 'out'];

// ── bodies by number ──────────────────────────────────────────────────────────────────────────────────────────────

export function bodyIndex(m: BRMatch, id: ActorId | null | undefined): number {
  if (!id) return -1;
  const f = m.fighter(id);
  if (f) return f.seat;
  if (!id.endsWith(':summon')) return -1;
  const o = m.fighter(id.slice(0, -7));
  return o ? SUMMON_AT + o.seat : -1;
}
export function bodyId(m: BRMatch, ix: number): ActorId | null {
  const f = m.fighters[ix >= SUMMON_AT ? ix - SUMMON_AT : ix];
  return !f ? null : ix >= SUMMON_AT ? `${f.id}:summon` : f.id;
}

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface FrameBody {
  ix: number;
  x: number; y: number; z: number; yaw: number;
  state: MovementState;
  grounded: boolean; wantsFlight: boolean; skidding: boolean; spinning: boolean; airDashing: boolean;
  tricking: boolean; switching: boolean; cruise: boolean; glide: boolean; homing: boolean;
  bank: number; pitch: number;
  rail: { seg: number; sM: number; dir: 1 | -1; speed: number; lean: number } | null;
  ridingIx: number;
  stunSec: number;
  fused: boolean; fusedSec: number;
  /** Absent: not in this frame (it has not changed since the last whole record). */
  hp?: number;
  stamina01?: number; energy01?: number; special?: number; meter?: number; tier?: number;
}
export interface FramePerson {
  seat: number;
  /** The last input the running page used from this person (0: none yet). */
  ack: number;
  scale: number;
  vx: number; vy: number; vz: number;
  moveLockSec: number;
  slow: boolean;
  holdIx: number;
  lockIx: number; lockHard: boolean;
}
export interface FrameBolt { slot: number; element: Element | null; x: number; y: number; z: number }
export interface BRFrame {
  step: number;
  zoneIndex: number; stage: ZoneStage; stageSec: number;
  people: FramePerson[];
  bodies: FrameBody[];
  bolts: FrameBolt[];
}

/** What the writer remembers of what it last sent (health and meters go on change). */
export interface FrameWriterMemory { sent: Map<number, { hp: number; pools: string }>; n: number }
export const frameMemory = (): FrameWriterMemory => ({ sent: new Map(), n: 0 });
/** A whole record of each body goes every this many frames (about twice a second). [new number] */
export const WHOLE_EVERY = 15;
/** Meters (stamina, energy, special, fusion) go at most every this many frames (10 a second). [new number] */
export const POOLS_EVERY = 3;

const HAS_HP = 1, HAS_POOLS = 2, HAS_FLIGHT = 4, HAS_RAIL = 8, HAS_RIDE = 16, HAS_STUN = 32, HAS_FUSED = 64;
const u8 = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
const frac = (p: { cur: number; max: number }): number => (p.max > 0 ? u8((p.cur / p.max) * 255) : 0);
const TAU = Math.PI * 2;

class W {
  private readonly buf = new Uint8Array(2048);
  private readonly dv = new DataView(this.buf.buffer);
  private at = 0;
  reset(): void { this.at = 0; }
  u8(v: number): void { this.buf[this.at++] = u8(v); }
  i8(v: number): void { this.dv.setInt8(this.at, Math.max(-127, Math.min(127, Math.round(v)))); this.at += 1; }
  u16(v: number): void { this.dv.setUint16(this.at, Math.max(0, Math.min(65535, Math.round(v))), true); this.at += 2; }
  i16(v: number): void { this.dv.setInt16(this.at, Math.max(-32767, Math.min(32767, Math.round(v))), true); this.at += 2; }
  u32(v: number): void { this.dv.setUint32(this.at, v >>> 0, true); this.at += 4; }
  f32(v: number): void { this.dv.setFloat32(this.at, v, true); this.at += 4; }
  mark(): number { return this.at++; }
  put(at: number, v: number): void { this.buf[at] = u8(v); }
  done(): Uint8Array { return this.buf.slice(0, this.at); }
}
class R {
  private at = 0;
  private readonly dv: DataView;
  constructor(private readonly b: Uint8Array) { this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  u8(): number { const v = this.dv.getUint8(this.at); this.at += 1; return v; }
  i8(): number { const v = this.dv.getInt8(this.at); this.at += 1; return v; }
  u16(): number { const v = this.dv.getUint16(this.at, true); this.at += 2; return v; }
  i16(): number { const v = this.dv.getInt16(this.at, true); this.at += 2; return v; }
  u32(): number { const v = this.dv.getUint32(this.at, true); this.at += 4; return v; }
  f32(): number { const v = this.dv.getFloat32(this.at, true); this.at += 4; return v; }
}
const w = new W();

/** The world this moment, packed. `acks`: the last input used, per person. */
export function writeFrame(m: BRMatch, mem: FrameWriterMemory, acks: ReadonlyMap<ActorId, number>): Uint8Array {
  const n = mem.n++;
  w.reset();
  w.u32(m.tick);
  const z = m.zone;
  w.u8(z.index | (STAGES.indexOf(z.stage) << 4));
  w.f32(z.stageSec);
  const atPeople = w.mark();
  let people = 0;
  for (const f of m.fighters) {
    if (!f.human) break;   // people hold the first seats
    const a = m.world.actors.get(f.id);
    if (!a) continue;
    people++;
    w.u8(f.seat); w.u32(acks.get(f.id) ?? 0); w.u8(m.clock.scaleOf(f.id) * 200);
    w.i16(a.vel.x * 100); w.i16(a.vel.y * 100); w.i16(a.vel.z * 100);
    w.u8((a.moveLockSec ?? 0) * 100);
    const hold = bodyIndex(m, m.magic.holdingOf(f.id)), lock = bodyIndex(m, a.lock?.actorId);
    w.u8((m.magic.slowTimeActive(f.id) ? 1 : 0) | (hold >= 0 ? 2 : 0) | (lock >= 0 ? 4 : 0) | (a.lock?.hard ? 8 : 0));
    if (hold >= 0) w.u8(hold);
    if (lock >= 0) w.u8(lock);
  }
  w.put(atPeople, people);
  const atBodies = w.mark();
  let bodies = 0;
  for (const a of m.world.actors.values()) {
    const ix = bodyIndex(m, a.id);
    if (ix < 0) continue;
    bodies++;
    const t = m.movement.inspect(a.id);
    const hp = Math.max(0, Math.ceil(a.stats.hp.cur * 10));   // (up: a body with a sliver of health is not down)
    const whole = (n + ix) % WHOLE_EVERY === 0;
    let was = mem.sent.get(ix);
    if (!was) { was = { hp: -1, pools: '' }; mem.sent.set(ix, was); }
    const st = a.stats;
    const pools = [frac(st.stamina), frac(st.energy), u8(st.special * 255), u8(a.fusion.meter * 255), a.fusion.tier];
    const poolsKey = pools.join();
    const sendPools = whole || was.pools === '' || ((n + ix) % POOLS_EVERY === 0 && poolsKey !== was.pools);
    const seg = a.state === 'grind' && a.rail ? m.rails.net.segments.findIndex((s) => s.id === a.rail!.segmentId) : -1;
    const ride = bodyIndex(m, a.ridingId);
    let mask = 0;
    if (whole || hp !== was.hp) { mask |= HAS_HP; was.hp = hp; }
    if (sendPools) { mask |= HAS_POOLS; was.pools = poolsKey; }
    if (a.state === 'flight') mask |= HAS_FLIGHT;
    if (seg >= 0) mask |= HAS_RAIL;
    if (ride >= 0) mask |= HAS_RIDE;
    if (a.stunSec > 0) mask |= HAS_STUN;
    if (a.fusion.active) mask |= HAS_FUSED;
    w.u8(ix); w.u8(mask);
    w.i16(a.pos.x * 100); w.i16(a.pos.y * 100); w.i16(a.pos.z * 100);
    w.u8((((a.facingYaw % TAU) + TAU) % TAU) / TAU * 256 % 256);
    w.u8(MOVEMENT_STATES.indexOf(a.state) | (a.grounded ? 16 : 0) | (a.wantsFlight ? 32 : 0) | (t?.skidding ? 64 : 0) | (a.spinning ? 128 : 0));
    w.u8((t?.airDashing ? 1 : 0) | (t?.rail.tricking ? 2 : 0) | (t?.rail.switching ? 4 : 0) | (t?.flight.mode === 'cruise' ? 8 : 0)
      | (t?.flight.glide ? 16 : 0) | (t?.homingTargetId ? 32 : 0));
    if (mask & HAS_HP) w.u16(hp);
    if (mask & HAS_POOLS) for (const v of pools) w.u8(v);
    if (mask & HAS_FLIGHT) { w.i8((t?.flight.bank ?? 0) * 40); w.i8((t?.flight.pitch ?? 0) * 40); }
    if (seg >= 0) { w.u8(seg); w.u16(a.rail!.sM * 50); w.i8(a.rail!.dir * Math.min(126, a.rail!.speed * 2 + 1)); w.i8((t?.rail.lean ?? 0) * 100); }
    if (ride >= 0) w.u8(ride);
    if (mask & HAS_STUN) w.u8(a.stunSec * 50);
    if (mask & HAS_FUSED) w.u8(a.fusion.remainingSec * 2);
  }
  w.put(atBodies, bodies);
  const atBolts = w.mark();
  let bolts = 0;
  m.magic.bolts.shots.forEach((s, i) => {
    if (!s.active) return;
    bolts++;
    w.u8(i); w.u8(s.spec.element ? ELEMENTS.indexOf(s.spec.element) + 1 : 0);
    w.i16(s.x * 100); w.i16(s.y * 100); w.i16(s.z * 100);
  });
  w.put(atBolts, bolts);
  return w.done();
}

/** A packed frame read back. Null for anything that does not read as one. */
export function readFrame(b: Uint8Array): BRFrame | null {
  try {
    const r = new R(b);
    const step = r.u32(), zs = r.u8(), stageSec = r.f32();
    const stage = STAGES[zs >> 4];
    if (!stage || !Number.isFinite(stageSec)) return null;
    const people: FramePerson[] = [];
    for (let i = r.u8(); i > 0; i--) {
      const p: FramePerson = {
        seat: r.u8(), ack: r.u32(), scale: r.u8() / 200, vx: r.i16() / 100, vy: r.i16() / 100, vz: r.i16() / 100,
        moveLockSec: r.u8() / 100, slow: false, holdIx: -1, lockIx: -1, lockHard: false,
      };
      const fl = r.u8();
      p.slow = !!(fl & 1); p.lockHard = !!(fl & 8);
      if (fl & 2) p.holdIx = r.u8();
      if (fl & 4) p.lockIx = r.u8();
      people.push(p);
    }
    const bodies: FrameBody[] = [];
    for (let i = r.u8(); i > 0; i--) {
      const ix = r.u8(), mask = r.u8();
      const x = r.i16() / 100, y = r.i16() / 100, z = r.i16() / 100, yaw = (r.u8() / 256) * TAU, a = r.u8(), c = r.u8();
      const o: FrameBody = {
        ix, x, y, z, yaw, state: MOVEMENT_STATES[a & 15] ?? 'air', grounded: !!(a & 16), wantsFlight: !!(a & 32), skidding: !!(a & 64), spinning: !!(a & 128),
        airDashing: !!(c & 1), tricking: !!(c & 2), switching: !!(c & 4), cruise: !!(c & 8), glide: !!(c & 16), homing: !!(c & 32),
        bank: 0, pitch: 0, rail: null, ridingIx: -1, stunSec: 0, fused: false, fusedSec: 0,
      };
      if (mask & HAS_HP) o.hp = r.u16() / 10;
      if (mask & HAS_POOLS) { o.stamina01 = r.u8() / 255; o.energy01 = r.u8() / 255; o.special = r.u8() / 255; o.meter = r.u8() / 255; o.tier = r.u8(); }
      if (mask & HAS_FLIGHT) { o.bank = r.i8() / 40; o.pitch = r.i8() / 40; }
      if (mask & HAS_RAIL) { const seg = r.u8(), sM = r.u16() / 50, v = r.i8(); o.rail = { seg, sM, dir: v < 0 ? -1 : 1, speed: (Math.abs(v) - 1) / 2, lean: r.i8() / 100 }; }
      if (mask & HAS_RIDE) o.ridingIx = r.u8();
      if (mask & HAS_STUN) o.stunSec = r.u8() / 50;
      if (mask & HAS_FUSED) { o.fused = true; o.fusedSec = r.u8() / 2; }
      bodies.push(o);
    }
    const bolts: FrameBolt[] = [];
    for (let i = r.u8(); i > 0; i--) { const slot = r.u8(), e = r.u8(); bolts.push({ slot, element: e ? ELEMENTS[e - 1] ?? null : null, x: r.i16() / 100, y: r.i16() / 100, z: r.i16() / 100 }); }
    return { step, zoneIndex: zs & 15, stage, stageSec, people, bodies, bolts };
  } catch { return null; }   // cut short, or not ours
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const turn = (a: number, b: number, k: number): number => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * k; };

/** Bodies that moved further than this between two frames did not walk there (a substitution): no draw in between. [new number] */
const JUMP_M = 6;

/**
 * Draw the world between two frames (`k` 0..1) onto the match: everyone but `mine` (the bodies this page steps itself). `gapSec` is the
 * time between the two. Positions, stances and shots only: health and status come from the newest frame (applyNow).
 */
export function drawBetween(m: BRMatch, a: BRFrame, b: BRFrame, k: number, gapSec: number, mine: ReadonlySet<ActorId>, tSec: number): void {
  for (const to of b.bodies) {
    const id = bodyId(m, to.ix), act = id ? m.world.actors.get(id) : undefined;
    if (!act || mine.has(act.id)) continue;
    const from = a === b ? to : a.bodies.find((q) => q.ix === to.ix) ?? to;
    const far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) > Math.max(JUMP_M, 60 * gapSec);
    const at = far ? (k < 0.5 ? 0 : 1) : k;
    if (gapSec > 0 && !far && from !== to) {
      act.vel.x = (to.x - from.x) / gapSec; act.vel.y = (to.y - from.y) / gapSec; act.vel.z = (to.z - from.z) / gapSec;
    }
    act.pos.x = lerp(from.x, to.x, at); act.pos.y = lerp(from.y, to.y, at); act.pos.z = lerp(from.z, to.z, at);
    act.facingYaw = turn(from.yaw, to.yaw, at);
    stance(m, act, k < 0.5 ? from : to, tSec);
  }
  const shots = m.magic.bolts.shots;
  for (const s of shots) s.active = false;
  for (const to of b.bolts) {
    const s = shots[to.slot];
    if (!s) continue;
    const from = a.bolts.find((q) => q.slot === to.slot) ?? to;
    s.active = true; s.spec.element = to.element;
    s.x = lerp(from.x, to.x, k); s.y = lerp(from.y, to.y, k); s.z = lerp(from.z, to.z, k);
  }
}

/** A body's stance from a frame: its state, its rail, its mount, and the movement record its clip is read from. */
export function stance(m: BRMatch, act: AdventureActor, b: FrameBody, tSec: number): void {
  if (act.state !== b.state) { act.state = b.state; act.stateSec = 0; } else act.stateSec += 1 / 60;
  act.grounded = b.grounded; act.wantsFlight = b.wantsFlight; act.spinning = b.spinning; act.stunSec = b.stunSec;
  act.ridingId = b.ridingIx >= 0 ? bodyId(m, b.ridingIx) : null;
  const seg = b.rail ? m.rails.net.segments[b.rail.seg] : undefined;
  act.rail = b.rail && seg ? { segmentId: seg.id, sM: b.rail.sM, dir: b.rail.dir, speed: b.rail.speed } : null;
  m.movement.puppet(act, m.world, {
    tSec, cruise: b.cruise, glide: b.glide, bank: b.bank, pitch: b.pitch, lean: b.rail?.lean ?? 0, tricking: b.tricking, switching: b.switching,
    skidding: b.skidding, airDashing: b.airDashing, homing: b.homing,
  });
}

/**
 * What the newest frame says that is not drawn between two: the zone, health, meters, fusion, locks, slow-time, and the summoned
 * partners who have left. `me`: this page's own fighter.
 */
export function applyNow(m: BRMatch, fr: BRFrame): void {
  setZone(m.zone, fr.zoneIndex, fr.stage, fr.stageSec);
  m.movement.flight.ceilingY = m.zone.cur.ceilingY;
  const here = new Set<ActorId>();
  for (const b of fr.bodies) {
    const id = bodyId(m, b.ix), f = m.fighters[b.ix >= SUMMON_AT ? b.ix - SUMMON_AT : b.ix];
    if (!id || !f) continue;
    here.add(id);
    if (b.ix >= SUMMON_AT && !m.world.actors.has(id)) { m.mirrorSummon(f, true); const s = m.world.actors.get(id); if (s) { s.pos.x = b.x; s.pos.y = b.y; s.pos.z = b.z; } }
    const a = m.world.actors.get(id) ?? (b.ix < SUMMON_AT ? m.mirrorReturn(id) : null);
    if (!a) continue;
    const st = a.stats;
    if (b.hp !== undefined) st.hp.cur = Math.min(b.hp, st.hp.max > 0 ? st.hp.max : b.hp);
    if (b.stamina01 !== undefined) {
      st.stamina.cur = st.stamina.max * b.stamina01; st.energy.cur = st.energy.max * b.energy01!; st.special = b.special!;
      a.fusion.meter = b.meter!; a.fusion.tier = Math.min(3, b.tier!) as 0 | 1 | 2 | 3;
    }
    if (b.ix < SUMMON_AT) {
      if (a.fusion.active !== b.fused) { a.fusion.active = b.fused; a.fusion.remainingSec = b.fusedSec; m.bond.adopt(f, a); if (!b.fused) f.dropFused = false; m.settleStats(); }
      a.fusion.remainingSec = b.fusedSec;
    }
  }
  for (const a of [...m.world.actors.values()]) {
    if (here.has(a.id)) continue;
    if (a.kind === 'partner') { const f = m.fighterOf(a.id); if (f) m.mirrorSummon(f, false); } else m.mirrorRemove(a.id);
  }
  for (const p of fr.people) {
    const id = bodyId(m, p.seat), a = id ? m.world.actors.get(id) : undefined;
    if (!a) continue;
    const lockId = p.lockIx >= 0 ? bodyId(m, p.lockIx) : null;
    if (!lockId) a.lock = null;
    else if (a.lock?.actorId !== lockId || a.lock.hard !== p.lockHard) a.lock = { actorId: lockId, hard: p.lockHard, sinceSec: m.tSec };
    m.magic.adopt(a.id, { holding: p.holdIx >= 0 ? bodyId(m, p.holdIx) : null, slow: p.slow });
  }
}

// ── the slow state ────────────────────────────────────────────────────────────────────────────────────────────────

/** One fighter's slow state; times are the match's own seconds. */
export interface SlowFighter {
  s: number; k: Kit; u: number;
  /** When the summon leaves / can be called again. */
  ml: number; mc: number;
  df: 0 | 1; za: number | null; la: number | null; oa: number | null; pl: number | null; ko: number; dm: number;
  /** Downed: since when, and how far a revive has come. */
  dn: [number, number] | null;
  /** A person's style and partner species (null for a bot: theirs come from the seed). */
  sc: StyleBlend | null; sp: string | null;
}
export type SlowItem = [uid: number, lootId: string, x: number, y: number, z: number];
export interface SlowMeta { ph: number; oa: number | null; wt: number | null }
export interface SlowState { f: SlowFighter[]; i: SlowItem[]; c: number[]; u: number; m: SlowMeta }
/** A numbered change. */
export interface SlowPatch { r: number; f?: Record<string, Partial<SlowFighter>>; i?: SlowItem[]; x?: number[]; c?: number[]; u?: number; m?: SlowMeta }

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

function slowFighter(m: BRMatch, f: BRFighter): SlowFighter {
  const c = m.downs.clockOf(f.id);
  return {
    s: STATUSES.indexOf(f.status), k: f.kit, u: f.shardsUsed, ml: f.summonId ? r1(m.tSec + f.summonLeftSec) : 0, mc: f.summonCooldownSec > 0 ? r1(m.tSec + f.summonCooldownSec) : 0,
    df: f.dropFused ? 1 : 0, za: f.zeroAt === null ? null : r2(f.zeroAt), la: f.landedAtSec === null ? null : r2(f.landedAtSec), oa: f.outAtSec === null ? null : r2(f.outAtSec),
    sc: f.human ? f.school : null, sp: f.human ? f.partner.creature?.speciesId ?? null : null,
    pl: f.place, ko: f.kos, dm: r1(f.damageDealt), dn: c ? [r1(c.downedAt), Math.floor(c.channelSec * 4) / 4] : null,
  };
}
const slowMeta = (m: BRMatch): SlowMeta => ({ ph: PHASES.indexOf(m.phase), oa: m.overAtSec === null ? null : r2(m.overAtSec), wt: m.winnerTeam });
const slowItem = (it: { uid: number; lootId: string; pos: Vec3 }): SlowItem => [it.uid, it.lootId, r2(it.pos.x), r2(it.pos.y), r2(it.pos.z)];

/** The whole slow state (a page that has just come, or missed a patch). */
export function slowOf(m: BRMatch): SlowState {
  return JSON.parse(JSON.stringify({
    f: m.fighters.map((f) => slowFighter(m, f)), i: m.loot.items.map(slowItem),
    c: m.loot.chests.flatMap((c, i) => (c.open ? [i] : [])), u: m.loot.state.nextUid, m: slowMeta(m),
  })) as SlowState;
}

/** Finds what changed since the last patch. One per running page; `rev` numbers the patches. */
export class SlowDiffer {
  private f: Record<string, string>[] = [];
  private items = new Map<number, true>();
  private chests = 0;
  private uid = -1;
  private meta = '';
  constructor(m: BRMatch, public rev = 0) { this.prime(m); }

  private prime(m: BRMatch): void {
    this.f = m.fighters.map((f) => fields(slowFighter(m, f)));
    this.items = new Map(m.loot.items.map((i) => [i.uid, true]));
    this.chests = m.loot.chests.filter((c) => c.open).length;
    this.uid = m.loot.state.nextUid;
    this.meta = JSON.stringify(slowMeta(m));
  }

  /** The next patch, or null when nothing changed. */
  next(m: BRMatch): SlowPatch | null {
    const p: SlowPatch = { r: 0 };
    m.fighters.forEach((f, i) => {
      const now = slowFighter(m, f), key = fields(now), was = this.f[i];
      let d: Partial<SlowFighter> | null = null;
      for (const k of Object.keys(key) as (keyof SlowFighter)[]) {
        if (key[k] === was[k]) continue;
        // a clock that only wobbles by a rounding is the same clock
        if ((k === 'ml' || k === 'mc') && now[k] !== 0 && was[k] !== '0' && Math.abs(now[k] - Number(was[k])) < 0.25) continue;
        (d ??= {})[k] = now[k] as never;
        was[k] = key[k];
      }
      if (d) (p.f ??= {})[i] = d;
    });
    const st = m.loot.state;
    if (st.nextUid !== this.uid || st.items.length !== this.items.size) {
      const live = new Set<number>();
      for (const it of st.items) { live.add(it.uid); if (!this.items.has(it.uid)) { this.items.set(it.uid, true); (p.i ??= []).push(slowItem(it)); } }
      for (const uid of [...this.items.keys()]) if (!live.has(uid)) { this.items.delete(uid); (p.x ??= []).push(uid); }
      this.uid = p.u = st.nextUid;
    }
    const open = st.chests.reduce((k, c) => k + (c.open ? 1 : 0), 0);
    if (open !== this.chests) { this.chests = open; p.c = st.chests.flatMap((c, i) => (c.open ? [i] : [])); }
    const meta = JSON.stringify(slowMeta(m));
    if (meta !== this.meta) { this.meta = meta; p.m = slowMeta(m); }
    if (!p.f && !p.i && !p.x && !p.c && !p.m) return null;
    p.r = ++this.rev;
    return JSON.parse(JSON.stringify(p)) as SlowPatch;
  }
}
const fields = (f: SlowFighter): Record<string, string> => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, JSON.stringify(v)]));

/** Fighters' clocks that run down between patches (the HUD reads them, and a page that takes over starts from them). */
export class SlowClocks {
  private readonly at = new Map<number, { ml: number; mc: number }>();
  set(seat: number, ml: number | undefined, mc: number | undefined): void {
    const c = this.at.get(seat) ?? { ml: 0, mc: 0 };
    if (ml !== undefined) c.ml = ml;
    if (mc !== undefined) c.mc = mc;
    this.at.set(seat, c);
  }
  tick(m: BRMatch, tSec: number): void {
    for (const f of m.fighters) {
      const c = this.at.get(f.seat);
      if (!c) continue;
      f.summonLeftSec = f.summonId ? Math.max(0, c.ml - tSec) : 0;
      f.summonCooldownSec = Math.max(0, c.mc - tSec);
    }
  }
}

function applyFighter(m: BRMatch, f: BRFighter, d: Partial<SlowFighter>, clocks: SlowClocks): boolean {
  if (d.s !== undefined) f.status = STATUSES[d.s] ?? f.status;
  let restat = false;
  if (d.k) {
    // in place: the magic system and the bots hold the kit's own spell record
    const k = d.k;
    f.kit.weapon = k.weapon; f.kit.armour = k.armour; f.kit.charm = k.charm; f.kit.boots = k.boots; f.kit.shards = k.shards;
    f.kit.spells.known = [...k.spells.known]; f.kit.spells.equipped = [...k.spells.equipped]; f.kit.abilities = [...k.abilities];
    m.stats.refresh(f.id, { attrs: kitAttrs(f.kit, BASE_ATTRS), gear: kitGear(f.kit) });
    restat = true;
  }
  if ((d.sc || d.sp) && f.human) m.setPerson(f.id, { school: d.sc, speciesId: d.sp && d.sp !== f.partner.creature?.speciesId ? d.sp : null });
  if (d.u !== undefined) while (f.shardsUsed < d.u) spendShard(f);
  clocks.set(f.seat, d.ml, d.mc);
  if (d.df !== undefined) f.dropFused = d.df === 1;
  if (d.za !== undefined) f.zeroAt = d.za;
  if (d.la !== undefined) f.landedAtSec = d.la;
  if (d.oa !== undefined) f.outAtSec = d.oa;
  if (d.pl !== undefined) f.place = d.pl;
  if (d.ko !== undefined) f.kos = d.ko;
  if (d.dm !== undefined) f.damageDealt = d.dm;
  if (d.dn !== undefined) m.downs.adopt(f.id, d.dn ? { downedAt: d.dn[0], channelSec: d.dn[1] } : null, m.tSec);
  return restat;
}
function applyMeta(m: BRMatch, d: SlowMeta): void { m.phase = PHASES[d.ph] ?? m.phase; m.overAtSec = d.oa; m.winnerTeam = d.wt; }
const floorItem = ([uid, lootId, x, y, z]: SlowItem) => ({ uid, lootId, pos: { x, y, z }, droppedBy: null, holdUntil: 0 });

export function applyPatch(m: BRMatch, p: SlowPatch, clocks: SlowClocks): void {
  let restat = false;
  for (const [i, d] of Object.entries(p.f ?? {})) { const f = m.fighters[Number(i)]; if (f && applyFighter(m, f, d, clocks)) restat = true; }
  if (restat) m.settleStats();
  const st = m.loot.state;
  if (p.x) { const gone = new Set(p.x); st.items = st.items.filter((i) => !gone.has(i.uid)); }
  if (p.i) for (const it of p.i) st.items.push(floorItem(it));
  if (p.u !== undefined) st.nextUid = p.u;
  if (p.c) for (const i of p.c) if (st.chests[i]) st.chests[i].open = true;
  if (p.m) applyMeta(m, p.m);
}

export function applySlow(m: BRMatch, s: SlowState, clocks: SlowClocks): void {
  s.f.forEach((d, i) => { const f = m.fighters[i]; if (f) applyFighter(m, f, d, clocks); });
  m.settleStats();
  const st = m.loot.state;
  st.items = s.i.map(floorItem); st.nextUid = s.u;
  const open = new Set(s.c);
  st.chests.forEach((c, i) => { c.open = open.has(i); });
  applyMeta(m, s.m);
}
