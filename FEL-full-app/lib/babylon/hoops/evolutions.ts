// EVOLUTIONS — every hoops player has a FORM (an archetype with real strengths and real weaknesses) and an EVOLUTION (a signature power
// that charges from good plays and runs ~24 s). lane/hoops-powers (owner queue "beat the 3v3 streetball benchmark", item 2, 2026-12-08).
//
// The benchmark is a quality bar only: nothing here borrows its names, its powers, its modes or its UI. The names are Final Evolution
// Lab's own (a body that adapts: sharper eyes, faster fibres, a harder shell, a mirrored stance, a linked team).
//
// THE FIVE FORMS AND THEIR EVOLUTIONS (each with the counter the other side can play):
//   MARKSMAN  → APEX SIGHT    his jump-shot green opens wide.            Counter "HAND IN THE EYES": a contest from IN FRONT at 0.45+ shuts it
//                                                                       for that shot (a man beside or behind does not).
//   SLASHER   → FAST TWITCH   quicker feet, his finishes shrug off       Counter "WALL UP": a defender SET in his path (planted, slow) at the
//                             part of the contest.                       gather takes the shrug away; a charge drawn on him ends the evolution.
//   ANCHOR    → TITAN SHELL   a longer reach at the rim: blocks and      Counter "PULL HIM OUT": the shell only holds inside the paint (3.5 m of
//                             contests near the basket, finishes inside. the rim) — shoot over him from outside, or space him away.
//   STOPPER   → MIRROR SKIN   he mirrors his man: a faster slide, a      Counter "MOVE THE BALL": every pass the other side completes peels 5 s
//                             longer poke, a hand on every shot he guards. off it.
//   CONDUCTOR → HIVE LINK     his team-mates shoot better off his passes, Counter "TRAP THE BALL": two men on him (inside 2.2 m) while he holds
//                             and his passes are harder to pick off.     it peel 6 s off; a steal off him ends it.
//   ANY       — a player stripped or blocked while evolved is KNOCKED BACK 6 s.
//
// THE METER. One meter per player, 0–100, filled by his own good plays (a make, a three, a dunk, an assist, a block, a steal, a stop) and a
// share of his team-mates' (35 %). It never drains on a miss: it is earned, never lost. Full, it is READY; the player evolves when he
// chooses (the pad's L3, the keys' V, a tap on the EVO chip). The AI evolves by its tier's habit (`aiWantsEvolve`): ROOKIE late and weak,
// PRO on the right end of the floor, ELITE holds it for a close game.
//
// THE HOT STREAK AND THE OVERDRIVE (decided, not stacked). The hot-streak meter (core/MomentumBus) stays the game's ONE channel for good
// plays, and it is the evolution's ACCELERATOR: a player whose team is hot charges faster (`streakChargeK`: warming × 1.15, hot × 1.3, on
// fire × 1.5). While he is evolved the streak's small shot multiplier (0.94–1.10) is held at 1 (`evoMomentum`): the evolution IS the buff
// then, and it is the one you can see. The 3v3 team overdrive (HoopsKinetic SYNERGY) keeps its own role — the team's speed and turbo — and
// a Fast Twitch body takes the larger of the two speed scales, never their product (`evoSpeed`).
//
// EARNED IN PLAY ONLY. No meter, form or power is sold, granted by a purchase or linked to a store: evolutions.test.ts checks this file
// imports nothing from the wallet, the store or the economy.
//
// Pure: no Babylon, no DOM, no clock. Serialisable for the net (`EvoSquad.toNet` / `fromNet`: the running page is the authority).
import { feel } from '../../feel-panel/feel';
import type { HoopsRatings } from './ratings';

// ── the knobs (group "Hoops · evolutions"; every one NEW) ──────────────────────────────────────────────────────────────────────────
/** 1 = forms and evolutions play in 1v1 and 3v3 (not in a staked, ranked or challenge run); 0 = the game before. Knob `hoops.evoOn`. */
export const EVO_ON = 1;
/** How long an evolution runs (s). Knob `hoops.evoSec`. */
export const EVO_SEC = 24;
/** × every charge (1 = the table below). Knob `hoops.evoChargeK`. */
export const EVO_CHARGE_K = 1;
/** 1 = the AI evolves too (by its tier); 0 = only people do. Knob `hoops.evoAiOn`. */
export const EVO_AI_ON = 1;
/** × each form's rating lean (1 = the table below; 0 = a form changes no rating, only which evolution you carry). Knob `hoops.evoFormK`. */
export const EVO_FORM_K = 1;
/** × every evolution's strength (1 = the table below). Knob `hoops.evoPowerK`. */
export const EVO_POWER_K = 1;

