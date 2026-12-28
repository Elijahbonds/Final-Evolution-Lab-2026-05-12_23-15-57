/**
 * QUALITY PASS 13 (audit Phase 12, first third: "city people react to the player and remember them") — the reaction model.
 *
 *   before    the city's people (city-c8: the shipped crowd on stands, by day part) did nothing when you came near. The bleacher
 *             clapped the pickup run's makes; nobody looked at the player.
 *   now       per person, from how far you are, whether you are in front of them, what you just did (walked up, ran past, stopped,
 *             said hello by stopping and facing them, jumped, came back from a game at their court, walked into them), how well
 *             they know you (cityMemory) and the reputation step handed in, ONE reaction: a glance (a part turn), a wave (a full
 *             turn held), a step aside, a short greeting line, a cheer, or nothing.
 *   kind      clean and positive only: nobody is afraid, cross or after you, at any input. This is the anti-GTA city.
 *   limits    never more than `city.peopleReactCap` people reacting at once (a phone: `city.peopleReactCapPhone`), one person at
 *             most every `city.peopleReactCooldown` seconds, one line at a time, new reactions spaced apart. Nobody here is solid
 *             (cityLifeView draws them; nothing collides), so nobody can block you: the step aside is manners, not physics.
 *   seeded    every roll is a hash of the seed, the person and how many times they have been asked: the same walk gives the same
 *             city.
 *
 * Switches (lib/feel-panel/knobs.ts, group "City people · quality pass 13"; all ship 0 = the city exactly as before):
 *   city.peopleReact       1 = people react.                      city.peopleRemember    1 = the named ones remember (this device).
 *   city.peopleGreetLines  1 = a greeting is a line of text too.  (both need city.peopleReact)
 * Pure: no Babylon, no storage. Every number is the agent's first cut (`assumption:`), unseen and unplayed.
 */

import { feel } from '@/lib/feel-panel/feel';
import { LIFE_STANDS, NPC_SCHEDULES, type DayPart } from './cityLifePeople';
import { CITY_PEOPLE_REMEMBER, type MemoryTier, type SawKind } from './cityMemory';

// ── the switches and tunables ──────────────────────────────────────────────────────────────────────────────────────────────

/** city.peopleReact: 1 = the city's people glance, wave, step aside, greet and cheer; 0 = they carry on, as before. */
export const CITY_PEOPLE_REACT = 0;
/** city.peopleGreetLines: 1 = a greeting shows a short line over the person; 0 = the turn alone. */
export const CITY_PEOPLE_GREET_LINES = 0;
/** city.peopleReactRadius (m): how near you must be for someone in front of you to notice. assumption: */
export const CITY_PEOPLE_REACT_RADIUS_M = 7;
/** city.peopleReactCap / city.peopleReactCapPhone: the most people reacting at once. assumption: */
export const CITY_PEOPLE_REACT_CAP = 3;
export const CITY_PEOPLE_REACT_CAP_PHONE = 1;
/** city.peopleReactCooldown (s): after reacting, a person carries on for this long. assumption: */
export const CITY_PEOPLE_REACT_COOLDOWN_S = 20;

export const cityPeopleReactOn = (): boolean => feel('city.peopleReact', CITY_PEOPLE_REACT) >= 0.5;
export const cityPeopleRememberOn = (): boolean => cityPeopleReactOn() && feel('city.peopleRemember', CITY_PEOPLE_REMEMBER) >= 0.5;
export const cityPeopleGreetLinesOn = (): boolean => cityPeopleReactOn() && feel('city.peopleGreetLines', CITY_PEOPLE_GREET_LINES) >= 0.5;

export interface ReactCfg { radius: number; cap: number; cooldown: number; lines: boolean }
/** The tunables as the panel has them now (read once per load). */
export function cityReactCfg(phone: boolean): ReactCfg {
  return {
    radius: Math.max(1, feel('city.peopleReactRadius', CITY_PEOPLE_REACT_RADIUS_M)),
    cap: Math.max(0, Math.round(phone ? feel('city.peopleReactCapPhone', CITY_PEOPLE_REACT_CAP_PHONE) : feel('city.peopleReactCap', CITY_PEOPLE_REACT_CAP))),
    cooldown: Math.max(1, feel('city.peopleReactCooldown', CITY_PEOPLE_REACT_COOLDOWN_S)),
    lines: cityPeopleGreetLinesOn(),
  };
}

