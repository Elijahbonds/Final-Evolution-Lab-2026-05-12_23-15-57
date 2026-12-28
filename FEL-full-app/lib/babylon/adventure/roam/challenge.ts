/**
 * QUALITY PASS 18: a co-op challenge as a pure state machine. No host, no world, no clock: each step it is handed what
 * happened (`ChallengeInput`) and it answers with its new state and what it wants made (`ChallengeWant`). The runner
 * (roam/challengeRunner.ts) reads the world into the input and makes what is wanted.
 *
 *   idle → arming     a player stands in the circle; `startHoldSec` later it starts. Stepping out before then is nothing.
 *   running           the challenge's own rule, below. It ends in `success` or `failed`.
 *   success / failed  the result stays up `resultSec`, then idle again. A retry is free: step back into the circle.
 * Any running challenge is over, as `failed`, when its time runs out, when the nearest player is `abandonM` from it (the
 * player can always walk away) or when a player is down.
 *
 * THE NUMBER OF PLAYERS is an input, fixed when the challenge starts: 1, or 2 and more. TODAY the second one is the
 * partner the game drives: there is no second person, and nothing here pretends there is (roam/mount.ts counts the partner).
 * What two-or-more changes is in one place each: `needInside`, `hitsAllowedFor`, `auraFor`, the together rule, and one more
 * foe a group (data.ts groupSizeFor).
 *
 *   holdRing        the count rises while `needInside` of the players are in the ring; the ring empty for `emptyGraceSec`
 *                   ends it; groups come as the count passes each wave's mark.
 *   restoreGroups   the groups come one at a time; each restored one counts; more clean hits taken than allowed ends it.
 *   escort          the cart rolls while a player walks with it; each roused foe beside it dims its light; no light ends it.
 *   auraTogether    the warden's aura goes down only from a hit that is the partner's own or carries the partner's element,
 *                   and with two or more players only if another of them also landed a hit within `togetherSec`.
 */

import { pathLength, type ChallengeDef } from './data';
import { ROAM } from './switches';

export type ChallengePhase = 'idle' | 'arming' | 'running' | 'success' | 'failed';
export type FailReason = 'time' | 'left' | 'down' | 'ringEmpty' | 'hits' | 'lightOut';

export interface ChallengeState {
  defId: string;
  phase: ChallengePhase;
  /** Seconds in the phase. */
  t: number;
  /** Players taking part, fixed at the start. */
  players: number;
  fail: FailReason | null;
  // holdRing
  held: number;
  empty: number;
  // holdRing and escort: the next wave
  wave: number;
  // restoreGroups
  restored: number;
  hits: number;
  gap: number;
  groupOut: boolean;
  // escort
  pathM: number;
  light: number;
  // auraTogether
  aura: number;
  auraMax: number;
  /** The run second each player last landed a hit on the warden (index 0 the first player, 1 the second: the partner today). */
  lastHit: number[];
  wardenOut: boolean;
}

export interface AuraHit {
  /** Who landed it: 0 the first player, 1 the second (the partner today). */
  by: number;
  amount: number;
  /** It is the partner's own hit or carries the partner's element. */
  matches: boolean;
}

export interface ChallengeInput {
  dt: number;
  /** Players who would take part if it started now. */
  players: number;
  /** A player stands in the start circle. */
  inMarker: boolean;
  /** The nearest player's distance from where the challenge is played (the circle; the cart for an escort). */
  distM: number;
  /** A player is down. */
  anyDown: boolean;
  /** Players inside the ring. */
  inside: number;
  /** Clean hits the players took this step from the challenge's foes. */
  hits: number;
  /** The group that was out has been restored. */
  groupRestored: boolean;
  /** A wanted group or warden could not be made this step (no room): it is wanted again. */
  makeFailed: boolean;
  /** The nearest player's distance from the cart. */
  cartNearM: number;
  /** Roused foes beside the cart. */
  foesAtCart: number;
  auraHits: readonly AuraHit[];
  wardenRestored: boolean;
}

