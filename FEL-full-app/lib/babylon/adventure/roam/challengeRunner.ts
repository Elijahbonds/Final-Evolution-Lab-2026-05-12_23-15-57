/**
 * QUALITY PASS 18: the challenge runner. It reads the world into roam/challenge.ts's inputs each step, makes what the
 * challenge wants (its groups and its warden, through the roaming director, inside the same live and body budgets), and
 * pays a clear once a day. Pure: the world is a port.
 *
 * WHO TAKES PART TODAY. One person, and the partner the game drives when there is one beside them (a fused partner is
 * inside its player and is not a second). The partner is given a little slack at a ring's edge (`PARTNER_RING_SLACK_M`): it
 * follows and fights on its own and cannot be told to stand on a spot. TWO PEOPLE IS NOT BUILT: there is no second seat in
 * the Adventure's host and no connection for one (docs/FEEL-PANEL.md, "quality pass 18"; that is pass 19's decision). When
 * there is one, `players()` counts them and `ChallengePort.second()` answers for the second person instead of the partner.
 *
 * NO FARMING. A challenge's foes pay the XP every restored foe pays, so starts are counted: `challengeStartsPerDay` a day,
 * all four together, a retry included. After that the circles rest until tomorrow. The clear reward is once a day each.
 */

import type { Element, Vec3 } from '../contracts';
import { encounterById, groupSizeFor, pathPoint, type ChallengeDef, type RoamEncounterDef } from './data';
import {
  challengeLine, challengeProgress01, idleChallenge, stepChallenge, type AuraHit, type ChallengeInput, type ChallengeState,
  type ChallengeWant, type FailReason,
} from './challenge';
import type { RoamDirector, RoamEvent, RoamGroup, RoamPort } from './director';
import type { LedgerStore } from './ledger';
import { ringPlace } from './place';
import { ROAM, roamChallengesOn } from './switches';

/** The partner counts as inside a ring this far past its edge. assumption. */
export const PARTNER_RING_SLACK_M = 3;
/** How far from a ring or a cart a challenge's group turns up, metres. assumption. */
export const WAVE_FROM_M = 9;

export interface SecondPlayer { pos: Readonly<Vec3>; up: boolean; element: Element | null; id: string }

export interface ChallengePort extends RoamPort {
  playerId(): string;
  /** The second one taking part: today the partner at the player's side (null when there is none, or it is fused). */
  second(): SecondPlayer | null;
  /** The partner's element, fused or not (null with no partner). */
  partnerElement(): Element | null;
}

/** A hit, as the runner needs it (roam/mount.ts fills it from the bus's damage event). */
export interface RoamDamage { sourceId: string | null; targetId: string; amount: number; clean: boolean; element: Element | null }

export type ChallengeEvent =
  | { kind: 'started'; def: ChallengeDef; players: number }
  | { kind: 'ended'; def: ChallengeDef; ok: boolean; fail: FailReason | null; xp: number };

export interface ChallengeRunnerOptions {
  port: ChallengePort;
  director: RoamDirector;
  defs: readonly ChallengeDef[];
  ledger: LedgerStore;
  day: () => number;
  blocked?: () => boolean;
  on?: () => boolean;
  emit?: (e: ChallengeEvent) => void;
}

export interface ChallengeView {
  markers: { id: string; x: number; z: number; r: number; phase: ChallengeState['phase'] }[];
  ring: { x: number; z: number; r: number } | null;
  cart: { x: number; z: number } | null;
}

interface Active { def: ChallengeDef; s: ChallengeState; groups: RoamGroup[]; out: RoamGroup | null; warden: RoamGroup | null; restored: boolean; wardenRestored: boolean; makeFailed: boolean }

const WARDEN = (foe: RoamEncounterDef['fill'][number]): RoamEncounterDef =>
  ({ id: 'roam.warden', label: 'Aura warden', fill: [foe], sizes: [{ fromLevel: 1, size: 1 }], element: null, minLevel: 1, xp: 0 });

const planar = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

export class ChallengeRunner {
  /** Counters for the tests and the probe. */
  started = 0;
  cleared = 0;
  private readonly states = new Map<string, ChallengeState>();
  private active: Active | null = null;
  private hits = 0;
  private auraHits: AuraHit[] = [];
  private lastT: number;
  private lastXp = new Map<string, number>();
  private resting = false;
  private readonly wants: ChallengeWant[] = [];
  private readonly o: ChallengeRunnerOptions;

  constructor(o: ChallengeRunnerOptions) {
    this.o = o;
    this.lastT = o.port.tSec();
    for (const d of o.defs) this.states.set(d.id, idleChallenge(d));
  }