// Fixed sizes (not on the panel). assumption: each one.
/** Nearer than this you have walked into them: a standing person steps aside (m). */
export const BUMP_M = 0.8;
/** How far a step aside goes (m). */
export const ASIDE_M = 0.5;
/** Stopping within this of someone, facing them, is a hello (m, and the half-angle you must face them within, rad). */
export const GREET_M = 3.5;
export const GREET_FACE_RAD = 0.6;
/** A person sees you in this half-angle in front of them (rad); behind them they notice only inside this share of the radius. */
export const FRONT_CONE_RAD = 1.25;
export const BEHIND_SHARE = 0.5;
/** Someone asked and not reacting is not asked again for this long (s); new reactions start at least this far apart (s). */
export const CONSIDER_S = 4;
export const START_GAP_S = 0.5;
/** After a line, the next waits this long (s). */
export const LINE_GAP_S = 6;
/** How long each reaction lasts (s). */
export const REACT_SECONDS: Readonly<Record<Exclude<ReactKind, 'none'>, number>> = { glance: 2.2, wave: 3, aside: 1.5, greet: 4, cheer: 3.2 };
/** The player: at or above this is running past, at or below this for STOP_DWELL_S is stopped (m/s; the jog is 6 and the run 9). */
export const RUN_MPS = 7;
export const STOP_MPS = 0.4;
export const STOP_DWELL_S = 0.8;
/** Off the ground this long is a jump worth a look (s); a jump, a hello or a game is "just now" for this long (s). */
export const TRICK_AIR_S = 0.3;
export const ACT_HOLD_S = 3;
export const SPORT_HOLD_S = 30;

// ── reputation: handed in, never imported ──────────────────────────────────────────────────────────────────────────────────

/** The reputation steps the design doc names: 0 New here, 1 Seen around, 2 Regular, 3 Known, 4 Local legend. */
export const REP_NEUTRAL = 0;
export const REP_MAX = 4;
/**
 * THE ADAPTER pass 14 (lib/reputation) is connected through. This file imports nothing from there. Whoever owns reputation hands
 * in an object of this shape: `setCityReputation({ stepAt: (place) => 0..4 })`. `place` is the door a person's stand belongs to
 * (`com.courts`, `com.blossom`) or null for the square and the city-wide read. Absent: everyone reads REP_NEUTRAL.
 */
export interface CityReputationRead { stepAt(place: string | null): number }
let repSource: CityReputationRead | null = null;
export function setCityReputation(src: CityReputationRead | null): void { repSource = src; }
/** The step at a place, whole and inside 0..REP_MAX whatever the source hands back (a throw or a NaN reads as neutral). */
export function cityReputationStep(place: string | null, src: CityReputationRead | null = repSource): number {
  try {
    const v = src ? src.stepAt(place) : REP_NEUTRAL;
    return Number.isFinite(v) ? Math.max(0, Math.min(REP_MAX, Math.round(v))) : REP_NEUTRAL;
  } catch { return REP_NEUTRAL; }
}

// ── who is on a seat ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ReactPerson {
  /** The named person's id, or `<stand>#<seat>` for someone unnamed. */
  key: string;
  /** The named person (cityLifePeople NPC_SCHEDULES), or null: only they remember. */
  id: string | null;
  name: string;
  stand: string;
  seat: number;
  /** The door their stand belongs to ('' the square): where a game you came back from was played, and the reputation place. */
  door: string;
  x: number; y: number; z: number;
  yaw: number;
  posture: 'standing' | 'seated';
}
export interface SeatLike { stand: string; i: number; pos: readonly [number, number, number]; yaw: number; posture: 'standing' | 'seated' }

/** The people on these seats in this day part: a stand's named people (the schedule's order) take its first seats, the regulars
 *  the rest. The same rule every load, so the same person stands in the same place. Pure. */
