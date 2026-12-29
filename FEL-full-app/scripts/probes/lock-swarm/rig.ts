// lane/lock-swarm: a scripted fight, headless, through the REAL host (movement, combat, stats, partner) and the REAL camera
// (CameraDirector on a null engine, driven the way AdventureMode.storySync drives it). Every number in the lane's report comes from here.
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { emptyAdventureSave, type ActorId, type AdventureActor, type DamageEvent, type MoveInput, type RailNetwork } from '../../../lib/babylon/adventure/contracts';
import { AdventureHost } from '../../../lib/babylon/adventure/host/AdventureHost';
import { keepEyeClear, boxesNear } from '../../../lib/babylon/adventure/host/camBoxes';
import type { CamBox } from '../../../lib/babylon/adventure/host/camera';
import { block, clearBetween, flat, groundYOf, type GroundPiece } from '../../../lib/babylon/adventure/world/pieces';
import { MONSTERS, type MonsterArchetype, type MonsterDef } from '../../../lib/babylon/adventure/combat/monsters/defs';
import { sandboxPartner } from '../../../lib/babylon/adventure/world/sandboxSetup';
import { LockCam } from '../../../lib/babylon/adventure/host/lockCam';
import { stickBasis } from '../../../lib/babylon/adventure/host/stickBasis';
import { CameraDirector } from '../../../lib/babylon/core/CameraDirector';

export const DT = 1 / 60;
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export interface Foe { kind: MonsterArchetype; x: number; z: number; def?: MonsterDef }
/** The fights measured: 1, 3, 8 (every type), 10 (the yard's camp, the largest the Adventure has), 20 (twice that, for scale). */
export const FIGHTS: Record<string, MonsterArchetype[]> = {
  '1': ['brute'],
  '3': ['skitter', 'swarm', 'swarm'],
  '8': ['brute', 'skitter', 'skitter', 'caster', 'flyer', 'swarm', 'swarm', 'swarm'],
  '10': ['brute', 'brute', 'skitter', 'skitter', 'caster', 'caster', 'flyer', 'flyer', 'swarm', 'swarm'],
  '20': ['brute', 'brute', 'skitter', 'skitter', 'skitter', 'skitter', 'caster', 'caster', 'caster', 'flyer', 'flyer', 'flyer', 'swarm', 'swarm', 'swarm', 'swarm', 'swarm', 'swarm', 'swarm', 'swarm'],
};
export function layout(kinds: MonsterArchetype[], seed: number): Foe[] {
  const r = rng(seed * 31 + 7);
  return kinds.map((kind) => { const a = (r() - 0.5) * 1.6, d = 9 + r() * 5; return { kind, x: Math.sin(a) * d, z: Math.cos(a) * d }; });
}

const NO_RAILS: RailNetwork = { id: 'none', segments: [] };
export interface RigOpts { foes: Foe[]; seed?: number; partner?: boolean; aspect?: number; blocks?: [number, number, number, number, number][]; player?: { x: number; z: number; yaw: number } }

export class Rig {
  readonly host: AdventureHost;
  readonly cam: FreeCamera;
  readonly dir: CameraDirector;
  readonly scene: Scene;
  readonly lockCam = new LockCam();
  readonly boxes: CamBox[];
  readonly aspect: number;
  /** What the thumbs do this frame, in WORLD terms for the left stick (turned into the screen's stick below) or raw (stick). */
  world: { x: number; z: number } | null = null;
  stick = { x: 0, y: 0 };
  look = { x: 0, y: 0 };
  readonly press: Partial<Record<'jump' | 'dash' | 'attackLight' | 'attackHeavy' | 'lock' | 'magic', boolean>> = {};
  guard = false;
  dashHeld = false;
  tele = 0;
  latchedYaw: number | null = null;
  private preset = 'runner';
  private rigKey = '';
  private subj = new Vector3(); private vel = new Vector3(); private obj = new Vector3(); private f = new Vector3();
  pulls = 0;
  /** The mode's per-frame camera extras (this lane's), if any: called after the director. */
  onSync: ((r: Rig) => void) | null = null;