export const evoOn = (): boolean => feel('hoops.evoOn', EVO_ON) >= 0.5;
export const evoAiOn = (): boolean => feel('hoops.evoAiOn', EVO_AI_ON) >= 0.5;
export const evoSec = (): number => Math.max(5, feel('hoops.evoSec', EVO_SEC));
export const evoChargeK = (): number => Math.max(0, feel('hoops.evoChargeK', EVO_CHARGE_K));
export const evoFormK = (): number => Math.max(0, feel('hoops.evoFormK', EVO_FORM_K));
export const evoPowerK = (): number => Math.max(0, feel('hoops.evoPowerK', EVO_POWER_K));
/** × the charge of a team that is RALLY_DOWN or more points behind (1 = no rally, the meter as it is). It shows: the chip says RALLY while
 *  it applies, so it is never a hidden rubber band. Knob `hoops.evoRallyK`. */
export const EVO_RALLY_K = 1;
/** How far behind a team must be for the rally charge. */
export const RALLY_DOWN = 6;
export const evoRallyK = (): number => Math.max(1, feel('hoops.evoRallyK', EVO_RALLY_K));

/** The page's query keys whose run is settled on a score others compare (a stake, an async or link challenge, the ladder, ranked): those
 *  play the game as it shipped — no forms, no evolutions, no rule cards. Live online play (`net`, `party`) keeps them (the running page is
 *  the authority, so both sides play the same game). */
export const EVO_SCORE_SETTLED_PARAMS: readonly string[] = ['arena', 'mp', 'c', 'signature', 'ranked'];
export function scoreSettledRun(search: string | URLSearchParams | null | undefined): boolean {
  const q = typeof search === 'string' || search == null ? new URLSearchParams(search ?? '') : search;
  return EVO_SCORE_SETTLED_PARAMS.some((k) => q.has(k));
}
/** Evolutions in this run? The knob, and not a score-settled run. */
export const evoRun = (search: string | URLSearchParams | null | undefined): boolean => evoOn() && !scoreSettledRun(search);

// ── the forms ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const ARCHETYPE_IDS = ['marksman', 'slasher', 'anchor', 'stopper', 'conductor'] as const;
export type Archetype = (typeof ARCHETYPE_IDS)[number];
export const POWER_IDS = ['apexSight', 'fastTwitch', 'titanShell', 'mirrorSkin', 'hiveLink'] as const;
export type PowerId = (typeof POWER_IDS)[number];

/** How the AI plays a form (it has no ratings): a shooter's hand on jump shots (× the release error: under 1 = steadier), the contest his
 *  finishes take (×), the contest he puts on a shot he guards (+), his top speed (×). Each row is a trade: a strength and a weakness. */
export interface AiForm { jumperMistake: number; finishContestK: number; guardContestAdd: number; speedK: number }

export interface ArchetypeDef {
  id: Archetype;
  name: string;
  /** One line: who he is. */
  tagline: string;
  power: PowerId;
  /** What the form does to the five builder ratings. Each row adds up to 0: a form is a trade, never a free bonus. */
  lean: Readonly<HoopsRatings>;
  strengths: readonly string[];
  weaknesses: readonly string[];
  ai: Readonly<AiForm>;
}