  stateOf(id: string): ChallengeState | null { return this.states.get(id) ?? null; }
  running(): ChallengeDef | null { return this.active?.def ?? null; }
  /** Players who would take part now: the player, and the partner at their side. */
  players(): number { return this.o.port.second() ? 2 : 1; }
  startsLeft(): number { return Math.max(0, ROAM.challengeStartsPerDay - this.o.ledger.of(this.o.day()).starts); }

  private centre(a: Active): { x: number; z: number } {
    return a.def.kind === 'escort' ? pathPoint(a.def.path, a.s.pathM) : a.def.marker;
  }

  tick(): void {
    const port = this.o.port, t = port.tSec(), dt = Math.max(0, Math.min(0.1, t - this.lastT));
    this.lastT = t;
    const on = this.o.on ? this.o.on() : roamChallengesOn();
    if (!on || this.o.blocked?.()) { this.abort(); return; }
    const player = port.playerPos(), up = port.playerUp(), players = this.players();
    this.resting = false;
    for (const def of this.o.defs) {
      const s = this.states.get(def.id)!;
      if (this.active && this.active.def.id === def.id) continue;
      const inMarker = !this.active && planar(player, def.marker) <= def.markerR;
      if (inMarker && s.phase === 'idle' && this.startsLeft() <= 0) { this.resting = true; continue; }
      const was = s.phase;
      stepChallenge(def, s, { ...IDLE_INPUT, dt, players, inMarker, anyDown: !up }, this.wants);
      this.wants.length = 0;
      if (was === 'arming' && s.phase === 'running') this.begin(def, s);
    }
    const a = this.active;
    if (!a) return;
    const def = a.def, s = a.s, c = this.centre(a), second = port.second();
    let inside = 0, foesAtCart = 0;
    if (def.kind === 'holdRing') {
      if (planar(player, def.marker) <= def.radiusM) inside++;
      if (s.players >= 2 && second && second.up && planar(second.pos, def.marker) <= def.radiusM + PARTNER_RING_SLACK_M) inside++;
    }
    if (def.kind === 'escort') {
      for (const g of a.groups) {
        if (g.state !== 'roused') continue;
        for (const m of g.members) { const b = m.gone || m.down ? null : port.body(m.id); if (b && planar(b.pos, c) <= def.foeNearM) foesAtCart++; }
      }
    }
    const inp: ChallengeInput = {
      dt, players, inMarker: false, distM: planar(player, c), anyDown: !up, inside, hits: this.hits, groupRestored: a.restored,
      makeFailed: a.makeFailed, cartNearM: planar(player, c), foesAtCart, auraHits: this.auraHits, wardenRestored: a.wardenRestored,
    };
    this.hits = 0; this.auraHits = []; a.restored = false; a.makeFailed = false;
    stepChallenge(def, s, inp, this.wants);
    for (const w of this.wants) this.make(a, w);
    this.wants.length = 0;
    if (s.phase === 'success' || s.phase === 'failed') this.finish(a);
  }

  private begin(def: ChallengeDef, s: ChallengeState): void {
    this.o.director.clearAll('challenge');
    this.o.director.hold = true;
    const led = this.o.ledger.of(this.o.day());
    led.starts++;
    this.o.ledger.keep();
    this.hits = 0; this.auraHits = [];
    this.active = { def, s, groups: [], out: null, warden: null, restored: false, wardenRestored: false, makeFailed: false };
    this.started++;
    this.lastXp.delete(def.id);
    this.o.emit?.({ kind: 'started', def, players: s.players });
  }

  private make(a: Active, w: ChallengeWant): void {
    const port = this.o.port, dir = this.o.director, def = a.def, c = this.centre(a);
    const leashFrom = { x: def.marker.x, y: 0, z: def.marker.z };
    if (w.kind === 'warden') {
      if (def.kind !== 'auraTogether') return;
      const at = ringPlace(def.marker, 0, WAVE_FROM_M - 1, 0, port);
      const g = at && dir.room() >= 1 ? dir.spawnGroup(WARDEN(def.foe), at, { size: 1, challenge: true, hpMult: def.hpMult, leashFrom }) : null;
      if (!g) { a.makeFailed = true; return; }
      a.warden = g; a.groups.push(g);
      return;
    }
    const enc = encounterById(w.encounter);
    const size = enc ? groupSizeFor(enc, Math.max(port.playerLevel(), enc.minLevel), a.s.players, dir.room()) : 0;
    const at = size >= 1 ? ringPlace(c, 0, WAVE_FROM_M, 0.6 + w.index * 2.4, port) : null;
    const g = enc && at ? dir.spawnGroup(enc, at, { size, challenge: true, ...(def.kind === 'escort' ? {} : { leashFrom }) }) : null;
    if (!g) { a.makeFailed = true; return; }
    a.groups.push(g);
    if (def.kind === 'restoreGroups') a.out = g;
  }

