/**
 * Strings: light / heavy presses become named moves with frame data (plan A2: "light/heavy strings from
 * FighterStyle.ROUTES and HordeDynamics' buffer; launchers and air strings from StormCombat").
 *
 * Nothing here is new combat design. The pieces are the shipped ones, composed:
 *   - HordeDynamics' STRING BOOK resolves a press (with the string so far, the stick against the target line, and the
 *     situation: a launched body in front = the air links) into a move; its 0.75 s chain window is the string window.
 *   - StrikeSystem's `bookMoveset` gives each book move its FRAME DATA (startup, active, recovery, the cancel point)
 *     and FightCore-shaped damage, stun and knockback; `validateMoveset` holds the 100 ms readability floor.
 *   - FighterStyle's ROUTES pay a named string's finisher (jab→heavy is a route, kick-kick-heavy the big one).
 *   - StormCombat's launch window is how long a launched body stays up for the air string.
 *
 * The Adventure's pad has two strike buttons (plan: X / Y = light / heavy), so light presses the book's A (the punch
 * family) and heavy its Y (the heavy family). Display labels are the Adventure's own, generic and [PLACEHOLDER]: the
 * book's banners are not shipped here (the IP line: no move names from a feel reference).
 */

import { KARATE_ATTACKS } from '@/lib/babylon/core/FightCore';
import { MOVES, STRING_MAX, TARGET, type HordeMove, type MoveId, type MoveOpts, type StickDir, type StringBook, type StrikeBtn } from '@/lib/babylon/core/HordeDynamics';
import { feel } from '@/lib/feel-panel/feel';
import { bookMoveset, validateMoveset, type CombatMove } from '@/lib/babylon/core/StrikeSystem';
import type { RouteStrike } from '@/lib/babylon/core/FighterStyle';

export type StrikeInput = 'light' | 'heavy';

/** Which book button each Adventure button presses. */
export const BUTTON_OF: Readonly<Record<StrikeInput, StrikeBtn>> = { light: 'A', heavy: 'Y' };

/** The Adventure's names for the book's moves: generic, descriptive, [PLACEHOLDER] until the owner names them. */
const LABEL: Readonly<Record<MoveId, string>> = {
  jab: 'Jab', cross: 'Cross', uppercut: 'Rising Launcher', kick: 'Kick', whirl: 'Spin Sweep', roundhouse: 'Roundhouse',
  typhoon: 'Spiral Launcher', heavy: 'Heavy Launcher', hammer: 'Hammer Blow', rush: 'Rush', hook: 'Hook',
  airJab: 'Air Jab', airHook: 'Air Hook', spike: 'Air Slam', sweep: 'Low Sweep', elbow: 'Elbow',
  spinElbow: 'Spinning Elbow', jumpKick: 'Jump Kick', jumpSpinKick: 'Jumping Spin Kick', backSpin: 'Back Spin Kick',
  uppercutLink: 'Uppercut',
};

export interface AdventureMove {
  id: MoveId;
  /** `[PLACEHOLDER] …`: the owner names moves (plan: open decision 1). */
  label: string;
  weight: HordeMove['weight'];
  range: number;
  arcDeg: number;
  launch: boolean;
  /** An air link (thrown at a launched body); a slam ends the air string. */
  air: boolean;
  slam: boolean;
  ender: boolean;
  lunge: number;
  /** Damage, hit-stun and knockback metres (StrikeSystem.bookMoveset over FightCore's karate base). */
  dmg: number;
  staggerSec: number;
  knockbackM: number;
  /** Frame data, seconds from the press. */
  startupSec: number;
  activeSec: number;
  recoverySec: number;
  /** From here a buffered press cancels into the next link (the string rule). */
  cancelAtSec: number;
  /** Which FighterStyle route step this strike counts as. */
  route: RouteStrike;
}

/** StrikeSystem's frame data for every book move, over FightCore's karate base (the shipped fists). */
export const ADVENTURE_FRAME_DATA: Readonly<Record<string, CombatMove>> = bookMoveset(KARATE_ATTACKS);

const routeOf = (w: HordeMove['weight']): RouteStrike => (w === 'light' ? 'jab' : w === 'medium' ? 'kick' : 'heavy');

function build(): Record<MoveId, AdventureMove> {
  const out = {} as Record<MoveId, AdventureMove>;
  for (const id of Object.keys(MOVES) as MoveId[]) {
    const m: HordeMove = MOVES[id];
    const f = ADVENTURE_FRAME_DATA[id];
    out[id] = {
      id, label: `[PLACEHOLDER] ${LABEL[id]}`, weight: m.weight, range: m.range, arcDeg: m.arcDeg,
      launch: m.launch, air: !!m.air, slam: !!m.slam, ender: m.ender, lunge: m.lunge,
      dmg: f.atk.dmg, staggerSec: f.atk.stunSec, knockbackM: f.atk.knockback,
      startupSec: f.startupSec, activeSec: f.activeSec, recoverySec: f.recoverySec,
      cancelAtSec: f.cancelAtSec ?? f.startupSec + f.activeSec,
      route: routeOf(m.weight),
    };
  }
  return out;
}