  constructor(o: RigOpts) {
    const R = 90;
    const pieces: GroundPiece[] = [flat('g', -R, R, -R, R, 0), ...(o.blocks ?? []).map((b, i) => block(`b${i}`, b[0], b[1], b[2], b[3], b[4]))];
    const save = emptyAdventureSave(0);
    if (o.partner) save.partner = sandboxPartner('creature');
    const p = o.player ?? { x: 0, z: 0, yaw: 0 };
    this.host = new AdventureHost({
      world: { groundY: (x, z) => groundYOf(pieces, x, z), clear: (a, b) => clearBetween(pieces, a, b), rails: NO_RAILS, walls: [], bounds: { minX: -R, maxX: R, minZ: -R, maxZ: R } },
      save, playerSpawn: { pos: { x: p.x, y: 0, z: p.z }, yaw: p.yaw }, seed: o.seed ?? 1,
    });
    o.foes.forEach((f, i) => { const def = f.def ?? MONSTERS[f.kind]; this.host.spawnMonster(def, `${f.kind}.${i}`, { x: f.x, y: def.hoverM > 0 ? def.hoverM : 0, z: f.z }, { fly: def.hoverM > 0 }); });
    const eng = new NullEngine();
    eng.getDeltaTime = () => DT * 1000;
    this.scene = new Scene(eng);
    this.cam = new FreeCamera('cam', new Vector3(0, 3, -8), this.scene);
    this.cam.fov = 0.8; this.scene.activeCamera = this.cam;
    this.aspect = o.aspect ?? 16 / 9;
    this.dir = new CameraDirector(this.scene, this.cam, 'runner');
    this.dir.leadEase = true;   // ModeHarness: every follow mode but hoops
    this.boxes = pieces.filter((q) => q.kind === 'block').map((q) => { const b = q as Extract<GroundPiece, { kind: 'block' }>; return { minX: b.minX, maxX: b.maxX, minY: b.y0, maxY: b.top, minZ: b.minZ, maxZ: b.maxZ }; });
    const s = new Vector3(p.x, 0, p.z);
    this.dir.setPreset('runner');
    this.dir.snapTo(s, s.add(new Vector3(Math.sin(p.yaw) * 8, 0, Math.cos(p.yaw) * 8)));
    this.host.setInputSource(this.host.playerId, (out) => this.fill(out));
  }

  liveYaw(): number { this.cam.getDirectionToRef(new Vector3(0, 0, 1), this.f); return Math.atan2(this.f.x, this.f.z); }
  /** AdventureMode.storyCamYaw. `oldBasis` = the basis as it was before this lane (latched, locked or not). */
  static oldBasis = false;
  latch(held: boolean, steering: boolean): number { return stickBasis(this, this.liveYaw(), held, steering, !Rig.oldBasis && !!this.host.player.lock?.hard); }

  private fill(out: MoveInput): void {
    const held = this.world ? true : Math.hypot(this.stick.x, this.stick.y) >= 0.15;
    const yaw = this.latch(held, Math.hypot(this.look.x, this.look.y) >= 0.15);
    out.camYaw = yaw;
    if (this.world) {
      // right = (cos, -sin), forward = (sin, cos)
      const s = Math.sin(yaw), c = Math.cos(yaw);
      out.move.x = this.world.x * c - this.world.z * s; out.move.y = this.world.x * s + this.world.z * c;
    } else { out.move.x = this.stick.x; out.move.y = this.stick.y; }
    out.look.x = this.look.x; out.look.y = this.look.y;
    out.guardHeld = this.guard; out.dashHeld = this.dashHeld;
    for (const k of ['jump', 'dash', 'attackLight', 'attackHeavy', 'lock', 'magic'] as const) { out[k] = !!this.press[k]; this.press[k] = false; }
  }