export function peopleOfSeats(seats: readonly SeatLike[], part: DayPart): ReactPerson[] {
  return seats.map((s) => {
    const named = NPC_SCHEDULES.filter((n) => n.where[part] === s.stand && n.name !== 'a court regular');
    const who = named[s.i] ?? null;
    return {
      key: who ? who.id : `${s.stand}#${s.i}`, id: who ? who.id : null, name: who ? who.name : '', stand: s.stand, seat: s.i,
      door: LIFE_STANDS.find((q) => q.id === s.stand)?.door ?? '', x: s.pos[0], y: s.pos[1], z: s.pos[2], yaw: s.yaw, posture: s.posture,
    };
  });
}

// ── what the player just did ───────────────────────────────────────────────────────────────────────────────────────────────

/** quality pass 15: 'helped' is a World Event you just finished beside them (cityEvents): everyone near who saw it cheers. */
export type PlayerAct = 'walked' | 'ran' | 'stopped' | 'greeted' | 'trick' | 'sport' | 'bumped' | 'helped';
/** What a person remembers of an act (cityMemory's SawKind). */
export function sawOf(act: PlayerAct, riding: boolean): SawKind {
  return act === 'sport' ? 'game' : act === 'trick' ? 'jump' : riding ? 'ride' : act === 'greeted' ? 'hello' : act === 'ran' ? 'run' : 'visit';
}

/** Reads the player's pace and air time into one act. A jump, a hello or a game someone reports (`note`) holds for a while. Pure. */
export class PlayerWatch {
  private t = 0;
  private still = 0;
  private air = 0;
  private held: { act: 'greeted' | 'trick' | 'sport' | 'helped'; until: number; door: string | null } | null = null;
  /** Something the model cannot see for itself: a trick (pass 12's moves), a game you came back from at `door`, a hello button. */
  note(act: 'greeted' | 'trick' | 'sport' | 'helped', holdS: number = act === 'sport' ? SPORT_HOLD_S : ACT_HOLD_S, door: string | null = null): void {
    this.held = { act, until: this.t + Math.max(0, holdS), door };
  }
  step(dt: number, speed: number, grounded: boolean): { act: PlayerAct; door: string | null } {
    this.t += Math.max(0, dt);
    this.air = grounded ? 0 : this.air + dt;
    if (this.air >= TRICK_AIR_S && this.held?.act !== 'sport' && this.held?.act !== 'helped') this.held = { act: 'trick', until: this.t + ACT_HOLD_S, door: null };
    this.still = speed <= STOP_MPS ? this.still + dt : 0;
    if (this.held && this.t <= this.held.until) return { act: this.held.act, door: this.held.door };
    this.held = null;
    return { act: speed >= RUN_MPS ? 'ran' : this.still >= STOP_DWELL_S ? 'stopped' : 'walked', door: null };
  }
}

// ── the choice ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ReactKind = 'none' | 'glance' | 'wave' | 'aside' | 'greet' | 'cheer';
/** Every reaction there is. There is no other list: nothing here frightens, scolds or follows. */
export const REACT_KINDS: readonly ReactKind[] = ['none', 'glance', 'wave', 'aside', 'greet', 'cheer'];

const wrap = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
/** Deterministic 0..1 from three integers. */
export function roll01(seed: number, a: number, b: number): number {
  let t = (Math.imul(seed | 0, 374761393) + Math.imul(a | 0, 668265263) + Math.imul(b | 0, 2246822519)) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  t = Math.imul(t ^ (t >>> 15), 2654435761);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}
const strHash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };

export interface ChoiceAsk {
  dist: number;
  /** The player is in front of the person (inside FRONT_CONE_RAD of where they face). */
  inFront: boolean;
  /** The player faces the person (inside GREET_FACE_RAD). */
  facingThem: boolean;
  act: PlayerAct;
  /** A game's door (act 'sport'): only the people of that door saw it. null: everyone near. */
  actDoor: string | null;
  door: string;
  posture: 'standing' | 'seated';
  fam: MemoryTier;
  rep: number;
  cfg: ReactCfg;
  /** Two rolls, 0..1. */
  roll: number;
  roll2: number;
}

