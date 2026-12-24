// SUPERS (lane/combat-hud, owner 2026-12-17: "For the combat we should have health bars/energy bars. There should also be clips from
// higgsfield to create special moves and special finishers, ultimate attacks.") — the three tiers every fighting mode shares. Pure:
// no Babylon, no DOM. Karate VS's DRAGON (full chi turns HEAVY into the super) is the shape, generalised:
//
//   SPECIAL    costs part of the mode's meter (`cost01`). Asked for with HEAVY and the stick pulled AWAY from the foe — the one
//              heavy press no mode's string book uses on an opener (HordeDynamics: f+Y is the rush, b+B the back spin).
//   FINISHER   only when the foe is low (hp ≤ `finisherHp01` of max) AND staggered (stunned, guard broken, parried, launched,
//              knocked down) and in reach. Costs no meter: the read is the cost. HEAVY asks for it, and it wins over the others.
//   ULTIMATE   a full meter, once per round (once per fight where a mode has no rounds; once per wave in the horde; once per
//              foe in the story and the Battle Royale). HEAVY at a full meter asks for it — Karate VS's DRAGON rule, kept.
//
// Every super runs IN-ENGINE on the player's own body against the real opponent: a camera swing (combat/fightShots' DRAGON cut
// through the cinema rig), a hit-stop, a colour grade, speed lines and the mode's own hit effect (superDirector.ts). An ULTIMATE may
// open with a short avatar-free video stinger (clipStinger.ts, `combat.clipStingers`, ships 0: no clips yet).
//
// NAMES. A name is a court word in a `[PLACEHOLDER]` mark (the owner names moves; docs/STORY-PROPOSALS-2026-12.md §1.12's "court
// words" are the style), or a name the mode already shipped (KEPT_NAMES: DRAGON, CHI BURST, RISING DRAGON FLASH). Nothing from
// another game: validateSupers() holds the IP line's word list and the badge names the hoops benchmark uses.
//
// NUMBERS. Every damage and cost below is a NEW tuned number (flagged in docs/FEEL-PANEL.md "combat-hud" and the lane report). The
// fairness rules are code, not hope: a special is at most SPECIAL_MAX_SHARE of a fighter's health, an ultimate at most
// ULTIMATE_MAX_SHARE (a match never ends on one ultimate from full health), a finisher only finishes (its damage covers its own
// threshold, never more than FINISHER_MAX_SHARE). The bot fight (supers.botfight.test.ts) plays them.

import type { AttackDef } from '../core/FightCore';
import { feel } from '@/lib/feel-panel/feel';

// ── the switches (lib/feel-panel/knobs.ts, group "Combat · bars and supers") ───────────────────────────────────────────────────
/** combat.bars2: 1 = the shared bars (health, energy, guard, the boss bar, the bars over enemies) in every fighting mode's HUD; 0 = each
 *  mode's HUD exactly as before. */
export const COMBAT_BARS2 = 0;
/** combat.ultimates: 1 = the three tiers (special, finisher, ultimate) in every fighting mode; 0 = each mode's own super exactly as before. */
export const COMBAT_ULTIMATES = 0;
/** combat.clipStingers: 1 = an ultimate opens with its video stinger when `public/clips/ultimates/<id>.mp4` exists; 0 = never looked for. */
export const COMBAT_CLIP_STINGERS = 0;