  /** One rendered frame at 60 Hz: the sim, then the camera exactly as storySync runs it. */
  frame(): void {
    const h = this.host;
    h.frame(DT);
    const me = h.player, rig = h.camera.rig();
    if (rig.preset !== this.preset) { this.preset = rig.preset; this.dir.setPreset(rig.preset); }
    if (rig.hint !== this.rigKey) { this.rigKey = rig.hint; this.dir.tuneFollow({ distance: rig.distance, height: rig.height, lag: rig.lag, lookAhead: rig.lookAhead }); }
    this.lockCam.before(this.cam);
    this.dir.look(this.lockCam.active ? 0 : this.look.x, this.lockCam.active ? 0 : this.look.y, DT);
    const t = rig.objectiveId ? h.world.actors.get(rig.objectiveId) : undefined;
    this.subj.set(me.pos.x, me.pos.y, me.pos.z); this.vel.set(me.vel.x, me.vel.y, me.vel.z);
    this.dir.update(this.subj, this.vel, t ? this.obj.set(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z) : null);
    this.lockCam.after(this.cam, me, t && me.lock?.hard ? t : null, h.world, this.look, this.aspect, DT);
    if (this.boxes.length && keepEyeClear(this.cam, me.pos, boxesNear(this.boxes, me.pos.x, me.pos.z, 24))) this.pulls++;
    this.onSync?.(this);
  }

  /** Normalised screen place of a point: |x|, |y| ≤ 1 and z > 0 = on screen. */
  ndc(x: number, y: number, z: number, aspect = this.aspect): { x: number; y: number; z: number } {
    const v = Vector3.TransformCoordinates(new Vector3(x, y, z), this.cam.getViewMatrix(true));
    const k = 1 / Math.tan(this.cam.fov / 2);
    return v.z <= 0.05 ? { x: 9, y: 9, z: v.z } : { x: (v.x * k) / aspect / v.z, y: (v.y * k) / v.z, z: v.z };
  }
  /** On screen, by the chest. `clear` also asks that no wall stands between the eye and it. */
  sees(a: AdventureActor, aspect = this.aspect): boolean {
    const n = this.ndc(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z, aspect);
    return n.z > 0 && Math.abs(n.x) <= 1 && Math.abs(n.y) <= 1;
  }
  foes(): AdventureActor[] { return [...this.host.world.actors.values()].filter((a) => (a.kind === 'monster' || a.kind === 'boss') && a.stats.hp.cur > 0); }
  dispose(): void { this.host.dispose(); this.scene.dispose(); }
}

// ── the bot ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Skill { id: string; reactSec: number; answers: number; pressSec: number; roll: number }
/** Three players: how fast they read a wind-up, how often they answer one they SEE, how often they press. */
export const SKILLS: Skill[] = [
  { id: 'new', reactSec: 0.34, answers: 0.25, pressSec: 0.55, roll: 0.4 },
  { id: 'steady', reactSec: 0.26, answers: 0.55, pressSec: 0.4, roll: 0.5 },
  { id: 'good', reactSec: 0.2, answers: 0.85, pressSec: 0.3, roll: 0.6 },
];
export interface FightStats {
  won: boolean; downed: boolean; sec: number; hpLost01: number; hitsTaken: number; unseenHits: number; surpriseHits: number;
  maxAtOnce: number; atOnceAvg: number; overlapShare: number; idleShare: number; idleRun: number; arcCover: number; lineShare: number;
  lockSec: number; bothInFrame: number; targetInFrame: number; yawRateMax: number; yawJerk: number; againstStick: number; afterKoUnlocked: number; kos: number; combo: number; crowdHits: number; dealt: number;
}
export interface TrackPoint { t: number; me: [number, number]; foes: { id: string; x: number; z: number; phase: string }[] }

