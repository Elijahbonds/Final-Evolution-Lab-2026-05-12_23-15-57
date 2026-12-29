/**
 * Chapter 2's storm (lane/story-ch2; STORY-PROPOSALS §3.1, "the rules of the storm: one idea, three faces"). One director, run in
 * the host's events stage (AdventureHost.onTick) like the story runtime, so the headless playthrough plays it exactly as the page does.
 * It is the chapter runner's judge for the new goals (`court` beats, `storm` and `callers` objectives: story/chapter.ts `goalDone`).
 *
 *   the light     `light01`, the court's light. Playing raises it: a make (a homing jump that lands on a rim), a homing hit on a glint or
 *                 the storm debris, a rail trick and time on the rail, a wall run, a hit landed. Standing still lets it fall. An
 *                 answered caller is a steady light (a floor under it); an unanswered one makes it fall faster; slow-time ("Timeout")
 *                 holds it while the court is steadied; the Downpour drains it while it lives.
 *   the storm     br/zone.ts's circle turned inside out: a `ZoneCircle` round the active court whose radius GROWS with the light (the
 *                 BR's shrinks on a clock). `inStorm` answers "is this spot grey" for the view's grade. It does no damage here.
 *                 assumption: Chapter 2's storm is pressure, never harm (a kids' chapter; the BR zone's damage stays the BR's).
 *   the wall      the court's ring of storm-wall sections (world2.ts ringPieces; `block` pieces that switch on and off) rises while you
 *                 are idle and sinks while you play. Its entrance gaps never close: it never traps you (§3.1).
 *   the callers   spirits of responsibilities, never enemies: reach the caller, carry its task to its drop, come back onto the court.
 *   the shadow    beat 14's three phases on PLACEHOLDER_BOSS's body: (1) a race to the rim, untouchable until you make two before
 *                 its clock does; (2) a lock-on fight where it reads a string you repeat (RivalCombatBrain's read) and slips it;
 *                 (3) the wall closes in, the flight ceiling drops to just over your head, and only makes hurt it.
 *   the friend    stands outside the fence all chapter; at beat 16 the wall sinks on their side, you reach them, and the give-and-go
 *                 is your pass and their basket (a make on the event court's rim).
 * Every number is [TUNE]. Pure (no Babylon).
 */

import type { ActorId, AdventureActor, Vec3 } from '../../contracts';
import type { AdventureHost } from '../../host/AdventureHost';
import type { StoryBeat } from '../../story/format';
import type { StoryMap } from '../story/storyMap';
import type { StoryRuntime } from '../story/runtime';
import { inStorm, type ZoneCircle, type ZoneState } from '../../br/zone';
import { applyHit, makeHitSpec, resetHitSpec } from '../../combat/damage';
import { fightStateOf } from '../../combat/fightState';
import { RivalCombatBrain } from '@/lib/babylon/core/RivalCombatBrain';
import { FighterState } from '@/lib/babylon/core/FightCore';
import { RING_ID, W2_CALLERS, W2_COURTS, W2_ID, type CourtSpec } from './world2';
import type { BlockPiece } from '../pieces';
import type { StoryCallerSpec } from '../story/spec';
import { callerWords, ch2PolishOn } from '../../story/ch2Polish';
import { showDraftTags } from '../../story/shown';
import { chapterDoneFlag } from '../../story/flags';
import { CH2 } from '../../story/ch2';

/** The storm's circle round the court: dark (light 0) and lit (light 1), metres. Lit reaches past the fence line. [TUNE] */
export const STORM_R = { min: 7, max: 30 } as const;
/** What playing is worth to the light. [TUNE] */
export const LIGHT_GAIN = { make: 0.2, anchor: 0.05, trick: 0.03, railPerSec: 0.04, wallrun: 0.05, hit: 0.015 } as const;
/** Light lost per second standing still (after IDLE_AFTER_SEC), per ignored caller, and while the Downpour lives. [TUNE] */
export const LIGHT_DECAY = { idle: 0.04, caller: 0.02, downpour: 0.02 } as const;
export const IDLE_AFTER_SEC = 1.5;
/** An answered caller holds this much light (a floor), each. [TUNE] */
export const CALLER_FLOOR = 0.15;
/** Slow-time ("Timeout") holds the light this long. [TUNE] */
export const TIMEOUT_HOLD_SEC = 6;
/** The storm wall: highest, rise and sink per second. [TUNE] */
export const WALL = { maxM: 2.2, risePerSec: 0.35, sinkPerSec: 0.6 } as const;
/** A rim counts one make per this many seconds. [TUNE] */
export const MAKE_COOLDOWN_SEC = 0.8;
/** A caller's reach radius (the caller, its drop), metres. [TUNE] */
export const CALLER_REACH_M = 2.6;
/** The shadow: makes to win the race, its clock per make, the hp share phase 2 ends at, the ceiling over the ground in phase 3, the
 *  makes that finish it. [TUNE] */