  private finish(a: Active): void {
    const ok = a.s.phase === 'success';
    this.release(a);
    let xp = 0;
    if (ok) {
      this.cleared++;
      const led = this.o.ledger.of(this.o.day());
      if (!led.cleared.includes(a.def.id)) {
        led.cleared.push(a.def.id); led.xp += a.def.xp;
        this.o.ledger.keep();
        xp = a.def.xp;
        this.o.port.grantXp(xp);
      }
    }
    this.lastXp.set(a.def.id, xp);
    this.o.emit?.({ kind: 'ended', def: a.def, ok, fail: a.s.fail, xp });
  }

  /** The challenge's foes calm and go, and roaming may turn up again after a quiet. */
  private release(a: Active): void {
    for (const g of a.groups) this.o.director.remove(g, 'challenge');
    this.o.director.hold = false;
    this.active = null;
  }

  /** The story took the world, or the switch went off: whatever was running stops with no result. */
  abort(): void {
    if (this.active) { const a = this.active; this.release(a); Object.assign(a.s, idleChallenge(a.def)); }
    for (const d of this.o.defs) { const s = this.states.get(d.id)!; if (s.phase !== 'idle') Object.assign(s, idleChallenge(d)); }
  }

  /** The director's events: a challenge's group restored (or gone from the world on its own) counts for the challenge. */
  noteRoam(e: RoamEvent): void {
    const a = this.active;
    if (!a) return;
    const over = e.kind === 'restored' || (e.kind === 'gone' && e.why === 'left');
    if (!over) return;
    if (a.out && e.group.id === a.out.id) { a.restored = true; a.out = null; }
    if (a.warden && e.group.id === a.warden.id) a.wardenRestored = true;
  }

  noteDamage(d: RoamDamage): void {
    const a = this.active;
    if (!a || !d.clean || !(d.amount > 0)) return;
    const port = this.o.port, mine = (id: string | null): boolean => !!id && a.groups.some((g) => g.members.some((m) => m.id === id));
    if (d.targetId === port.playerId() && mine(d.sourceId)) { this.hits++; return; }
    if (a.def.kind !== 'auraTogether' || !a.warden || !a.warden.members.some((m) => m.id === d.targetId)) return;
    const second = port.second(), el = port.partnerElement();
    const by = second && d.sourceId === second.id ? 1 : d.sourceId === port.playerId() ? 0 : -1;
    if (by < 0) return;
    this.auraHits.push({ by, amount: d.amount, matches: by === 1 || el === null || d.element === el });
  }

  view(): ChallengeView {
    const a = this.active;
    return {
      markers: this.o.defs.map((d) => ({ id: d.id, x: d.marker.x, z: d.marker.z, r: d.markerR, phase: this.states.get(d.id)!.phase })),
      ring: a && a.def.kind === 'holdRing' ? { x: a.def.marker.x, z: a.def.marker.z, r: a.def.radiusM } : null,
      cart: a && a.def.kind === 'escort' ? this.centre(a) : null,
    };
  }

  /** The HUD's line for the challenges, or null. */
  hud(): { line: string; sub: string | null; bar01: number | null; tone: 'info' | 'good' | 'warn' } | null {
    for (const def of this.o.defs) {
      const s = this.states.get(def.id)!, line = challengeLine(def, s);
      if (!line) continue;
      if (s.phase === 'success') { const xp = this.lastXp.get(def.id) ?? 0; return { line: xp > 0 ? `${line} · +${xp} XP` : line, sub: xp > 0 ? null : 'Already cleared today. It pays once a day.', bar01: 1, tone: 'good' }; }
      if (s.phase === 'failed') return { line, sub: 'A retry is free.', bar01: null, tone: 'warn' };
      const sub = s.phase === 'arming' ? def.brief : s.players >= 2 ? 'Your partner counts as the second player.' : null;
      return { line, sub, bar01: challengeProgress01(def, s), tone: 'info' };
    }
    return this.resting ? { line: 'THE LANTERNS ARE RESTING', sub: 'Come back tomorrow.', bar01: null, tone: 'info' } : null;
  }

  dispose(): void { this.abort(); }
}

const IDLE_INPUT: ChallengeInput = {
  dt: 0, players: 1, inMarker: false, distM: 0, anyDown: false, inside: 0, hits: 0, groupRestored: false, makeFailed: false,
  cartNearM: Infinity, foesAtCart: 0, auraHits: [], wardenRestored: false,
};