export function fight(rig: Rig, skill: Skill, seed: number, o: { maxSec?: number; pool?: number; track?: TrackPoint[]; lock?: boolean; warned?: (id: ActorId) => boolean } = {}): FightStats {
  const h = rig.host, me = h.player, r = rng(seed * 97 + 3);
  const hp0 = me.stats.hp.max;
  const pool = o.pool ?? 1;   // the bar is topped up until this many whole bars are gone, so a big fight runs long enough to compare
  const st: FightStats = { won: false, downed: false, sec: 0, hpLost01: 0, hitsTaken: 0, unseenHits: 0, surpriseHits: 0, maxAtOnce: 0, atOnceAvg: 0, overlapShare: 0, idleShare: 0, idleRun: 0, arcCover: 0, lineShare: 0,
    lockSec: 0, bothInFrame: 0, targetInFrame: 0, yawRateMax: 0, yawJerk: 0, againstStick: 0, afterKoUnlocked: 0, kos: 0, combo: 0, crowdHits: 0, dealt: 0 };
  const seenTell = new Map<ActorId, number>(), decided = new Map<ActorId, 'dodge' | 'guard' | 'miss'>(), still = new Map<ActorId, number>();
  const bolts = new Map<ActorId, number>();   // when a thrower's last tell was seen
  let lost = 0, frames = 0, n2 = 0, over = 0, idle = 0, foeFrames = 0, attackFrames = 0, arc = 0, arcN = 0, line = 0, locked = 0, both = 0, tgt = 0, press = 0, guardFor = 0, prevYaw = rig.liveYaw(), prevRate = 0, jerk = 0, against = 0;
  let koAt = -1, relockGap = 0, lockCd = 0, lastHitTick = -1, hitsThisTick = 0;
  const offs = [
    h.bus.on('damage', (e: DamageEvent) => {
      if (e.targetId === me.id && e.sourceId && e.outcome === 'hit' && e.amount > 0) {
        st.hitsTaken++; lost += e.amount;
        const seen = seenTell.get(e.sourceId) ?? 0;
        if (seen < 0.2) { st.unseenHits++; if (!o.warned?.(e.sourceId)) st.surpriseHits++; }
      }
      if (e.sourceId === me.id && e.outcome === 'hit') st.dealt += e.amount;
      if (e.sourceId === me.id && e.outcome === 'hit') { if (h.tSec === lastHitTick) hitsThisTick++; else { lastHitTick = h.tSec; hitsThisTick = 1; } if (hitsThisTick === 2) st.crowdHits++; }
    }),
    h.bus.on('ko', (e) => { if (String(e.actorId).includes('.')) { st.kos++; if (me.lock === null || me.lock.actorId === e.actorId) koAt = h.tSec; } }),
    h.bus.on('telegraph', (e) => { seenTell.set(e.actorId, 0); decided.delete(e.actorId); }),
  ];
  const max = o.maxSec ?? 90;
  while (h.tSec < max) {
    const foes = rig.foes();
    if (!foes.length) { st.won = true; break; }
    if (lost >= pool * hp0 || !(me.stats.hp.cur > 0)) { st.downed = true; break; }
    if (pool > 1 && me.stats.hp.cur < hp0 * 0.6) me.stats.hp.cur = hp0;
    // ── eyes ──
    let answer: 'dodge' | 'guard' | null = null, threat: AdventureActor | null = null;
    for (const f of foes) {
      const t = h.combat.telegraphOf(f.id);
      if (!t) continue;
      const see = rig.sees(f) || !!o.warned?.(f.id);
      if (rig.sees(f)) seenTell.set(f.id, (seenTell.get(f.id) ?? 0) + DT);
      if (!see) continue;
      const left = t.phase === 'windup' ? (1 - t.t01) * t.tellSec : 0;
      if (!decided.has(f.id) && t.t01 * t.tellSec >= skill.reactSec) decided.set(f.id, r() < skill.answers ? (r() < skill.roll ? 'dodge' : 'guard') : 'miss');
      const d = Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z), reach = t.kind === 'projectile' ? 20 : t.range + 1.2;
      const a = decided.get(f.id);
      if (a && a !== 'miss' && left < 0.12 && d <= reach) { answer = a; threat = f; }
    }
    // ── the lock ──
    lockCd -= DT;
    const wantLock = o.lock !== false;
    if (wantLock && !me.lock?.hard && lockCd <= 0) { rig.press.lock = true; lockCd = 0.5; }
    const cur = me.lock?.hard ? h.world.actors.get(me.lock.actorId) : undefined;
    let t = cur && cur.stats.hp.cur > 0 ? cur : null;
    if (!t) { let bd = Infinity; for (const f of foes) { const d = Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z); if (d < bd) { bd = d; t = f; } } }
    // ── thumbs ──
    rig.world = null; rig.guard = false; rig.stick.x = 0; rig.stick.y = 0;
    guardFor -= DT; press -= DT;
    if (answer === 'dodge' && threat) {
      const dx = threat.pos.x - me.pos.x, dz = threat.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1, s = r() < 0.5 ? 1 : -1;
      rig.world = { x: (-dz / d) * s, z: (dx / d) * s }; rig.press.dash = true;
      decided.set(threat.id, 'miss');
    } else if (answer === 'guard') { guardFor = 0.35; if (threat) decided.set(threat.id, 'miss'); }
    if (guardFor > 0) rig.guard = true;
    else if (t && answer !== 'dodge') {
      const dx = t.pos.x - me.pos.x, dz = t.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1, reach = 1.4 + t.radius;
      if (d > reach) rig.world = { x: dx / d, z: dz / d };
      if (d < reach + 0.8 && press <= 0) { rig.press[r() < 0.2 ? 'attackHeavy' : 'attackLight'] = true; press = skill.pressSec * (0.8 + 0.4 * r()); }
    }
    const stickYaw = rig.world ? Math.atan2(rig.world.x, rig.world.z) : null;
    rig.frame();
    // ── the numbers ──
    frames++;
    let at = 0; const live = rig.foes();
    const near = live.filter((f) => Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z) < 9);
    for (const f of live) {
      const q = h.combat.telegraphOf(f.id); if (q) { at++; attackFrames++; }
      foeFrames++;
      // asleep: standing still (under 0.25 m/s), not winding up, not reeling, awake (it has a target)
      const asleep = !q && f.stunSec <= 0 && Math.hypot(f.vel.x, f.vel.z) < 0.25 && !!f.lock;
      const s = asleep ? (still.get(f.id) ?? 0) + DT : 0; still.set(f.id, s);
      if (s > 0.8) idle++; if (s > st.idleRun) st.idleRun = s;
    }
    n2 += at; st.maxAtOnce = Math.max(st.maxAtOnce, at);
    let ov = false;
    for (let i = 0; i < live.length && !ov; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j]; if (Math.abs(a.pos.y - b.pos.y) < 1 && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < (a.radius + b.radius) * 0.75) { ov = true; break; } }
    if (ov) over++;
    if (near.length >= 3) {
      const an = near.map((f) => Math.atan2(f.pos.x - me.pos.x, f.pos.z - me.pos.z)).sort((a, b) => a - b);
      let gap = 0; for (let i = 0; i < an.length; i++) gap = Math.max(gap, i ? an[i] - an[i - 1] : an[0] + 2 * Math.PI - an[an.length - 1]);
      arc += 1 - gap / (2 * Math.PI); arcN++;
      if (2 * Math.PI - gap < 0.6) line++;
    }
    const lk = me.lock?.hard ? h.world.actors.get(me.lock.actorId) : undefined;
    if (lk && lk.stats.hp.cur > 0) {
      locked++; const a = rig.sees(lk), b = rig.sees(me); if (a) tgt++; if (a && b) both++;
      if (koAt >= 0) { relockGap += h.tSec - koAt; koAt = -1; }
    }
    const y = rig.liveYaw(), rate = wrap(y - prevYaw) / DT; prevYaw = y;
    if (h.tSec > 0.5) { st.yawRateMax = Math.max(st.yawRateMax, Math.abs(rate)); jerk += Math.abs(rate - prevRate); }
    if (stickYaw !== null && Math.abs(rate) > 0.6 && Math.sign(rate) === -Math.sign(wrap(stickYaw - y)) && Math.abs(wrap(stickYaw - y)) > 0.35) against++;
    prevRate = rate;
    if (o.track) o.track.push({ t: h.tSec, me: [me.pos.x, me.pos.z], foes: live.map((f) => ({ id: f.id, x: f.pos.x, z: f.pos.z, phase: h.combat.telegraphOf(f.id)?.phase ?? (f.stunSec > 0 ? 'stun' : 'move') })) });
  }
  offs.forEach((f) => f());
  st.sec = h.tSec; st.hpLost01 = lost / hp0; const F = Math.max(1, frames);
  st.atOnceAvg = n2 / F; st.overlapShare = over / F; st.idleShare = idle / Math.max(1, foeFrames); st.arcCover = arcN ? arc / arcN : 0; st.lineShare = arcN ? line / arcN : 0;
  st.lockSec = locked * DT; st.bothInFrame = locked ? both / locked : 1; st.targetInFrame = locked ? tgt / locked : 1; st.yawJerk = jerk / F; st.againstStick = against / F; st.afterKoUnlocked = st.kos ? relockGap / st.kos : 0;
  void bolts;
  return st;
}
export const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