export const ARCHETYPES: Readonly<Record<Archetype, ArchetypeDef>> = {
  marksman: {
    id: 'marksman', name: 'MARKSMAN', tagline: 'Lives behind the arc.', power: 'apexSight',
    lean: { speed: 0, handle: 4, shooting: 16, finishing: -10, defense: -10 },
    strengths: ['Widest jump-shot green', 'Deep range'], weaknesses: ['Soft at the rim', 'Slow feet on defense'],
    ai: { jumperMistake: 0.85, finishContestK: 1.12, guardContestAdd: -0.04, speedK: 1 },
  },
  slasher: {
    id: 'slasher', name: 'SLASHER', tagline: 'Gets to the rim. Every time.', power: 'fastTwitch',
    lean: { speed: 8, handle: 0, shooting: -12, finishing: 14, defense: -10 },
    strengths: ['Fastest first step', 'Finishes through contact'], weaknesses: ['Streaky jumper', 'Gambles on defense'],
    ai: { jumperMistake: 1.1, finishContestK: 0.88, guardContestAdd: -0.03, speedK: 1.03 },
  },
  anchor: {
    id: 'anchor', name: 'ANCHOR', tagline: 'Owns the paint.', power: 'titanShell',
    lean: { speed: -10, handle: -12, shooting: 0, finishing: 8, defense: 14 },
    strengths: ['Longest reach at the rim', 'Strong finisher inside'], weaknesses: ['Slow up the floor', 'Loose handle'],
    ai: { jumperMistake: 1.05, finishContestK: 0.92, guardContestAdd: 0.05, speedK: 0.96 },
  },
  stopper: {
    id: 'stopper', name: 'STOPPER', tagline: 'Takes your best player away.', power: 'mirrorSkin',
    lean: { speed: 6, handle: -12, shooting: -10, finishing: 0, defense: 16 },
    strengths: ['Quickest slide', 'Longest poke'], weaknesses: ['Cold jumper', 'Loose handle'],
    ai: { jumperMistake: 1.05, finishContestK: 1, guardContestAdd: 0.06, speedK: 1.01 },
  },
  conductor: {
    id: 'conductor', name: 'CONDUCTOR', tagline: 'Makes everyone better.', power: 'hiveLink',
    lean: { speed: 4, handle: 16, shooting: 0, finishing: -8, defense: -12 },
    strengths: ['Tightest handle', 'Best reads'], weaknesses: ['Weak finisher', 'Gets beaten on defense'],
    ai: { jumperMistake: 0.95, finishContestK: 1.06, guardContestAdd: -0.05, speedK: 1.01 },
  },
};

export interface PowerDef {
  id: PowerId;
  name: string;
  /** What it does, in a line. */
  does: string;
  /** The counter's name and how to play it. */
  counterName: string;
  counter: string;
  /** Which end of the floor it is for (the AI evolves on that end). */
  side: 'offence' | 'defence' | 'both';
  /** Its colour: the hero's ring, the ball's trail, the HUD chip. */
  color: string;
}

export const POWERS: Readonly<Record<PowerId, PowerDef>> = {
  apexSight: { id: 'apexSight', name: 'APEX SIGHT', does: 'Jump-shot green opens wide', counterName: 'HAND IN THE EYES', counter: 'Contest from in front', side: 'offence', color: '#38bdf8' },
  fastTwitch: { id: 'fastTwitch', name: 'FAST TWITCH', does: 'Quicker feet, finishes through contact', counterName: 'WALL UP', counter: 'Get set in his path, draw the charge', side: 'offence', color: '#f97316' },
  titanShell: { id: 'titanShell', name: 'TITAN SHELL', does: 'Longer reach at the rim', counterName: 'PULL HIM OUT', counter: 'Shoot from outside the paint', side: 'both', color: '#a3e635' },
  mirrorSkin: { id: 'mirrorSkin', name: 'MIRROR SKIN', does: 'Mirrors his man: slide, poke, contest', counterName: 'MOVE THE BALL', counter: 'Every pass peels 5 s off', side: 'defence', color: '#e879f9' },
  hiveLink: { id: 'hiveLink', name: 'HIVE LINK', does: 'Team-mates shoot better off his passes', counterName: 'TRAP THE BALL', counter: 'Two on him, or a steal', side: 'offence', color: '#facc15' },
};

/** A form's lean on an athlete's ratings (× `hoops.evoFormK`), each rating kept inside the builder's 40–90. */
export function formRatings(base: Readonly<HoopsRatings>, arch: Archetype, k: number = evoFormK()): HoopsRatings {
  const lean = ARCHETYPES[arch].lean;
  const out = {} as HoopsRatings;
  for (const id of Object.keys(base) as (keyof HoopsRatings)[]) out[id] = Math.max(40, Math.min(90, Math.round(base[id] + lean[id] * k)));
  return out;
}

