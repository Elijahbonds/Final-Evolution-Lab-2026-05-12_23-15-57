// BOARD STYLE (boards-fun, 2026-12-21; owner: "For the board sports we need way more and way better tricks, it needs to be more
// fun"). One set of rules for skate, snow and surf, on top of the combo each board already has:
//
//   · THE TRICK BOOK — the first time a trick lands in a run it pays more and reads NEW. A run is a hunt through the list, not
//     the best trick thrown twenty times (the repeat decay already taxes that; this pays the opposite).
//   · THE SPECIAL METER — clean landings fill it, new tricks fastest; a bail empties it; standing about lets it fade. Full, it is
//     lit for a while: every trick pays more, and the SPECIAL rungs of core/boardTrickUps open (a 900, a quad kickflip).
//   · THE MIXED LINE — spins, flips, grabs, rails and ground moves are five families. Each new family in the one chain pays the
//     landings after it a little more, so a line that mixes them beats one that does not.
//
// Pure: no Babylon, no DOM. Knob boards.styleV1, 0 = none of it (every multiplier 1, the meter at 0, no SPECIAL rung).

import { feel } from '@/lib/feel-panel/feel';
import { TRICKS_BY_DISCIPLINE, type BoardDiscipline, type BoardTrick } from './BoardTricks';
import { upgradesOf } from './boardTrickUps';

export const BOARD_STYLE_V1 = 1;   //TUNE(elijah)
export const styleOn = (): boolean => feel('boards.styleV1', BOARD_STYLE_V1) >= 0.5;

/** Every number here is new and unfelt. [TUNE] */
export const STYLE = {
  /** A trick's first landing of the run pays this much more. */
  firstBonus: 0.5,
  /** The meter a clean landing adds: this, plus `fillPerDifficulty` for each point of the trick's difficulty (to 5). */
  fillBase: 0.08, fillPerDifficulty: 0.02,
  /** A trick already in the book fills this share; a sketchy landing this share of that. */
  fillRepeat: 0.4, fillSketchy: 0.5,
  /** Idle this long (s) and the meter fades by `fadePerSec`. */
  idleSec: 5, fadePerSec: 0.06,
  /** Lit: how long (s), what every trick pays, and what a clean landing gives back (s, never past the full time). */
  specialSec: 12, specialMult: 1.5, specialExtendSec: 1.5,
  /** Each family past the first in the open chain. */
  familyStep: 0.1, familyMax: 0.3,
} as const;

/** The most ANY landing can be multiplied by, however often it is thrown (lit, in a fully mixed line), and the most a trick's
 *  one first landing of the run can be: the server's ceilings read both (lib/arena-score-integrity). */
export const STYLE_EVERY_MULT = STYLE.specialMult * (1 + STYLE.familyMax);
export const STYLE_MAX_MULT = (1 + STYLE.firstBonus) * STYLE_EVERY_MULT;

export type StyleFamily = 'spin' | 'flip' | 'grab' | 'rail' | 'ground';
export type StyleGrade = 'clean' | 'sketchy';

/** The families a trick belongs to (a 540 melon is a spin and a grab). */
export function familiesOf(t: Pick<BoardTrick, 'kind' | 'spinDeg' | 'flipDeg' | 'grab'>): StyleFamily[] {
  if (t.kind === 'grind') return ['rail'];
  if (t.kind !== 'air') return ['ground'];
  const f: StyleFamily[] = [];
  if (t.spinDeg !== 0) f.push('spin');
  if (t.flipDeg !== 0) f.push('flip');
  if (t.grab !== 'none') f.push('grab');
  return f;
}

const BOOK = new Map<string, Map<string, BoardTrick>>();
/** A board's trick by the name on its banner (the table and every rung). */
export function trickByLabel(d: BoardDiscipline, label: string): BoardTrick | null {
  let m = BOOK.get(d);
  if (!m) { m = new Map([...TRICKS_BY_DISCIPLINE[d], ...upgradesOf(d)].map((t) => [t.label, t])); BOOK.set(d, m); }
  return m.get(label) ?? null;
}
/** How many tricks a board's book holds (the card's "12 of 44"). */
export const bookSize = (d: BoardDiscipline): number => TRICKS_BY_DISCIPLINE[d].length + upgradesOf(d).length;