export const SHADOW = { raceMakes: 2, clockSec: 9, phase2EndsAt01: 0.55, ceilingM: 4.5, finishMakes: 3 } as const;
/** A string of hits: it ends on a pause this long, or at this many hits. [TUNE] */
export const STRING_GAP_SEC = 1.2;
export const STRING_LEN = 3;
/** The default flight ceiling, restored after the shadow (movement/flight params' 120). */
const OPEN_CEILING = 120;

export type CourtId = 'park' | 'event';
export type CallerState = 'quiet' | 'calling' | 'carrying' | 'returning' | 'answered';
export type ShadowPhase = 0 | 1 | 2 | 3;

export interface Ch2View {
  /** The court the storm is round now (null before the storm or outside World 2). */
  court: CourtId | null;
  light01: number;
  storm: ZoneCircle | null;
  wall: Record<CourtId, number>;
  callers: { id: string; state: CallerState; pos: Vec3; drop: Vec3 }[];
  /** `onCourt` (quality pass 23, advStory.chapter2Polish): the friend took the pass and stands on the event court, and stays there. */
  friend: { pos: Vec3; passed: boolean; onCourt: boolean };
  makes: number;
  shadowPhase: ShadowPhase;
  shadowMakes: number;
}

/** A beat's place in the chapter, by id prefix (b01…b17). */
const beatNo = (id: string | null | undefined): number => { const m = /^b(\d+)/.exec(id ?? ''); return m ? +m[1] : 0; };

/** Where the friend stands, by beat: outside the park's fence, then outside the event court's (world2's w2.friend). */
const FRIEND_PARK: Vec3 = { x: 18, y: 0, z: 214 };
/** quality pass 23 (advStory.chapter2Polish): where the friend stands once they are on the court: the event court, by its north rim.
 *  As built the friend never left the fence and was hidden the moment the chapter ended. New; [TUNE], never seen. */
export const FRIEND_ON_COURT: Readonly<Vec3> = { x: 2.5, y: 0, z: W2_COURTS.event.z + W2_COURTS.event.halfL - 4 };

export class Ch2Director {
  light01 = 1;
  makes = 0;
  shadowPhase: ShadowPhase = 0;
  shadowMakes = 0;
  /** Strings the shadow read and slipped (phase 2). */
  reads = 0;
  readonly wall: Record<CourtId, number> = { park: 0, event: 0 };
  private readonly zone: ZoneState;
  private readonly callers = new Map<string, { spec: StoryCallerSpec; state: CallerState }>();
  private readonly friendPos: Vec3 = { ...FRIEND_PARK };
  private friendPassed = false;
  private beatId: string | null = null;
  private beatT = 0;
  private idleSec = 0;
  private holdUntil = -Infinity;
  private playedThisTick = false;
  private readonly rimLast = new Map<ActorId, number>();
  /** Rims made since the player last stood on the ground. */
  private readonly spent = new Set<ActorId>();
  private pendingMakes = 0;
  private pendingGain = 0;
  private wallrunGain = false;
  // the shadow
  private shadowClock = 0;
  private finishChunk = 0;
  private stringNow: string[] = [];
  private stringLast: string[] = [];
  private lastHitAt = -Infinity;
  private readQueued = false;
  private readonly brain = new RivalCombatBrain({ difficulty: 0.9, canSpecial: false, rng: mulberry(0x5ad0) });
  private readonly fighter = new FighterState();
  private readonly hitSpec = makeHitSpec();
  private offs: (() => void)[] = [];
  /** The storm-wall sections (the map's own pieces: the host's ground and walls read them live, world/pieces.ts). */
  private readonly ring: BlockPiece[];