export type ChallengeWant = { kind: 'group'; encounter: string; index: number } | { kind: 'warden' };

export const needInside = (players: number): number => Math.min(2, Math.max(1, players));

export function hitsAllowedFor(def: ChallengeDef, players: number): number {
  return def.kind === 'restoreGroups' ? def.hitsAllowed + (players >= 2 ? 1 : 0) : Infinity;
}

export function auraFor(def: ChallengeDef, players: number): number {
  return def.kind === 'auraTogether' ? Math.round(def.aura * (players >= 2 ? def.auraDuoMult : 1)) : 0;
}

export function idleChallenge(def: ChallengeDef): ChallengeState {
  return {
    defId: def.id, phase: 'idle', t: 0, players: 1, fail: null, held: 0, empty: 0, wave: 0, restored: 0, hits: 0, gap: 0, groupOut: false,
    pathM: 0, light: def.kind === 'escort' ? def.light : 0, aura: 0, auraMax: 0, lastHit: [-Infinity, -Infinity], wardenOut: false,
  };
}

/** A fresh run with this many players. */
export function startChallenge(def: ChallengeDef, players: number): ChallengeState {
  const s = idleChallenge(def);
  s.phase = 'running';
  s.players = Math.max(1, Math.floor(players));
  s.aura = s.auraMax = auraFor(def, s.players);
  return s;
}

const end = (s: ChallengeState, phase: 'success' | 'failed', fail: FailReason | null = null): ChallengeState => {
  s.phase = phase; s.t = 0; s.fail = fail;
  return s;
};

/** One step. Mutates and returns `s`; pushes what it wants made onto `wants`. */
export function stepChallenge(def: ChallengeDef, s: ChallengeState, inp: ChallengeInput, wants: ChallengeWant[]): ChallengeState {
  const dt = Math.max(0, inp.dt);
  switch (s.phase) {
    case 'idle':
      if (inp.inMarker && !inp.anyDown) { s.phase = 'arming'; s.t = 0; }
      return s;
    case 'arming':
      if (!inp.inMarker || inp.anyDown) { s.phase = 'idle'; s.t = 0; return s; }
      s.t += dt;
      if (s.t >= ROAM.startHoldSec) Object.assign(s, startChallenge(def, inp.players));
      return s;
    case 'success':
    case 'failed':
      s.t += dt;
      if (s.t >= ROAM.resultSec) Object.assign(s, idleChallenge(def));
      return s;
    case 'running':
      break;
  }
  s.t += dt;
  if (inp.anyDown) return end(s, 'failed', 'down');
  if (inp.distM > ROAM.abandonM) return end(s, 'failed', 'left');
  if (s.t > def.timeLimitSec) return end(s, 'failed', 'time');

  if (def.kind === 'holdRing') {
    if (inp.inside >= needInside(s.players)) { s.held += dt; s.empty = 0; }
    else if (inp.inside <= 0) { s.empty += dt; if (s.empty > def.emptyGraceSec) return end(s, 'failed', 'ringEmpty'); }
    if (inp.makeFailed && s.wave > 0) s.wave--;
    if (s.wave < def.waves.length && s.held >= def.waves[s.wave].atHeldSec) { wants.push({ kind: 'group', encounter: def.waves[s.wave].encounter, index: s.wave }); s.wave++; }
    if (s.held >= def.holdSec) return end(s, 'success');
    return s;
  }
  if (def.kind === 'restoreGroups') {
    s.hits += Math.max(0, inp.hits);
    if (s.hits > hitsAllowedFor(def, s.players)) return end(s, 'failed', 'hits');
    if (inp.makeFailed) { s.groupOut = false; s.gap = 1; }
    if (inp.groupRestored && s.groupOut) { s.restored++; s.groupOut = false; s.gap = def.gapSec; }
    if (s.restored >= def.encounters.length) return end(s, 'success');
    if (!s.groupOut) {
      s.gap -= dt;
      if (s.gap <= 0) { wants.push({ kind: 'group', encounter: def.encounters[s.restored], index: s.restored }); s.groupOut = true; }
    }
    return s;
  }
  if (def.kind === 'escort') {
    const len = pathLength(def.path);
    if (inp.cartNearM <= def.nearM) s.pathM = Math.min(len, s.pathM + def.speedMps * dt);
    s.light = Math.max(0, s.light - def.dimPerFoeSec * Math.max(0, inp.foesAtCart) * dt);
    if (s.light <= 0) return end(s, 'failed', 'lightOut');
    if (inp.makeFailed && s.wave > 0) s.wave--;
    if (s.wave < def.waves.length && s.pathM / len >= def.waves[s.wave].atPath01) { wants.push({ kind: 'group', encounter: def.waves[s.wave].encounter, index: s.wave }); s.wave++; }
    if (s.pathM >= len) return end(s, 'success');
    return s;
  }
  // auraTogether
  if (inp.makeFailed) s.wardenOut = false;
  if (!s.wardenOut) { wants.push({ kind: 'warden' }); s.wardenOut = true; return s; }
  for (const h of inp.auraHits) {
    if (!(h.amount > 0)) continue;
    const by = h.by === 1 ? 1 : 0;
    s.lastHit[by] = s.t;
    if (!h.matches) continue;
    if (s.players >= 2 && !(s.t - s.lastHit[1 - by] <= def.togetherSec)) continue;
    s.aura = Math.max(0, s.aura - h.amount);
  }
  // the aura worn down is the clear; a warden restored the long way round, its aura still up, clears it as well
  if (s.aura <= 0 || inp.wardenRestored) return end(s, 'success');
  return s;
}