type Seen = Pick<ChoiceAsk, 'act' | 'actDoor' | 'door' | 'dist' | 'facingThem'>;
/** They saw a jump, or the game you came back from at their own court. */
const sawIt = (a: Seen): boolean => a.act === 'trick' || ((a.act === 'sport' || a.act === 'helped') && (a.actDoor === null || a.actDoor === a.door));
/** A hello: said outright, or made by stopping close and facing them. */
const isHello = (a: Seen): boolean => (a.act === 'greeted' ? a.dist <= GREET_M : a.act === 'stopped' && a.dist <= GREET_M && a.facingThem);
/** Something worth a second look: someone who only glanced, or was asked and carried on, answers this without waiting. */
export const strongAsk = (a: Seen): boolean => sawIt(a) || isHello(a);

/** What one person does about the player now. Pure. Warmth is how well they know you plus the reputation step (0..7): a warmer
 *  person reacts more often and more openly. Nothing lowers below "carries on". */
export function chooseReaction(a: ChoiceAsk): ReactKind {
  const warmth = Math.max(0, Math.min(7, a.fam + a.rep));
  const saw = sawIt(a);
  const act: PlayerAct = (a.act === 'sport' || a.act === 'helped') && !saw ? 'walked' : a.act;
  if (a.dist > a.cfg.radius) return 'none';
  if (a.dist <= BUMP_M || act === 'bumped') return a.posture === 'standing' ? 'aside' : 'glance';
  if (!a.inFront && !saw && a.dist > a.cfg.radius * BEHIND_SHARE) return 'none';   // behind them and not close: not noticed
  if (saw && a.act === 'helped') return 'cheer';   // quality pass 15: a hand given in front of them is cheered by a stranger too
  if (saw) return warmth >= 2 ? 'cheer' : warmth === 1 ? (a.roll < 0.6 ? 'cheer' : 'glance') : a.roll < 0.5 ? 'glance' : 'none';
  if (isHello(a)) return a.cfg.lines ? 'greet' : 'wave';   // everyone answers a hello, a stranger too
  if (act === 'ran') return warmth >= 4 ? 'wave' : a.roll < 0.3 + 0.15 * warmth ? 'glance' : 'none';
  if (a.roll >= 0.3 + 0.15 * warmth) return 'none';
  const kind: ReactKind = warmth === 0 ? 'glance' : warmth === 1 ? (a.roll2 < 0.5 ? 'glance' : 'wave') : 'wave';
  // someone who knows you, or a place where you are a Regular, speaks first when you are close
  return kind === 'wave' && a.cfg.lines && (a.fam >= 1 || a.rep >= 2) && a.dist <= GREET_M * 1.5 ? 'greet' : kind;
}

// ── the reactor: caps, cooldowns, one line at a time ───────────────────────────────────────────────────────────────────────

export interface ReactEvent {
  key: string; id: string | null; name: string; stand: string; seat: number; door: string; posture: 'standing' | 'seated';
  kind: Exclude<ReactKind, 'none'>;
  act: PlayerAct;
  at: number; until: number;
  /** 0..1: the line picker's roll. */
  roll: number;
}
export interface ReactStep {
  people: readonly ReactPerson[];
  player: { x: number; z: number; yaw: number };
  act: PlayerAct;
  actDoor?: string | null;
  fam: (id: string | null) => MemoryTier;
  rep: (door: string) => number;
}

export class CityReactor {
  private readonly who = new Map<string, { nextAt: number; strongAt: number; asked: number }>();
  private live: ReactEvent[] = [];
  private lastStart = -Infinity;
  private lineFreeAt = -Infinity;
  constructor(private readonly seed: number, private readonly cfg: ReactCfg) {}

  /** The reactions running at `now`. */
  active(now: number): ReactEvent[] { this.live = this.live.filter((e) => e.until > now); return this.live; }