  constructor(
    private readonly host: AdventureHost,
    private readonly runtime: StoryRuntime,
    private readonly map: StoryMap,
    private readonly beat: () => StoryBeat | null,
  ) {
    const c = W2_COURTS.park;
    const cur: ZoneCircle = { x: c.x, z: c.z, r: STORM_R.max, ceilingY: OPEN_CEILING };
    this.zone = { circles: [{ ...cur }], index: 0, stage: 'wait', stageSec: 0, stageLen: Infinity, cur, dps: 0, phase: 0 };
    for (const spec of W2_CALLERS) this.callers.set(spec.id, { spec, state: 'quiet' });
    this.ring = map.pieces.filter((q): q is BlockPiece => q.kind === 'block' && RING_ID.test(q.id));
  }

  start(): void {
    const bus = this.host.bus, me = this.host.playerId;
    this.offs.push(
      bus.on('homing', (e) => {
        if (e.actorId !== me || !e.hit) return;
        if (/^rim\./.test(e.targetId)) {
          // one make a rim until your feet touch the court again (a homing bounce on the same rim is not another basket)
          const t = this.host.tSec, last = this.rimLast.get(e.targetId) ?? -Infinity;
          if (t - last >= MAKE_COOLDOWN_SEC && !this.spent.has(e.targetId) && this.rimOfActive(e.targetId)) {
            this.rimLast.set(e.targetId, t); this.spent.add(e.targetId); this.pendingMakes++;
          }
        } else if (/^(glint\.|debris\.)/.test(e.targetId)) this.pendingGain += LIGHT_GAIN.anchor;
      }),
      bus.on('rail:trick', (e) => { if (e.actorId === me) this.pendingGain += LIGHT_GAIN.trick; }),
      bus.on('state', (e) => { if (e.actorId === me && e.to === 'wallrun') this.wallrunGain = true; }),
      bus.on('spell:cast', (e) => { if (e.actorId === me && e.spellId === 'mind.slowTime') this.holdUntil = this.host.tSec + TIMEOUT_HOLD_SEC; }),
      bus.on('damage', (e) => {
        if (e.sourceId !== me || !(e.amount > 0)) return;
        this.pendingGain += LIGHT_GAIN.hit;
        if (e.targetId === 'boss.shadow' && this.shadowPhase === 2) this.shadowString(e.via ?? 'hit');
      }),
      this.host.onTick(() => this.tick()),
    );
  }

  dispose(): void {
    for (const f of this.offs) f();
    this.offs = [];
    this.host.movement.flight.ceilingY = OPEN_CEILING;
  }

  /** The runner entered a beat: take it now, so a scene's moment (the storm arriving) shows while the sim is paused. */
  follow(): void { const id = this.beat()?.id ?? null; if (id !== this.beatId) this.enter(id); }

  /** The chapter runner's question (story/chapter.ts StoryPort.goalDone). */
  goalDone(b: StoryBeat): boolean {
    if (b.kind === 'court') {
      if (b.giveAndGo && !this.friendPassed) return false;
      return this.makes >= b.makes;
    }
    if (b.kind !== 'objective') return false;
    const g = b.goal;
    if (g.type === 'storm') return this.light01 >= g.light01 - 1e-6;
    if (g.type === 'callers') {
      for (const id of g.callers) if (this.callers.get(id)?.state !== 'answered') return false;
      return g.light01 === undefined || this.light01 >= g.light01 - 1e-6;
    }
    return false;
  }

  /** The court the storm is round now. */
  court(): CourtId | null {
    const n = beatNo(this.beatId);
    if (!this.inW2() || n < 4) return null;
    return n >= 10 ? 'event' : 'park';
  }

  view(): Ch2View {
    const court = this.court();
    const onCourt = this.friendOnCourt();
    return {
      court, light01: this.light01, storm: court ? this.zone.cur : null, wall: this.wall,
      callers: [...this.callers.values()].map((c) => ({ id: c.spec.id, state: c.state, pos: c.spec.pos, drop: c.spec.drop })),
      friend: { pos: onCourt ? FRIEND_ON_COURT : this.friendPos, passed: this.friendPassed, onCourt }, makes: this.makes, shadowPhase: this.shadowPhase, shadowMakes: this.shadowMakes,
    };
  }

  /** quality pass 23: the friend is on the court from the pass of beat 16 on, through beat 17, and in World 2 after the chapter. */
  private friendOnCourt(): boolean {
    if (!ch2PolishOn()) return false;
    const n = beatNo(this.beatId);
    if (n === 16) return this.friendPassed;
    if (n >= 17) return true;
    return this.beatId === null && this.host.save.story.flags[chapterDoneFlag(CH2.chapterId)] === true && this.inW2();
  }