/** The form a builder athlete reads as (the screen's suggestion): a big is an ANCHOR; otherwise the strongest of shooting, finishing
 *  (with speed), defence and handle — ties and an all-50 athlete read as the MARKSMAN's neighbour the WING plays today: the SLASHER. */
export function formFromRatings(r: Readonly<HoopsRatings> | null | undefined, position?: string | null): Archetype {
  if (position === 'big') return 'anchor';
  if (!r) return 'slasher';
  const score: [Archetype, number][] = [
    ['marksman', r.shooting], ['slasher', (r.finishing + r.speed) / 2], ['stopper', r.defense], ['conductor', r.handle],
  ];
  const top = Math.max(...score.map((s) => s[1]));
  const all = score.filter((s) => s[1] === top);
  return all.length > 1 ? (all.some((s) => s[0] === 'slasher') ? 'slasher' : all[0][0]) : all[0][0];
}

// ── the evolutions' numbers (each NEW; strength k = the tier's × `hoops.evoPowerK`) ──────────────────────────────────────────────────
export const APEX_GREEN = 0.35;          // the hero's jump-shot green × (1 + this × k); the AI's release error × (1 − this × k)
export const APEX_BLIND_CONTEST = 0.45;  // a contest from in front at this or more shuts Apex Sight for that shot
export const TWITCH_SPEED = 0.08;        // top speed × (1 + this × k)
export const TWITCH_SHRUG = 0.35;        // a finish's contest × (1 − this × k)
export const TWITCH_WALL_M = 1.6, TWITCH_WALL_SET_MPS = 1.0;   // a defender inside this, in front, this slow: WALLED
export const SHELL_REACH_M = 0.25;       // block reach + this × k
export const SHELL_CONTEST = 0.15;       // the contest he puts on a shot inside the paint + this × k
export const SHELL_FINISH = 0.25;        // his own finish inside the paint: contest × (1 − this × k)
export const SHELL_PAINT_M = 3.5;        // the shell holds within this of the rim (planar)
export const MIRROR_SLIDE = 0.1;         // slide × (1 + this × k)
export const MIRROR_POKE = 0.2;          // poke reach × (1 + this × k)
export const MIRROR_CONTEST = 0.15;      // the contest he puts on his man's shot + this × k
export const MIRROR_PASS_DRAIN_SEC = 5;  // each completed pass by the other side peels this off
export const HIVE_GREEN = 0.25;          // a team-mate's shot off his pass: the hero's green × (1 + this × k); the AI's error × (1 − this × k)
export const HIVE_PICK = 0.35;           // his passes' pick-off radius × (1 − this × k)
export const HIVE_TRAP_M = 2.2, HIVE_TRAP_DRAIN_SEC = 6;
export const KNOCKBACK_SEC = 6;          // stripped or blocked while evolved

/** What an evolved body plays with this frame. Every field's neutral value is the game before. */
export interface EvoMods {
  /** × his jump-shot green (the hero's meter) — the AI's release error is ÷ by it (`aiMistake`). */
  greenK: number;
  /** × the contest on his finishes. */
  finishContestK: number;
  /** × his top speed. */
  speedK: number;
  /** × his defensive slide. */
  slideK: number;
  /** × his poke reach. */
  pokeK: number;
  /** + his block reach (m). */
  blockReachAddM: number;
  /** + the contest he puts on the shot of a man he guards (a Mirror Skin anywhere; a Titan Shell inside the paint). */
  guardContestAdd: number;
  /** × a team-mate's green on a shot off his pass. */
  assistGreenK: number;
  /** × his passes' pick-off radius. */
  passPickK: number;
}
export const NO_MODS: Readonly<EvoMods> = Object.freeze({ greenK: 1, finishContestK: 1, speedK: 1, slideK: 1, pokeK: 1, blockReachAddM: 0, guardContestAdd: 0, assistGreenK: 1, passPickK: 1 });