// lane/fight-perf (additive): a PER-MODE gate. The two switches above stay 0 because not every fight holds its phone row with the bars and
// the supers on (docs/FEEL-PANEL.md "fight-perf": Showdown's draws, Karate VS's particles, the horde over at 0 already). A mode whose
// every row held with both on, supers fired (worst frame, both orientations, seed 7), ships them on through its own knob; the others
// read the global switches exactly as before. A reader that names no mode (or a mode with no entry) gets the global switch alone.
/** combat.supersDuel: 1 = the shared bars AND the three tiers in the Duel, whatever the global switches say. */
export const COMBAT_SUPERS_DUEL = 1;
/** combat.supersMixedcombat: 1 = the shared bars AND the three tiers in Mixed Combat, whatever the global switches say. */
export const COMBAT_SUPERS_MIXEDCOMBAT = 1;
// lane/fight-b: the other five, each its own knob, shipped 1 only where its phone row held with a super fired (worst of 3, both ways up)
export const COMBAT_SUPERS_SHOWDOWN = 1;
export const COMBAT_SUPERS_KARATE_VS = 1;
export const COMBAT_SUPERS_KARATE = 1;
export const COMBAT_SUPERS_ADVENTURE = 1;
export const COMBAT_SUPERS_ADVENTURE_BR = 1;   // lane/br-online: 0 -> 1, its row counts six people now and the rest of it held with supers fired (docs/FEEL-PANEL.md "br-online")
export const COMBAT_SUPERS_BY_MODE: Readonly<Partial<Record<SuperMode, number>>> = { duel: COMBAT_SUPERS_DUEL, mixedcombat: COMBAT_SUPERS_MIXEDCOMBAT, showdown: COMBAT_SUPERS_SHOWDOWN, karate_vs: COMBAT_SUPERS_KARATE_VS, karate: COMBAT_SUPERS_KARATE, adventure: COMBAT_SUPERS_ADVENTURE, adventure_br: COMBAT_SUPERS_ADVENTURE_BR };
export const COMBAT_SUPERS_KNOB: Readonly<Partial<Record<SuperMode, string>>> = { duel: 'combat.supersDuel', mixedcombat: 'combat.supersMixedcombat', showdown: 'combat.supersShowdown', karate_vs: 'combat.supersKarateVs', karate: 'combat.supersKarate', adventure: 'combat.supersAdventure', adventure_br: 'combat.supersAdventureBr' };
export const combatSupersModeOn = (mode?: SuperMode): boolean => {
  if (mode === 'duel') return feel('combat.supersDuel', COMBAT_SUPERS_DUEL) >= 0.5;
  if (mode === 'mixedcombat') return feel('combat.supersMixedcombat', COMBAT_SUPERS_MIXEDCOMBAT) >= 0.5;
  if (mode === 'showdown') return feel('combat.supersShowdown', COMBAT_SUPERS_SHOWDOWN) >= 0.5;   // lane/fight-b, to the end
  if (mode === 'karate_vs') return feel('combat.supersKarateVs', COMBAT_SUPERS_KARATE_VS) >= 0.5;
  if (mode === 'karate') return feel('combat.supersKarate', COMBAT_SUPERS_KARATE) >= 0.5;
  if (mode === 'adventure') return feel('combat.supersAdventure', COMBAT_SUPERS_ADVENTURE) >= 0.5;
  if (mode === 'adventure_br') return feel('combat.supersAdventureBr', COMBAT_SUPERS_ADVENTURE_BR) >= 0.5;
  return false;
};

export const combatBars2On = (mode?: SuperMode): boolean => feel('combat.bars2', COMBAT_BARS2) >= 0.5 || combatSupersModeOn(mode);
export const combatUltimatesOn = (mode?: SuperMode): boolean => feel('combat.ultimates', COMBAT_ULTIMATES) >= 0.5 || combatSupersModeOn(mode);
export const combatClipStingersOn = (): boolean => feel('combat.clipStingers', COMBAT_CLIP_STINGERS) >= 0.5;

// ── the tiers ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type SuperTier = 'special' | 'finisher' | 'ultimate';
export const SUPER_TIERS: readonly SuperTier[] = ['special', 'finisher', 'ultimate'];
/** The fighting modes (the Physics Arena is frozen and left out). `adventure` is the story and its sandbox. */
export type SuperMode = 'karate_vs' | 'mixedcombat' | 'duel' | 'showdown' | 'karate' | 'adventure' | 'adventure_br';
export const SUPER_MODES: readonly SuperMode[] = ['karate_vs', 'mixedcombat', 'duel', 'showdown', 'karate', 'adventure', 'adventure_br'];
export type SuperGrade = 'gold' | 'crimson' | 'azure' | 'jade';

/** The fairness caps, as a share of the struck fighter's max health. */
export const SPECIAL_MAX_SHARE = 0.2;
export const ULTIMATE_MAX_SHARE = 0.4;
export const FINISHER_MAX_SHARE = 0.3;
/** The finisher's "low": no finisher reads above this share of health. */
export const FINISHER_MAX_HP01 = 0.3;

export interface SuperDef {
  /** `<mode>.<tier>`; also the stinger's file name (`public/clips/ultimates/<id>.mp4`). */
  id: string;
  mode: SuperMode;
  tier: SuperTier;
  /** `[PLACEHOLDER] <court words>`, or a name the mode already shipped (KEPT_NAMES). */
  name: string;
  /** The mode's own style and element, as the beat dresses it (never a move from another game). */
  style: string;
  /** The grade swing and the speed lines (r,g,b) — the player's colours; the rival's supers swing crimson. */
  grade: SuperGrade;
  rgb: string;
  /** Share of the mode's meter it spends (special: part; ultimate: 1; finisher: 0). */
  cost01: number;
  /** Damage on a 100-health fighter (the duels' scale). The story, the BR and the horde scale it to the foe (superDamageFor). */
  damage: number;
  /** Finisher only: the foe's health share at or under which it reads. */
  finisherHp01?: number;
  /** How far it reaches, metres from body to body. */
  reachM: number;
  /** Ultimate only: may open with the video stinger. */
  stinger?: boolean;
}