  /** Is this spot in the storm's grey (the grade)? */
  grey(p: Vec3): boolean { return !!this.court() && inStorm(this.zone, p); }

  /** The HUD's objective line for Chapter 2's own goals: the caller's words while one calls, the count of makes, the shadow's race. */
  objective(base: string): string {
    const b = this.beat();
    if (!b) return base;
    if (b.kind === 'court') return b.giveAndGo && !this.friendPassed ? base : `${base} · ${Math.min(this.makes, b.makes)} of ${b.makes}`;
    if (b.kind === 'objective' && b.goal.type === 'callers') {
      const ids = b.goal.callers;
      const c = [...this.callers.values()].find((x) => ids.includes(x.spec.id) && (x.state === 'calling' || x.state === 'carrying' || x.state === 'returning'));
      // quality pass 23 (advStory.chapter2Polish): an open real-life slot reads as a plain stand-in to a player, never as "…"
      const words = c && ch2PolishOn() && !showDraftTags() ? callerWords(c.spec.id, c.spec.label) : c?.spec.label;
      if (c) return `${words} · ${c.state === 'calling' ? 'answer it' : c.state === 'carrying' ? 'take it to the mark' : 'back to the court'}`;
    }
    if (b.kind === 'objective' && b.goal.type === 'storm') return `${base} · ${Math.round(this.light01 * 100)}%`;
    if (b.kind === 'boss' && this.shadowPhase === 1) return `Beat your shadow to the rim · ${this.shadowMakes} of ${SHADOW.raceMakes}`;
    if (b.kind === 'boss' && this.shadowPhase === 3) return 'Keep playing: every basket pushes it back';
    return base;
  }

  /** Where the player is (the view's carried light). */
  playerPos(): Readonly<Vec3> { return this.host.player.pos; }
  /** Where the storm's big foe stands (the Downpour, the shadow), or null: the fight's light follows it (lane/monster-bar). */
  foePos(): Readonly<Vec3> | null { return this.alive('mid.downpour') ? this.host.world.actors.get('mid.downpour')!.pos : this.shadow()?.pos ?? null; }

  /** A caller's state (tests, the view). */
  callerState(id: string): CallerState | null { return this.callers.get(id)?.state ?? null; }

  // ── the events stage ──

  private tick(): void {
    const host = this.host, t = host.tSec, dt = 1 / 60;
    const b = this.beat();
    const id = b?.id ?? null;
    if (id !== this.beatId) this.enter(id);
    const n = beatNo(id);
    const court = this.court();
    if (!court) { this.sinkAll(dt); return; }
    const C = W2_COURTS[court];
    const p = host.player;
    this.playedThisTick = false;

    if (p.grounded || p.state === 'ground') this.spent.clear();
    // play: makes, anchors, tricks, the rail, the wall run, hits
    let gain = this.pendingGain; this.pendingGain = 0;
    if (p.state === 'grind') gain += LIGHT_GAIN.railPerSec * dt;
    if (this.wallrunGain) { gain += LIGHT_GAIN.wallrun; this.wallrunGain = false; }
    const made = this.pendingMakes; this.pendingMakes = 0;
    if (made > 0) {
      gain += LIGHT_GAIN.make * made;
      if (b?.kind === 'court' && (!b.giveAndGo || this.friendPassed)) this.makes += made;
      if (this.shadowPhase === 1) this.shadowMakes += made;
      if (this.shadowPhase === 3) this.shadowHit(made);
    }
    if (gain > 0) { this.light01 = Math.min(1, this.light01 + gain); this.playedThisTick = true; }

    // idle: standing still (or nearly) on the ground
    const moving = Math.hypot(p.vel.x, p.vel.z) > 1 || p.state !== 'ground';
    this.idleSec = moving || this.playedThisTick ? 0 : this.idleSec + dt;
    let decay = 0;
    if (this.idleSec > IDLE_AFTER_SEC) decay += LIGHT_DECAY.idle;
    for (const c of this.callers.values()) if (c.state === 'calling') decay += LIGHT_DECAY.caller;
    if (n === 10 && this.alive('mid.downpour')) decay += LIGHT_DECAY.downpour;
    if (t < this.holdUntil || n < 5) decay = 0;
    let floor = 0;
    for (const c of this.callers.values()) if (c.state === 'answered' && c.spec.court === court) floor += CALLER_FLOOR;
    this.light01 = Math.max(Math.min(floor, 1), this.light01 - decay * dt);

    // the storm round the court
    const z = this.zone.cur;
    z.x = C.x; z.z = C.z; z.r = STORM_R.min + (STORM_R.max - STORM_R.min) * this.light01;

    // the wall: rises while idle, sinks while playing (phase 3 holds it up; beat 16 sinks it on the friend's side)
    const up = (this.idleSec > IDLE_AFTER_SEC && n >= 5) || this.shadowPhase === 3;
    const w = this.wall[court] + (up ? WALL.risePerSec : -WALL.sinkPerSec) * dt;
    this.wall[court] = Math.max(0, Math.min(WALL.maxM, w));
    const other: CourtId = court === 'park' ? 'event' : 'park';
    this.wall[other] = Math.max(0, this.wall[other] - WALL.sinkPerSec * dt);
    this.applyRing('park', n === 16 ? 'n' : null);
    this.applyRing('event', n === 16 ? 'n' : null);

    // the callers
    for (const c of this.callers.values()) this.stepCaller(c, p, C);

    // the friend's give-and-go
    if (b?.kind === 'court' && b.giveAndGo && !this.friendPassed) {
      if (Math.hypot(p.pos.x - this.friendPos.x, p.pos.z - this.friendPos.z) <= b.giveAndGo.radiusM) this.friendPassed = true;
    }

    // the shadow
    if (n === 14) this.stepShadow(dt);
    this.beatT += dt;
  }