/** An evolution's mods at strength k (0 = none). */
export function powerMods(p: PowerId, k: number): EvoMods {
  const m: EvoMods = { ...NO_MODS };
  if (!(k > 0)) return m;
  switch (p) {
    case 'apexSight': m.greenK = 1 + APEX_GREEN * k; break;
    case 'fastTwitch': m.speedK = 1 + TWITCH_SPEED * k; m.finishContestK = 1 - TWITCH_SHRUG * k; break;
    case 'titanShell': m.blockReachAddM = SHELL_REACH_M * k; m.guardContestAdd = SHELL_CONTEST * k; m.finishContestK = 1 - SHELL_FINISH * k; break;
    case 'mirrorSkin': m.slideK = 1 + MIRROR_SLIDE * k; m.pokeK = 1 + MIRROR_POKE * k; m.guardContestAdd = MIRROR_CONTEST * k; break;
    case 'hiveLink': m.assistGreenK = 1 + HIVE_GREEN * k; m.passPickK = 1 - HIVE_PICK * k; break;
  }
  return m;
}

// ── the counters (pure reads; the mode passes plain numbers) ─────────────────────────────────────────────────────────────────────
/** APEX SIGHT: a man IN FRONT (cos ≥ 0.5 against the line to the rim) contesting at 0.45 or more blinds it for this shot. */
export const apexBlinded = (contest: number, frontCos: number): boolean => contest >= APEX_BLIND_CONTEST && frontCos >= 0.5;
/** FAST TWITCH: a defender set in his path — inside 1.6 m, in front (cos ≥ 0.5), moving under 1 m/s — walls the finish. */
export const twitchWalled = (defDist: number, frontCos: number, defSpeed: number): boolean => defDist <= TWITCH_WALL_M && frontCos >= 0.5 && defSpeed <= TWITCH_WALL_SET_MPS;
/** TITAN SHELL: it holds only inside the paint (the shell's body within 3.5 m of the rim, planar). */
export const shellHolds = (distToRimM: number): boolean => distToRimM <= SHELL_PAINT_M;
/** HIVE LINK: two of the other side inside 2.2 m of him while he holds the ball is a trap. */
export const hiveTrapped = (defenderDists: readonly number[]): boolean => defenderDists.filter((d) => d <= HIVE_TRAP_M).length >= 2;

/** The streak's shot multiplier while evolved: held at 1 (the evolution is the buff then); as before otherwise. */
export const evoMomentum = (mult: number, evolved: boolean): number => (evolved ? 1 : mult);
/** A Fast Twitch body under the team overdrive takes the larger speed scale, never the product. */
export const evoSpeed = (evoK: number, otherK: number): number => (evoK > 1 ? Math.max(evoK, otherK) : evoK * otherK);
/** The AI's release error on a jump shot under a green factor (APEX SIGHT, HIVE LINK): × 1 / greenK (a wider green = a steadier hand). */
export const aiMistake = (mistake: number, greenK: number): number => mistake / Math.max(0.5, greenK);

// ── the meter ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type ChargeKind = 'make' | 'three' | 'dunk' | 'assist' | 'block' | 'steal' | 'stop' | 'charge';
/** Charge per play (the meter is 100). A three and a dunk are worth more than a make; a block or a steal most of all. */
export const CHARGE: Readonly<Record<ChargeKind, number>> = { make: 12, three: 18, dunk: 18, assist: 14, block: 22, steal: 20, stop: 6, charge: 22 };
/** A team-mate's play fills this share of yours. */
export const TEAM_SHARE = 0.35;
export const METER_FULL = 100;

export type EvoTier = 'hero' | 'rookie' | 'pro' | 'elite';
/** The AI by tier: how fast it charges and how strong its evolution is (ROOKIE stays gentle). A person ('hero') is 1 and 1. */
export const TIER_EVO: Readonly<Record<EvoTier, { rate: number; k: number }>> = {
  hero: { rate: 1, k: 1 }, rookie: { rate: 0.6, k: 0.5 }, pro: { rate: 0.85, k: 0.8 }, elite: { rate: 1, k: 1 },
};

/** The hot streak's accelerator on the meter (MomentumBus tiers). */
export function streakChargeK(tier: 'cold' | 'warming' | 'hot' | 'on_fire' | string): number {
  return tier === 'on_fire' ? 1.5 : tier === 'hot' ? 1.3 : tier === 'warming' ? 1.15 : 1;
}

export interface EvoMember { id: string; team: 0 | 1; arch: Archetype; tier: EvoTier; human?: boolean }
export interface EvoSlot extends EvoMember { meter: number; left: number; fired: number; heldFullSec: number; secOn: number }
export interface EvoEvent { kind: 'ready' | 'evolve' | 'end' | 'counter'; id: string; power: PowerId; counter?: string; sec?: number }