/** 0..1 for the HUD's bar. */
export function challengeProgress01(def: ChallengeDef, s: ChallengeState): number {
  if (s.phase === 'success') return 1;
  if (s.phase === 'arming') return Math.min(1, s.t / ROAM.startHoldSec);
  if (s.phase !== 'running') return 0;
  if (def.kind === 'holdRing') return Math.min(1, s.held / def.holdSec);
  if (def.kind === 'restoreGroups') return s.restored / def.encounters.length;
  if (def.kind === 'escort') return Math.min(1, s.pathM / pathLength(def.path));
  return s.auraMax > 0 ? 1 - s.aura / s.auraMax : 0;
}

export const FAIL_WORDS: Readonly<Record<FailReason, string>> = {
  time: 'Out of time',
  left: 'You walked away',
  down: 'Take a breath',
  ringEmpty: 'The ring stood empty',
  hits: 'Too many hits',
  lightOut: 'The cart went dark',
};

/** The HUD's line for a state (plain words; null while idle). */
export function challengeLine(def: ChallengeDef, s: ChallengeState): string | null {
  const T = def.title.toUpperCase();
  if (s.phase === 'idle') return null;
  if (s.phase === 'arming') return `${T} · STAY IN THE CIRCLE TO BEGIN`;
  if (s.phase === 'success') return `${T} · CLEAR`;
  if (s.phase === 'failed') return `${T} · ${(s.fail ? FAIL_WORDS[s.fail] : 'Not this time').toUpperCase()} · STEP IN TO TRY AGAIN`;
  const left = Math.max(0, Math.ceil(def.timeLimitSec - s.t));
  if (def.kind === 'holdRing') return `${T} · ${Math.floor(s.held)} / ${def.holdSec} S${s.players >= 2 ? ' · BOTH OF YOU INSIDE' : ''}`;
  if (def.kind === 'restoreGroups') return `${T} · ${s.restored} / ${def.encounters.length} · HITS ${s.hits} / ${hitsAllowedFor(def, s.players)} · ${left} S`;
  if (def.kind === 'escort') return `${T} · ${Math.round(challengeProgress01(def, s) * 100)}% · LIGHT ${Math.ceil(s.light)}`;
  return `${T} · AURA ${Math.ceil(s.aura)}${s.players >= 2 ? ' · HIT IT TOGETHER' : ''} · ${left} S`;
}