  private enter(id: string | null): void {
    const prev = beatNo(this.beatId), n = beatNo(id);
    this.beatId = id;
    this.beatT = 0;
    // a scene's beat never ticks (the sim is paused), so each moment is keyed on the beat it is crossed into
    const crossed = (k: number) => prev < k && n >= k;
    if (n === 4) { this.makes = 0; this.light01 = 0.4; }
    if (crossed(5)) this.light01 = 0.2;                           // the storm arrives (beat 5)
    if (n === 6) this.runtime.startEncounter('w2.glints');
    if (n === 7) this.call('caller.first');
    if (crossed(11)) this.light01 = 1;                            // the Downpour fell: the colour comes back (beat 10 → 11)
    if (n === 12) { this.light01 = 0.3; this.call('caller.home'); this.call('caller.store'); }
    if (n === 14) this.startShadow();
    if (n === 15 || (prev === 14 && n !== 14)) this.endShadow();
    if (n === 16) {
      this.makes = 0; this.friendPassed = false;
    }
    if (n === 17) this.light01 = 1;
    // the friend: outside the park's fence until the district, then outside the event court's
    const f = n >= 10 ? this.map.worlds.get(W2_ID)?.spawns['w2.friend']?.pos : FRIEND_PARK;
    if (f) { this.friendPos.x = f.x; this.friendPos.y = f.y; this.friendPos.z = f.z; }
  }

  private call(id: string): void { const c = this.callers.get(id); if (c && c.state === 'quiet') c.state = 'calling'; }

  private stepCaller(c: { spec: StoryCallerSpec; state: CallerState }, p: AdventureActor, C: CourtSpec): void {
    const near = (q: Vec3) => Math.hypot(p.pos.x - q.x, p.pos.z - q.z) <= CALLER_REACH_M;
    if (c.state === 'calling' && near(c.spec.pos)) c.state = 'carrying';
    else if (c.state === 'carrying' && near(c.spec.drop)) c.state = 'returning';
    else if (c.state === 'returning' && this.onCourt(p.pos, W2_COURTS[c.spec.court as CourtId] ?? C)) { c.state = 'answered'; this.playedThisTick = true; }
  }

  private onCourt(p: Vec3, C: CourtSpec): boolean { return Math.abs(p.x - C.x) <= C.ring.halfX && Math.abs(p.z - C.z) <= C.ring.halfZ; }

  private rimOfActive(rimId: string): boolean { const c = this.court(); return !!c && rimId.startsWith(`rim.${c}.`); }

  private inW2(): boolean {
    const a = this.map.worlds.get(W2_ID)?.area, p = this.host.player.pos;
    return !!a && p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ;
  }

  private alive(id: ActorId): boolean { const a = this.host.world.actors.get(id); return !!a && a.stats.hp.cur > 0; }

  /** The ring's sections follow the wall's height; `sunk` names an end ('n') held down (the friend's side, beat 16). */
  private applyRing(court: CourtId, sunk: 'n' | null): void {
    const h = this.wall[court], pre = `w2.${court}.ring.`;
    for (const piece of this.ring) {
      if (!piece.id.startsWith(pre)) continue;
      const end = piece.id.slice(pre.length, pre.length + 1);
      const top = sunk && end === sunk ? 0 : h;
      piece.top = top;
      piece.off = top < 0.05;
    }
  }