/** One game's meters and evolutions. The running page owns it; `toNet` / `fromNet` carry it to the others. */
export class EvoSquad {
  readonly slots: EvoSlot[];
  /** × every charge this game (a rule card's). */
  chargeK = 1;
  /** How many points each team is behind (the page sets it from the score: `setScore`); a team RALLY_DOWN behind charges × evoRallyK. */
  private behind: [number, number] = [0, 0];
  /** Events since the last `drain()` (the HUD's banners, the probes' counts). */
  private events: EvoEvent[] = [];
  constructor(members: readonly EvoMember[], opts: { startFull?: boolean } = {}) {
    this.slots = members.map((m) => ({ ...m, meter: opts.startFull ? METER_FULL : 0, left: 0, fired: 0, heldFullSec: 0, secOn: 0 }));
  }
  /** The score as it stands, [team 0, team 1] (the rally charge reads it). */
  setScore(score: readonly [number, number]): void { this.behind = [Math.max(0, score[1] - score[0]), Math.max(0, score[0] - score[1])]; }
  /** Team `team` charges at the rally rate now (the chip says RALLY). */
  rallying(team: 0 | 1): boolean { return evoRallyK() > 1 && this.behind[team] >= RALLY_DOWN; }
  slot(id: string): EvoSlot | undefined { return this.slots.find((s) => s.id === id); }
  powerOf(id: string): PowerId | null { const s = this.slot(id); return s ? ARCHETYPES[s.arch].power : null; }
  active(id: string): boolean { return (this.slot(id)?.left ?? 0) > 0; }
  ready(id: string): boolean { const s = this.slot(id); return !!s && s.left === 0 && s.meter >= METER_FULL; }
  /** The strength an evolved member plays at (his tier's × the knob); 0 when he is not evolved. */
  strength(id: string): number { const s = this.slot(id); return s && s.left > 0 ? TIER_EVO[s.tier].k * evoPowerK() : 0; }
  mods(id: string): EvoMods { const s = this.slot(id); return s && s.left > 0 ? powerMods(ARCHETYPES[s.arch].power, this.strength(id)) : { ...NO_MODS }; }
  /** The active evolutions of one team (for a counter that reads the other side's). */
  activeOf(team: 0 | 1, power?: PowerId): EvoSlot[] { return this.slots.filter((s) => s.team === team && s.left > 0 && (!power || ARCHETYPES[s.arch].power === power)); }

  /** A play by `id`: his meter fills by the play's charge (× his tier's rate, the game's and the streak's), his team-mates' by a share.
   *  Nothing fills while a member is evolved (his own meter starts from 0 when it ends). Returns the members that just became READY. */
  charge(id: string, kind: ChargeKind, streakK = 1): string[] {
    const who = this.slot(id);
    if (!who) return [];
    const base = CHARGE[kind] * evoChargeK() * this.chargeK * Math.max(0, streakK) * (this.rallying(who.team) ? evoRallyK() : 1);
    const now: string[] = [];
    for (const s of this.slots) {
      if (s.team !== who.team || s.left > 0) continue;
      const before = s.meter;
      s.meter = Math.min(METER_FULL, s.meter + base * (s === who ? 1 : TEAM_SHARE) * TIER_EVO[s.tier].rate);
      if (before < METER_FULL && s.meter >= METER_FULL) { now.push(s.id); this.events.push({ kind: 'ready', id: s.id, power: ARCHETYPES[s.arch].power }); }
    }
    return now;
  }
  /** Evolve now (only from a full meter). */
  activate(id: string): boolean {
    const s = this.slot(id);
    if (!s || s.left > 0 || s.meter < METER_FULL) return false;
    s.meter = 0; s.left = evoSec(); s.fired++; s.heldFullSec = 0;
    this.events.push({ kind: 'evolve', id, power: ARCHETYPES[s.arch].power, sec: s.left });
    return true;
  }
  /** A counter landed: `sec` off his evolution (Infinity ends it). */
  peel(id: string, sec: number, counter: string): void {
    const s = this.slot(id);
    if (!s || s.left <= 0) return;
    s.left = Math.max(0, s.left - sec);
    this.events.push({ kind: 'counter', id, power: ARCHETYPES[s.arch].power, counter, sec });
    if (s.left === 0) this.events.push({ kind: 'end', id, power: ARCHETYPES[s.arch].power });
  }
  /** The other side completed a pass: every evolved MIRROR SKIN on the defending team loses MIRROR_PASS_DRAIN_SEC. */
  passCompleted(offenceTeam: 0 | 1): void {
    for (const s of this.activeOf(offenceTeam === 0 ? 1 : 0, 'mirrorSkin')) this.peel(s.id, MIRROR_PASS_DRAIN_SEC, POWERS.mirrorSkin.counterName);
  }
  tick(dt: number): void {
    for (const s of this.slots) {
      if (s.left > 0) {
        s.secOn += Math.min(dt, s.left);
        s.left = Math.max(0, s.left - dt);
        if (s.left === 0) this.events.push({ kind: 'end', id: s.id, power: ARCHETYPES[s.arch].power });
      } else if (s.meter >= METER_FULL) s.heldFullSec += dt;
    }
  }
  /** The events since the last call. */
  drain(): EvoEvent[] { const e = this.events; this.events = []; return e; }