const PH = (s: string): string => `[PLACEHOLDER] ${s}`;
/** Super names the modes already shipped (kept as the owner has them). */
export const KEPT_NAMES: ReadonlySet<string> = new Set(['DRAGON', 'CHI BURST', 'RISING DRAGON FLASH']);

// NEW [TUNE] — every damage and cost below (flagged). Duels: 100 health; a heavy is 14 (FightCore), the DRAGON 26, Showdown's ultimate 38.
const DEFS: readonly SuperDef[] = [
  // Karate VS: open-hand karate, gold. The ultimate is the DRAGON exactly as it shipped (SPECIAL_ATTACK, its FORCE licence, its cut).
  { id: 'karate_vs.special', mode: 'karate_vs', tier: 'special', name: PH('Fast Break'), style: 'karate · a dashing palm', grade: 'gold', rgb: '255,214,120', cost01: 0.4, damage: 16, reachM: 2.2 },
  { id: 'karate_vs.finisher', mode: 'karate_vs', tier: 'finisher', name: PH('Buzzer Beater'), style: 'karate · a falling axe kick', grade: 'gold', rgb: '255,236,170', cost01: 0, damage: 25, finisherHp01: 0.25, reachM: 2.2 },
  { id: 'karate_vs.ultimate', mode: 'karate_vs', tier: 'ultimate', name: 'DRAGON', style: 'karate · the full-chi roundhouse', grade: 'gold', rgb: '255,214,120', cost01: 1, damage: 26, reachM: 2.2, stinger: true },
  // Mixed Combat (Ring's Edge): fists or the staff, wood and ember. The DRAGON is its ultimate too (its ring-out tool).
  { id: 'mixedcombat.special', mode: 'mixedcombat', tier: 'special', name: PH('Pick and Roll'), style: 'weapon · a spinning sweep', grade: 'jade', rgb: '232,192,122', cost01: 0.4, damage: 16, reachM: 2.6 },
  { id: 'mixedcombat.finisher', mode: 'mixedcombat', tier: 'finisher', name: PH('Shot Clock'), style: 'weapon · a rising overhead', grade: 'gold', rgb: '255,176,112', cost01: 0, damage: 25, finisherHp01: 0.25, reachM: 2.6 },
  { id: 'mixedcombat.ultimate', mode: 'mixedcombat', tier: 'ultimate', name: 'DRAGON', style: 'weapon · the full-chi roundhouse', grade: 'gold', rgb: '255,214,120', cost01: 1, damage: 26, reachM: 2.2, stinger: true },
  // Duel: the weapon duel, steel. Its rival had the CRITICAL EDGE; the player now has an ultimate of its own.
  { id: 'duel.special', mode: 'duel', tier: 'special', name: PH('Baseline Cut'), style: 'weapon · a low drawing cut', grade: 'azure', rgb: '154,215,255', cost01: 0.4, damage: 16, reachM: 2.6 },
  { id: 'duel.finisher', mode: 'duel', tier: 'finisher', name: PH('Game Point'), style: 'weapon · a guard-splitting thrust', grade: 'azure', rgb: '214,240,255', cost01: 0, damage: 25, finisherHp01: 0.25, reachM: 2.6 },
  { id: 'duel.ultimate', mode: 'duel', tier: 'ultimate', name: PH('Full-Court Press'), style: 'weapon · three blows in one rush', grade: 'azure', rgb: '154,215,255', cost01: 1, damage: 30, reachM: 2.8, stinger: true },
  // Showdown: the arena fighter, violet energy. Its ultimate is the one it shipped (the camera cut, the gate, 38 damage).
  { id: 'showdown.special', mode: 'showdown', tier: 'special', name: PH('Backdoor Cut'), style: 'arena · a blink behind and a palm', grade: 'azure', rgb: '190,160,255', cost01: 0.4, damage: 16, reachM: 2.6 },
  { id: 'showdown.finisher', mode: 'showdown', tier: 'finisher', name: PH('Final Buzzer'), style: 'arena · a spiralling uppercut', grade: 'gold', rgb: '220,200,255', cost01: 0, damage: 25, finisherHp01: 0.25, reachM: 2.6 },
  { id: 'showdown.ultimate', mode: 'showdown', tier: 'ultimate', name: 'RISING DRAGON FLASH', style: 'arena · the full-meter cut', grade: 'gold', rgb: '255,214,120', cost01: 1, damage: 38, reachM: 3.8, stinger: true },
  // Karate (the horde): against waves. The ultimate is the CHI BURST it shipped (once per wave now).
  { id: 'karate.special', mode: 'karate', tier: 'special', name: PH('Crossover'), style: 'horde · a cutting sweep through the front rank', grade: 'gold', rgb: '255,214,120', cost01: 0.4, damage: 16, reachM: 2.6 },
  { id: 'karate.finisher', mode: 'karate', tier: 'finisher', name: PH('And-One'), style: 'horde · a takedown on a staggered pursuer', grade: 'gold', rgb: '255,236,170', cost01: 0, damage: 25, finisherHp01: 0.25, reachM: 2.4 },
  { id: 'karate.ultimate', mode: 'karate', tier: 'ultimate', name: 'CHI BURST', style: 'horde · the full-chi shockwave', grade: 'gold', rgb: '255,214,120', cost01: 1, damage: 40, reachM: 4.6, stinger: true },
  // The story (and its sandbox): the player's element and the partner. Damage on the foe's own health (superDamageFor).
  { id: 'adventure.special', mode: 'adventure', tier: 'special', name: PH('Coast to Coast'), style: 'story · an elemental rush', grade: 'azure', rgb: '154,215,255', cost01: 0.4, damage: 16, reachM: 2.6 },
  { id: 'adventure.finisher', mode: 'adventure', tier: 'finisher', name: PH('Nothing but Net'), style: 'story · a leaping slam on a staggered foe', grade: 'gold', rgb: '255,236,170', cost01: 0, damage: 25, finisherHp01: 0.2, reachM: 2.6 },
  { id: 'adventure.ultimate', mode: 'adventure', tier: 'ultimate', name: PH('Downtown'), style: 'story · you and your partner, an elemental nova', grade: 'gold', rgb: '255,214,120', cost01: 1, damage: 35, reachM: 3.6, stinger: true },
  // The Battle Royale: the story's combat on the BR's normalised fighter, every seat (bots too) under the same rules.
  { id: 'adventure_br.special', mode: 'adventure_br', tier: 'special', name: PH('Fadeaway'), style: 'royale · a stepping-back strike', grade: 'jade', rgb: '158,240,200', cost01: 0.4, damage: 14, reachM: 2.6 },
  { id: 'adventure_br.finisher', mode: 'adventure_br', tier: 'finisher', name: PH('Dagger'), style: 'royale · a takedown on a staggered fighter', grade: 'gold', rgb: '255,236,170', cost01: 0, damage: 22, finisherHp01: 0.2, reachM: 2.6 },
  { id: 'adventure_br.ultimate', mode: 'adventure_br', tier: 'ultimate', name: PH('Lights Out'), style: 'royale · a fused nova', grade: 'jade', rgb: '158,240,200', cost01: 1, damage: 30, reachM: 3.6, stinger: true },
];