  private sinkAll(dt: number): void {
    for (const k of ['park', 'event'] as const) this.wall[k] = Math.max(0, this.wall[k] - WALL.sinkPerSec * dt);
    this.applyRing('park', null);
    this.applyRing('event', null);
  }

  // ── the shadow ──

  private shadow(): AdventureActor | null { const a = this.host.world.actors.get('boss.shadow'); return a && a.stats.hp.cur > 0 ? a : null; }

  private startShadow(): void { this.shadowPhase = 1; this.shadowMakes = 0; this.shadowClock = 0; this.stringNow = []; this.stringLast = []; }

  private endShadow(): void {
    this.shadowPhase = 0;
    this.host.movement.flight.ceilingY = OPEN_CEILING;
  }

  /** Untouchable (a boss phase's i-frames, combat/bosses' own cause). Combat's field, written in the events stage as the boss's
   *  phase change does: the same write a spawn makes. */
  private guard(a: AdventureActor, sec: number, cause: 'phase' | 'dodge'): void {
    a.iframeSec = Math.max(a.iframeSec, sec);
    fightStateOf(a).iframeCause = cause;
  }

  private stepShadow(dt: number): void {
    const s = this.shadow();
    if (!s) return;
    const host = this.host;
    if (this.shadowPhase === 1) {
      this.guard(s, 0.2, 'phase');
      this.shadowClock += dt;
      if (this.shadowClock >= SHADOW.clockSec) { this.shadowClock = 0; this.shadowMakes = Math.max(0, this.shadowMakes - 1); }   // it scores: you lose one
      if (this.shadowMakes >= SHADOW.raceMakes) { this.shadowPhase = 2; s.iframeSec = 0; }
    } else if (this.shadowPhase === 2) {
      if (this.readQueued) { this.readQueued = false; this.guard(s, 0.6, 'dodge'); }
      if (s.stats.hp.cur <= s.stats.hp.max * SHADOW.phase2EndsAt01) {
        this.shadowPhase = 3;
        this.finishChunk = Math.ceil(s.stats.hp.cur / SHADOW.finishMakes);
        const g = host.world.groundY(s.pos.x, s.pos.z) ?? 0;
        host.movement.flight.ceilingY = g + SHADOW.ceilingM;
      }
    } else if (this.shadowPhase === 3) {
      this.guard(s, 0.2, 'phase');
    }
  }

  /** Phase 2: a hit of the player's string. A string that repeats the last one is read (RivalCombatBrain's read) and slipped. */
  private shadowString(via: string): void {
    const t = this.host.tSec;
    // a string ends on a pause, or at its third hit (light-light-heavy is a string; the next press starts another)
    if (t - this.lastHitAt > STRING_GAP_SEC || this.stringNow.length >= STRING_LEN) { if (this.stringNow.length) this.stringLast = this.stringNow; this.stringNow = []; }
    this.lastHitAt = t;
    this.stringNow.push(via);
    const k = this.stringNow.length;
    if (k < 2 || this.stringLast.length < k) return;
    for (let i = 0; i < k; i++) if (this.stringNow[i] !== this.stringLast[i]) return;
    const s = this.shadow(), p = this.host.player;
    if (!s) return;
    const d = this.brain.decide(1 / 60, { x: s.pos.x, z: s.pos.z }, { x: p.pos.x, z: p.pos.z }, this.fighter, true, undefined, 0.2, false);
    if (d.block || d.spend === 'substitution' || d.attack === null) { this.readQueued = true; this.reads++; }
  }

  /** Phase 3: a make lands a chunk on the shadow (through A2's damage pipeline, unblockable). */
  private shadowHit(made: number): void {
    const s = this.shadow();
    if (!s) return;
    for (let i = 0; i < made; i++) {
      s.iframeSec = 0;
      resetHitSpec(this.hitSpec);
      const h = this.hitSpec;
      h.base = this.finishChunk; h.source = 'spell'; h.via = 'court.make'; h.blockable = false; h.parryable = false;
      h.poiseMult = 0; h.fromX = s.pos.x; h.fromZ = s.pos.z;
      applyHit(this.host.bus, this.host.tSec, null, s, h);   // no attacker: the basket's chunk, not the player's stats
    }
  }
}

/** A small seeded generator (the read's roll stays deterministic). */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