/** Every move the Adventure's strings can produce, built once at load. */
export const ADVENTURE_MOVES: Readonly<Record<MoveId, AdventureMove>> = build();

/** The moveset lint (StrikeSystem): no unreadable startup, every cancel target real. Empty = valid. */
export function validateAdventureMoves(): string[] {
  // Every book move cancels under the string rule ('*': any link past the cancel point). The lint reads '*' as an
  // unknown move id, so the wildcard is taken out before the check; every named cancel target is still checked.
  const named: Record<string, CombatMove> = {};
  for (const [id, m] of Object.entries(ADVENTURE_FRAME_DATA)) named[id] = { ...m, cancelInto: m.cancelInto.filter((c) => c !== '*') };
  return validateMoveset(named);
}

/** Total length of a swing, seconds. */
export const swingSec = (m: AdventureMove): number => m.startupSec + m.activeSec + m.recoverySec;

// ── lane/fight-moves (2026-12-28): THE STICK STRIKES ───────────────────────────────────────────────────────────────────────────────────────
/** Knob `combat.stickStrikesV1`: 1 = the table below; 0 = the eight strikes on the book's third button stay out of reach, as before. */
export const STICK_STRIKES_V1 = 1;   // on: owner 2026-12-28 (docs/OWNER-DECISIONS.md)
export const stickStrikesOn = (): boolean => feel('combat.stickStrikesV1', STICK_STRIKES_V1) >= 0.5;
/** The stick against the line to the target: toward it, away from it, to either side, or nowhere. */
export type StickWay = 'f' | 'b' | 's' | 'n';
/** Where in a fight a press is thrown: a string's first, second or last press, or at a foe that is up in the air. */
export type StickPlace = 'open' | 'link' | 'end' | 'air';
export interface StickStrike { place: StickPlace; button: StrikeInput; ways: readonly StickWay[]; move: MoveId }
/**
 * THE TABLE (coordinator, 2026-12-28: a stick direction plus light or heavy, no third button). One idea to learn: TOWARD goes straight, AWAY turns or
 * rises, SIDEWAYS goes round. It takes no press that already meant something else: toward + light still opens with the jab (the stick is nearly always
 * toward a foe), toward + heavy is the rush, away + heavy the special, and away or toward on a last press the sweep and the launcher.
 * The help text (lane/open-fire) reads this table.
 */
export const STICK_STRIKES: readonly StickStrike[] = [
  { place: 'open', button: 'light', ways: ['s'], move: 'roundhouse' },
  { place: 'open', button: 'light', ways: ['b'], move: 'backSpin' },
  { place: 'open', button: 'heavy', ways: ['s'], move: 'spinElbow' },
  { place: 'link', button: 'light', ways: ['f'], move: 'kick' },
  { place: 'link', button: 'light', ways: ['b'], move: 'uppercutLink' },
  { place: 'end', button: 'light', ways: ['s'], move: 'whirl' },
  { place: 'end', button: 'heavy', ways: ['s'], move: 'typhoon' },
  { place: 'air', button: 'light', ways: ['f', 'b', 's'], move: 'airHook' },
];
/** [TUNE] What a stick strike on the light button costs: it hits for 13 where a light hits for 6, so it costs between a light (10) and a heavy (22). */
export const STICK_MEDIUM_STAMINA = 18;
export function stickWay(stick: { x: number; z: number } | null, lineYaw: number): StickWay {
  if (!stick || Math.hypot(stick.x, stick.z) <= TARGET.stickDead) return 'n';
  const d = Math.atan2(stick.x, stick.z) - lineYaw, off = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  return off < Math.PI / 4 ? 'f' : off > (3 * Math.PI) / 4 ? 'b' : 's';
}
/** The stick strike for a press, or null: the string book answers. `link` is which press of the string this is, from 1. */
export function stickStrike(button: StrikeInput, way: StickWay, o: { link: number; air: boolean; airborne: boolean; afterDash: boolean }): MoveId | null {
  if (way === 'n' || o.airborne || (o.afterDash && o.link === 1)) return null;
  const place: StickPlace = o.air ? 'air' : o.link >= STRING_MAX ? 'end' : o.link === 1 ? 'open' : 'link';
  return STICK_STRIKES.find((s) => s.place === place && s.button === button && s.ways.includes(way))?.move ?? null;
}
/** Throw it: the string goes on under the same button. */
export function throwStick(book: Pick<StringBook, 'pressMove'>, id: MoveId, button: StrikeInput, now: number): AdventureMove {
  return ADVENTURE_MOVES[book.pressMove(MOVES[id], BUTTON_OF[button], now).id as MoveId];
}

/** Resolve a press through an actor's string book. */
export function pressString(book: { press(btn: StrikeBtn, dir: StickDir, now: number, opts?: MoveOpts): HordeMove },
  input: StrikeInput, dir: StickDir, now: number, opts: MoveOpts): AdventureMove {
  const m = book.press(BUTTON_OF[input], dir, now, opts);
  return ADVENTURE_MOVES[m.id as MoveId];
}