  /** Ask everyone near once; returns the reactions that start now (never past the cap). */
  step(now: number, s: ReactStep): ReactEvent[] {
    const live = this.active(now);
    const out: ReactEvent[] = [];
    if (this.cfg.cap <= 0) return out;
    const near = s.people
      .map((p) => ({ p, d: Math.hypot(p.x - s.player.x, p.z - s.player.z) }))
      .filter((q) => q.d <= this.cfg.radius)
      .sort((a, b) => (a.d <= BUMP_M ? 0 : 1) - (b.d <= BUMP_M ? 0 : 1) || a.d - b.d || (a.p.key < b.p.key ? -1 : 1));
    for (const { p, d } of near) {
      if (live.length >= this.cfg.cap) break;
      if (live.some((e) => e.key === p.key)) continue;
      const st = this.who.get(p.key) ?? { nextAt: -Infinity, strongAt: -Infinity, asked: 0 };
      this.who.set(p.key, st);
      const bump = d <= BUMP_M;
      const toPlayer = Math.atan2(s.player.x - p.x, s.player.z - p.z), toPerson = Math.atan2(p.x - s.player.x, p.z - s.player.z);
      const facingThem = Math.abs(wrap(toPerson - s.player.yaw)) <= GREET_FACE_RAD;
      // carrying on. A hello, a jump or a game is answered sooner (strongAt); a step aside is manners and is never held back
      const strong = strongAsk({ act: s.act, actDoor: s.actDoor ?? null, door: p.door, dist: d, facingThem });
      if (now < (strong ? st.strongAt : st.nextAt) && !(bump && p.posture === 'standing')) continue;
      if (!bump && now - this.lastStart < START_GAP_S) continue;
      const h = strHash(p.key), n = st.asked++;
      let kind = chooseReaction({
        dist: d, inFront: Math.abs(wrap(toPlayer - p.yaw)) <= FRONT_CONE_RAD, facingThem,
        act: s.act, actDoor: s.actDoor ?? null, door: p.door, posture: p.posture, fam: s.fam(p.id), rep: s.rep(p.door), cfg: this.cfg,
        roll: roll01(this.seed, h, n * 2), roll2: roll01(this.seed, h, n * 2 + 1),
      });
      if (kind === 'greet' && now < this.lineFreeAt) kind = 'wave';   // one line at a time
      if (kind === 'none') { st.nextAt = Math.max(st.nextAt, now + CONSIDER_S); if (strong) st.strongAt = Math.max(st.strongAt, now + CONSIDER_S); continue; }
      if (kind === 'greet') this.lineFreeAt = now + REACT_SECONDS.greet + LINE_GAP_S;
      const e: ReactEvent = { key: p.key, id: p.id, name: p.name, stand: p.stand, seat: p.seat, door: p.door, posture: p.posture, kind, act: bump ? 'bumped' : s.act, at: now, until: now + REACT_SECONDS[kind], roll: roll01(this.seed, h, 1000 + n) };
      st.nextAt = e.until + this.cfg.cooldown;
      st.strongAt = kind === 'glance' ? e.until : st.nextAt;   // someone who only looked still answers a hello
      if (!bump) this.lastStart = now;
      live.push(e); out.push(e);
    }
    return out;
  }
}

// ── what the page shows: one line over one person ──────────────────────────────────────────────────────────────────────────

/** The line on screen: who says it ('' for someone unnamed), the words, and where on the canvas (CSS px; null: not on screen). */
export interface PeopleLine { key: string; who: string; text: string; x: number | null; y: number | null }
class CityPeopleUi {
  private line: PeopleLine | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): PeopleLine | null => this.line;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(l: PeopleLine | null): void {
    const a = this.line;
    if (a === l || (a && l && a.key === l.key && a.text === l.text && a.who === l.who && Math.abs((a.x ?? -1) - (l.x ?? -1)) < 1 && Math.abs((a.y ?? -1) - (l.y ?? -1)) < 1)) return;
    this.line = l;
    this.listeners.forEach((fn) => fn());
  }
}
/** Written by the mode (cityReactView) only while `city.peopleGreetLines` is on; the page reads it (app/play/city/peopleLine.tsx). */
export const cityPeopleUi = new CityPeopleUi();