  /** The wire form: `id:arch:meter:left:fired` joined by `|` (meter and seconds to one decimal). Rides the HUD stream (`evo`). */
  toNet(): string {
    return this.slots.map((s) => `${s.id}:${s.arch}:${s.meter.toFixed(0)}:${s.left.toFixed(1)}:${s.fired}`).join('|');
  }
  /** Read a running page's `toNet` (a drawing page shows it; it never simulates from it). */
  static fromNet(wire: string): Array<{ id: string; arch: Archetype; meter: number; left: number; fired: number }> {
    if (typeof wire !== 'string' || !wire) return [];
    const out: Array<{ id: string; arch: Archetype; meter: number; left: number; fired: number }> = [];
    for (const part of wire.split('|')) {
      const [id, arch, meter, left, fired] = part.split(':');
      if (!id || !(ARCHETYPE_IDS as readonly string[]).includes(arch)) continue;
      out.push({ id, arch: arch as Archetype, meter: Number(meter) || 0, left: Number(left) || 0, fired: Number(fired) || 0 });
    }
    return out;
  }
}

// ── the AI's habit ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface AiEvoRead {
  /** His team has the ball (a possession is starting or running). */
  offence: boolean;
  /** His team's score minus theirs. */
  margin: number;
  /** The fewest points either team needs to win. */
  toWin: number;
  /** How long his meter has sat full (s). */
  heldSec: number;
  /** A fresh 0–1 roll. */
  roll: number;
}
/** Does an AI member with a READY meter evolve now? ROOKIE: once it has sat full a while, any time (gentle and late). PRO: on the end of
 *  the floor his evolution is for. ELITE: on that end, and holds it for a close game or the end of one (or when it has sat 25 s). */
export function aiWantsEvolve(tier: EvoTier, power: PowerId, r: AiEvoRead): boolean {
  if (tier === 'hero') return false;
  const side = POWERS[power].side;
  const rightEnd = side === 'both' || (side === 'offence') === r.offence;
  if (tier === 'rookie') return r.heldSec >= 6 && r.roll < 0.02;
  if (tier === 'pro') return rightEnd && (r.heldSec >= 1.5 || r.roll < 0.05);
  const clutch = Math.abs(r.margin) <= 4 || r.toWin <= 6 || r.margin <= -6;
  return rightEnd && (clutch || r.heldSec >= 25);
}

/** A seeded lineup of forms for an AI team of `n` (no two the same on a team, so every team has a shooter, a finisher or a big…). */
export function aiForms(seed: number, n: number): Archetype[] {
  const ids = [...ARCHETYPE_IDS];
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, n);
}

/** The HUD's one line for a member: `FORM · POWER` and its state. */
export function evoLine(arch: Archetype, meter: number, left: number): string {
  const p = POWERS[ARCHETYPES[arch].power];
  if (left > 0) return `${p.name} ${Math.ceil(left)}s`;
  if (meter >= METER_FULL) return `${p.name} READY`;
  return `${p.name} ${Math.floor(meter)}%`;
}