export const SUPER_DEFS: readonly SuperDef[] = DEFS;
const BY_MODE = new Map<SuperMode, Record<SuperTier, SuperDef>>();
for (const d of DEFS) {
  const row = BY_MODE.get(d.mode) ?? ({} as Record<SuperTier, SuperDef>);
  row[d.tier] = d;
  BY_MODE.set(d.mode, row);
}
/** A mode's three supers. */
export function supersOf(mode: SuperMode): Readonly<Record<SuperTier, SuperDef>> { return BY_MODE.get(mode)!; }
export function superById(id: string): SuperDef | undefined { return DEFS.find((d) => d.id === id); }

/** What the screen calls a super: the name without its `[PLACEHOLDER]` mark, in capitals (the banner's voice). */
export function superCall(d: SuperDef): string {
  return (d.name.startsWith('[PLACEHOLDER]') ? d.name.slice('[PLACEHOLDER]'.length).trim() : d.name).toUpperCase();
}

// ── the pick ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What a HEAVY press is read against. Every field is the mode's own state at the press. */
export interface SuperAsk {
  /** The stick is pulled away from the foe (HordeDynamics' 'b' against the target line). */
  stickAway: boolean;
  /** The mode's meter, 0..1 (chi / chakra / the story's special). */
  meter01: number;
  /** The foe's health, 0..1 of its max (1 with no foe). */
  foeHp01: number;
  /** The foe is staggered: stunned, guard broken, parried, launched or down. */
  foeStaggered: boolean;
  /** The foe is inside the super's reach (the mode measures; `reachM` is the def's). */
  inReach: boolean;
  /** This fighter's ultimate is already spent this round (or fight, or wave, or on this foe). */
  ultimateUsed: boolean;
  /** The mode's own licence for its ultimate (Karate VS: FORCE, FighterStyle.hasFightMove('dragon')). Default true. */
  ultimateLicensed?: boolean;
}