export interface StyleLanding {
  /** What the landing's points are multiplied by. */
  mult: number;
  /** The words for the banner, in order: NEW, SPECIAL, MIXED. */
  tags: string[];
  isNew: boolean;
  /** This landing lit the meter. */
  litNow: boolean;
}
const PLAIN: StyleLanding = Object.freeze({ mult: 1, tags: [], isNew: false, litNow: false }) as StyleLanding;

/** What a trick no table names is taken for (boardCore's five: OLLIE, 360, GRAB…). */
export interface StyleFallback { families: StyleFamily[]; difficulty: number }

export class BoardStyle {
  private seen = new Set<string>();
  private fams = new Set<StyleFamily>();
  private meter = 0;
  private litLeft = 0;
  private idle = 0;
  /** How many times the meter was lit this run, and the tricks landed while it was. */
  specials = 0; specialLandings = 0;

  constructor(readonly discipline: BoardDiscipline) {}

  get lit(): boolean { return this.litLeft > 0 && styleOn(); }
  /** 0..1: the meter filling, or the lit time left. */
  get special01(): number { return !styleOn() ? 0 : this.litLeft > 0 ? this.litLeft / STYLE.specialSec : this.meter; }
  /** Distinct tricks landed this run, of `total`. */
  get found(): number { return this.seen.size; }
  get total(): number { return bookSize(this.discipline); }
  /** What the HUD shows (components/games/board-babylon). */
  get hud(): { special: number; specialLit: boolean } { return { special: Math.round(this.special01 * 100), specialLit: this.lit }; }

  tick(dt: number): void {
    if (!styleOn() || !(dt > 0)) return;
    if (this.litLeft > 0) { this.litLeft = Math.max(0, this.litLeft - dt); if (this.litLeft === 0) this.meter = 0; return; }
    this.idle += dt;
    if (this.idle > STYLE.idleSec) this.meter = Math.max(0, this.meter - STYLE.fadePerSec * dt);
  }

  /** A rail or a ground move joined the open chain (it has no landing of its own to grade). */
  touch(f: StyleFamily): void { if (styleOn()) { this.fams.add(f); this.idle = 0; } }

  /** A trick landed: what it is multiplied by, and what the banner says. */
  land(label: string, grade: StyleGrade, fallback?: StyleFallback): StyleLanding {
    if (!styleOn()) return PLAIN;
    const t = trickByLabel(this.discipline, label);
    const families = t ? familiesOf(t) : fallback?.families ?? [];
    const difficulty = t ? t.difficulty : fallback?.difficulty ?? 1;
    const isNew = !this.seen.has(label);
    this.seen.add(label);
    for (const f of families) this.fams.add(f);
    this.idle = 0;
    const wasLit = this.litLeft > 0;
    const mixed = Math.min(STYLE.familyMax, STYLE.familyStep * Math.max(0, this.fams.size - 1));
    const mult = (isNew ? 1 + STYLE.firstBonus : 1) * (wasLit ? STYLE.specialMult : 1) * (1 + mixed);
    let litNow = false;
    if (wasLit) {
      this.specialLandings++;
      if (grade === 'clean') this.litLeft = Math.min(STYLE.specialSec, this.litLeft + STYLE.specialExtendSec);
    } else {
      const fill = (STYLE.fillBase + STYLE.fillPerDifficulty * Math.min(5, difficulty)) * (isNew ? 1 : STYLE.fillRepeat) * (grade === 'sketchy' ? STYLE.fillSketchy : 1);
      this.meter = Math.min(1, this.meter + fill);
      if (this.meter >= 1) { this.litLeft = STYLE.specialSec; this.specials++; litNow = true; }
    }
    const tags: string[] = [];
    if (isNew) tags.push('NEW');
    if (wasLit) tags.push('SPECIAL');
    if (mixed > 0) tags.push(`MIXED +${Math.round(mixed * 100)}%`);
    if (litNow) tags.push('SPECIAL READY');
    return { mult, tags, isNew, litNow };
  }

  /** The chain banked: the next one starts its families again. */
  chainEnd(): void { this.fams.clear(); }
  /** A bail: the chain's families, the meter and a lit SPECIAL all go. */
  bail(): void { this.fams.clear(); this.meter = 0; this.litLeft = 0; this.idle = 0; }
}