const FULL = 1 - 1e-6;
/**
 * The super a HEAVY press throws, or null (a plain heavy). Order: the FINISHER (low, staggered, in reach) wins; then a pulled-back stick
 * asks for the SPECIAL (enough meter); then a full meter is the ULTIMATE (once, licensed). The tiers are the mode's (supersOf).
 */
export function pickSuper(mode: SuperMode, ask: SuperAsk): SuperDef | null {
  const s = supersOf(mode);
  const f = s.finisher;
  if (ask.inReach && ask.foeStaggered && ask.foeHp01 > 0 && ask.foeHp01 <= (f.finisherHp01 ?? 0)) return f;
  if (ask.stickAway && ask.meter01 >= s.special.cost01 - 1e-6) return s.special;
  if (ask.meter01 >= FULL && !ask.ultimateUsed && ask.ultimateLicensed !== false) return s.ultimate;
  return null;
}

/** The meter left after a super (on the mode's 0..max scale). A finisher spends nothing; an ultimate empties it. */
export function meterAfter(d: SuperDef, value: number, max: number): number {
  if (d.tier === 'ultimate') return 0;
  return Math.max(0, value - d.cost01 * max);
}

/**
 * The damage a super does to a foe with `foeMaxHp` health, on the mode's scale. The duels fight at 100 health, so their numbers are
 * the table's; the story's monsters, its bosses, the BR's fighters and the horde's pursuers carry their own pools, so the share of a
 * 100-health fighter is applied to theirs — and held under the fairness caps either way.
 */
export function superDamageFor(d: SuperDef, foeMaxHp: number): number {
  const max = Math.max(1, foeMaxHp);
  const share = d.damage / 100;
  const cap = d.tier === 'ultimate' ? ULTIMATE_MAX_SHARE : d.tier === 'special' ? SPECIAL_MAX_SHARE : FINISHER_MAX_SHARE;
  return Math.max(1, Math.round(max * Math.min(share, cap)));
}

/** The duels' swing for a super (FightCore's AttackDef). NEW [TUNE] (flagged): the special's 260 ms startup / 0.7 s stun / 1.8 m knockback /
 *  40 guard chip, and the finisher's 300 ms / 1.2 s / 3.4 m / guard-breaking 100. An ultimate the mode shipped (KEPT_NAMES) is its own
 *  attack unchanged; a new one is that shape with the def's damage and reach. Pure. */
export function superAttack(d: SuperDef, shipped: AttackDef): AttackDef {
  if (d.tier === 'ultimate') return KEPT_NAMES.has(d.name) ? shipped : { ...shipped, id: d.id, label: superCall(d), dmg: d.damage, range: d.reachM, chiGain: 0 };
  const fin = d.tier === 'finisher';
  return {
    ...shipped, id: d.id, label: superCall(d), dmg: d.damage, range: d.reachM, chiGain: 0,
    startupMs: fin ? 300 : 260, stunSec: fin ? 1.2 : 0.7, knockback: fin ? 3.4 : 1.8, guardDmg: fin ? 100 : 40,
  };
}

/**
 * Who has spent their ultimate. One per mode instance; `newRound()` at a round (fight, wave) start. The story and the BR key it per
 * attacker AND foe (`key = attacker + '>' + foe`): once per fight there means once on each foe.
 */
export class UltimateLedger {
  private used = new Set<string>();
  spent(key: string): boolean { return this.used.has(key); }
  spend(key: string): void { this.used.add(key); }
  newRound(): void { this.used.clear(); }
  get count(): number { return this.used.size; }
}

// ── the beat (what superDirector plays; pure numbers here so a test can hold them) ──────────────────────────────────────────────
export interface SuperBeat {
  /** Grade hold, seconds (presentation.grade). */
  gradeSec: number;
  /** Speed lines, ms (presentation.speedLines). */
  linesMs: number;
  /** Hit-stop on the blow, ms (the harness's juice). */
  hitStopMs: number;
  /** Camera shake on the blow. */
  shake: number;
  shakeMs: number;
  /** One negative frame (presentation.impactFrame; rate-limited there). */
  impactFrame: boolean;
  /** The camera swing (the DRAGON cut through the cinema rig). */
  swing: boolean;
}
/** NEW [TUNE]: the three tiers' beats, sized against the shipped DRAGON (grade 0.55 s, lines 560 ms, one negative frame). */
// The hit-stops stay inside the repo's cap (lib/a11y/reducedMotion.ts HITSTOP_MAX_MS 90; the FEL hero cam holds the same line).
export const SUPER_BEAT: Readonly<Record<SuperTier, SuperBeat>> = {
  special: { gradeSec: 0.3, linesMs: 380, hitStopMs: 70, shake: 0.08, shakeMs: 120, impactFrame: false, swing: false },
  finisher: { gradeSec: 0.5, linesMs: 520, hitStopMs: 85, shake: 0.12, shakeMs: 180, impactFrame: true, swing: true },
  ultimate: { gradeSec: 0.7, linesMs: 640, hitStopMs: 90, shake: 0.14, shakeMs: 220, impactFrame: true, swing: true },
};

// ── the lint ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Words that never ship (docs/ADVENTURE-PLAN.md "The IP line (strict)", adventure/combat/content.test.ts's list), and the badge
 *  names of the series the hoops modes are benchmarked against (STORY-PROPOSALS §1.12 avoided them). */
export const FORBIDDEN_SUPER_WORDS = /(kamehameha|rasengan|chidori|hadou?ken|shoryuken|sho-ryu|keyblade|bankai|spirit bomb|bullet time|fatality|brutality|babality|x-ray|super art|critical art|ultra combo|limit break|v-trigger|ankle breaker|posterizer|glass cleaner|clamps|dimer|floor general|hot zone|limitless|unpluckable|interceptor|brick wall|lob city|naruto|sasuke|goku|vegeta|ryu\b|ken masters|scorpion|sub-zero)/i;

/** Authoring lint for the table. Empty = valid. */
export function validateSupers(defs: readonly SuperDef[] = SUPER_DEFS): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const d of defs) {
    if (ids.has(d.id)) errs.push(`${d.id}: duplicate id`);
    ids.add(d.id);
    if (d.id !== `${d.mode}.${d.tier}`) errs.push(`${d.id}: id must be <mode>.<tier>`);
    if (!d.name.startsWith('[PLACEHOLDER] ') && !KEPT_NAMES.has(d.name)) errs.push(`${d.id}: name must be [PLACEHOLDER] until the owner names it, or a shipped name`);
    if (FORBIDDEN_SUPER_WORDS.test(d.name) || FORBIDDEN_SUPER_WORDS.test(d.style)) errs.push(`${d.id}: a word from another game`);
    if (!(d.reachM > 0 && d.reachM <= 6)) errs.push(`${d.id}: reach out of range`);
    const share = d.damage / 100;
    if (d.tier === 'special') {
      if (!(d.cost01 > 0 && d.cost01 < 1)) errs.push(`${d.id}: a special costs part of the meter`);
      if (!(share > 0 && share <= SPECIAL_MAX_SHARE)) errs.push(`${d.id}: special damage over ${SPECIAL_MAX_SHARE * 100}`);
    } else if (d.tier === 'ultimate') {
      if (d.cost01 !== 1) errs.push(`${d.id}: an ultimate needs the full meter`);
      if (!(share > 0 && share <= ULTIMATE_MAX_SHARE)) errs.push(`${d.id}: ultimate damage over ${ULTIMATE_MAX_SHARE * 100} (a match must not end on one ultimate)`);
    } else {
      if (d.cost01 !== 0) errs.push(`${d.id}: a finisher costs no meter`);
      const th = d.finisherHp01 ?? 0;
      if (!(th > 0 && th <= FINISHER_MAX_HP01)) errs.push(`${d.id}: finisher threshold must be in (0, ${FINISHER_MAX_HP01}]`);
      if (!(share >= th && share <= FINISHER_MAX_SHARE)) errs.push(`${d.id}: a finisher's damage covers its threshold and no more than ${FINISHER_MAX_SHARE * 100}`);
    }
  }
  for (const m of SUPER_MODES) for (const t of SUPER_TIERS) if (!defs.some((d) => d.mode === m && d.tier === t)) errs.push(`${m}: no ${t}`);
  return errs;
}
