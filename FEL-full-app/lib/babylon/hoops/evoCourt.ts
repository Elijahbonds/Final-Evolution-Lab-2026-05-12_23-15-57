// EVO COURT — the evolutions and the rule card as a hoops mode plays them (lane/hoops-powers). The 1v1 and the 3v3 each keep ONE of these
// per run and call it from a handful of lines (every call returns the game before — 1, 0, the same number — when the run has no
// evolutions or no card), so the mode files carry hook lines, not rules. The rules themselves are evolutions.ts and ruleCards.ts.
//
// Bodies are named the way the net's cast is: 'me', 'mate0', 'mate1', 'foe0', 'foe1', 'foe2' (3v3) / 'me', 'foe' (1v1). Team 0 is mine.
//
// What it puts on the HUD (all strings / numbers, so they ride the net HUD stream as they are; lib/net/perspective swaps evoUs / evoThem for
// an opponent's page and keeps evoMe* on the running page):
//   evoMe       the hero's line ('APEX SIGHT 40%' / 'APEX SIGHT READY' / 'APEX SIGHT 18s'), evoMeK (0–100 meter, or the share left while on),
//               evoMeOn (evolved), evoMeReady, evoMeForm ('MARKSMAN'), evoMeColor, evoMeRally (his team charges at the rally rate)
//   evoUs       my team-mates, evoThem the rivals: 'FORM|POWER|meter|left' joined by ';'
//   evo         the whole squad's wire form (EvoSquad.toNet) — a drawing page shows its own seat from it
//   ruleCard    the card's id ('' = none): every page shows the card the running page dealt
import type { Tier } from '../core/Difficulty';
import {
  ARCHETYPES, ARCHETYPE_IDS, EvoSquad, HIVE_TRAP_DRAIN_SEC, KNOCKBACK_SEC, METER_FULL, POWERS, aiForms, aiMistake as evoAiMistake, aiWantsEvolve,
  apexBlinded, evoAiOn, evoFormK, evoRun, evoSec, formFromRatings, formRatings, hiveTrapped, powerMods, shellHolds, streakChargeK, twitchWalled,
  type AiForm, type Archetype, type ChargeKind, type EvoEvent, type EvoMember, type EvoSlot, type EvoTier, type PowerId,
} from './evolutions';
import { cardPointsFor, cardTarget, deckFor, ruleCardFor, ruleCardsRun, runSeed, seedOf, type RuleCard } from './ruleCards';
import { cupGameOf } from '../../hoops/lastFormStore';
import type { PbpPowerEvent } from '../audio/pbp/PlayByPlay';   // the booth's typed hook (lane/hoops-sound)   // the Last Form Standing bracket: a round's game deals that round's card
import { NEUTRAL_ATHLETE, tuningFor, type HoopsRatings } from './ratings';
import type { RatedRun } from './ratedPlay';

// ── the player's form pick (the READY screen; remembered on this device) ───────────────────────────────────────────────────────
export const FORM_KEY = 'fel.hoops.form';
export function readFormPick(): Archetype | null {
  try { const v = typeof localStorage !== 'undefined' ? localStorage.getItem(FORM_KEY) : null; return (ARCHETYPE_IDS as readonly string[]).includes(v ?? '') ? (v as Archetype) : null; } catch { return null; }
}
export function writeFormPick(a: Archetype): void { try { localStorage.setItem(FORM_KEY, a); } catch { /* the default stands */ } }

export interface EvoCourtSpec {
  mode: '1v1' | '3v3';
  /** The opponent pick (the rivals evolve by it). My AI team-mates evolve as PRO (assumption: they are not the opponent pick). */
  tier: Tier;
  /** The page's query (?seed=, ?net=, the score-settled keys). */
  search: string;
  /** The hero's form: the READY pick, else the builder athlete's (formFromRatings), else the Slasher. */
  heroForm?: Archetype | null;
  heroRatings?: Readonly<HoopsRatings> | null;
  heroPosition?: string | null;
  /** The player's rule-card setting (READY screen). */
  cardsPicked?: boolean;
  /** For a test / a rig: the seed (else ruleCards.runSeed). */
  seed?: number;
  /** The bracket round (lane/hoops-online's bracket hook): the same seed deals a new card each round (ruleCards.ruleCardFor); else
   *  the page's `?round=`; 0 = a single game. */
  round?: number;
}

const IDS = { '1v1': { mine: ['me'], theirs: ['foe'] }, '3v3': { mine: ['me', 'mate0', 'mate1'], theirs: ['foe0', 'foe1', 'foe2'] } } as const;
const mateTier: EvoTier = 'pro';
/** The offline bracket's game on this page: the cup's seed and the match's round (null: not a bracket game, or no storage). */
function bracketGame(search: string): { seed: number; round: number } | null {
  try { const g = typeof window !== 'undefined' ? cupGameOf(search) : null; return g ? { seed: seedOf(`cup:${g.cup.id}`), round: g.cup.matches[g.index].round } : null; } catch { return null; }
}
/** `?round=` — a bracket's round on the game's link (0 when absent). */
const roundOf = (search: string): number => { const n = Number(new URLSearchParams(search).get('round')); return Number.isInteger(n) && n > 0 ? n : 0; };

export interface EvoFrameRead {
  /** The team with the ball (null: nobody — a dead ball). */
  offTeam: 0 | 1 | null;
  /** [mine, theirs]. */
  score: [number, number];
  target: number;
  /** The ball carrier's id and the other side's distances to him (Hive Link's trap), when someone holds it. */
  carrier?: { id: string; defenderDists: number[] } | null;
  roll: () => number;
  /** The hot streak's tier (MomentumBus): it speeds MY team's charge. */
  streakTier?: string;
}

export class EvoCourt {
  readonly squad: EvoSquad | null;
  readonly card: RuleCard | null;
  readonly seed: number;
  /** The bracket round the card was dealt for (0: a single game). */
  readonly round: number;
  readonly heroForm: Archetype;
  private readonly mode: '1v1' | '3v3';
  private streak = 'cold';
  private hudMemo = '';

  constructor(spec: EvoCourtSpec) {
    this.mode = spec.mode;
    // THE BRACKET (Last Form Standing, `?cup=&m=`): the cup's own seed and the game's round, so a cup deals the same card for a round
    // on every replay and each round its own; else the link's ?round=, else a single game's seed (?seed=, ?net=, a fresh one)
    const cup = spec.seed === undefined && spec.round === undefined ? bracketGame(spec.search) : null;
    this.seed = spec.seed ?? (cup ? cup.seed : runSeed(spec.search));
    this.round = spec.round ?? (cup ? cup.round : roundOf(spec.search));
    const evo = evoRun(spec.search);
    this.card = ruleCardsRun(spec.search, spec.cardsPicked ?? true) ? ruleCardFor(this.seed, this.round, deckFor(evo)) : null;
    this.heroForm = spec.heroForm ?? formFromRatings(spec.heroRatings ?? null, spec.heroPosition ?? null);
    if (!evo) { this.squad = null; return; }
    const ids = IDS[spec.mode];
    const mates = aiForms(this.seed + 1, 5).filter((a) => a !== this.heroForm).slice(0, ids.mine.length - 1);
    const foes = aiForms(this.seed + 2, ids.theirs.length);
    const members: EvoMember[] = [
      { id: 'me', team: 0, arch: this.heroForm, tier: 'hero', human: true },
      ...ids.mine.slice(1).map((id, i) => ({ id, team: 0 as const, arch: mates[i], tier: mateTier })),
      ...ids.theirs.map((id, i) => ({ id, team: 1 as const, arch: foes[i], tier: spec.tier as EvoTier })),
    ];
    this.squad = new EvoSquad(members, { startFull: !!this.card?.startFull });
    this.squad.chargeK = this.card?.chargeK ?? 1;
  }
  /** An AI body's form trade (× hoops.evoFormK; a person's form is in his ratings, so none here). */
  private aiForm(s: EvoSlot | undefined): AiForm {
    if (!s || s.human) return { jumperMistake: 1, finishContestK: 1, guardContestAdd: 0, speedK: 1 };
    const f = ARCHETYPES[s.arch].ai, k = evoFormK();
    return { jumperMistake: 1 + (f.jumperMistake - 1) * k, finishContestK: 1 + (f.finishContestK - 1) * k, guardContestAdd: f.guardContestAdd * k, speedK: 1 + (f.speedK - 1) * k };
  }
  /** A court with nothing on (a test's control, a mode before its run starts). */
  static off(mode: '1v1' | '3v3' = '3v3'): EvoCourt { return new EvoCourt({ mode, tier: 'pro', search: '?arena=off', seed: 1 }); }

  get on(): boolean { return !!this.squad; }
  teamOf(id: string): 0 | 1 { return (IDS[this.mode].mine as readonly string[]).includes(id) ? 0 : 1; }
  formOf(id: string): Archetype | null { return this.squad?.slot(id)?.arch ?? null; }
  active(id: string): boolean { return !!this.squad?.active(id); }
  private power(id: string): PowerId | null { return this.squad && this.squad.active(id) ? this.squad.powerOf(id) : null; }
  private k(id: string): number { return this.squad?.strength(id) ?? 0; }
  /** The colour of an evolved body (its ring, the ball's trail on its shot); null when he is not evolved. */
  colorOf(id: string): string | null { const p = this.power(id); return p ? POWERS[p].color : null; }

  // ── the reads (the game before when off) ──────────────────────────────────────────────────────────────────────────────────────
  /** × the HERO's (or a person's) jump-shot green: Apex Sight unless a man in front blinds it; Hive Link when the pass came from an
   *  evolved Conductor. `blinded` = the counter landed (say so). */
  greenK(id: string, contest: number, frontCos: number, assistedBy: string | null = null): { k: number; blinded: boolean } {
    let k = 1, blinded = false;
    if (this.power(id) === 'apexSight') { if (apexBlinded(contest, frontCos)) blinded = true; else k *= powerMods('apexSight', this.k(id)).greenK; }
    if (assistedBy && this.power(assistedBy) === 'hiveLink' && this.teamOf(assistedBy) === this.teamOf(id)) k *= powerMods('hiveLink', this.k(assistedBy)).assistGreenK;
    return { k, blinded };
  }
  /** × the contest on a FINISH by `id`: his form (the AI's trade; a person's form is in his ratings), Fast Twitch unless walled, Titan
   *  Shell inside the paint. */
  finishK(id: string, distToRimM: number, wall: { dist: number; frontCos: number; speed: number } | null): { k: number; walled: boolean } {
    if (!this.squad) return { k: 1, walled: false };
    let k = 1, walled = false;
    k *= this.aiForm(this.squad.slot(id)).finishContestK;
    const p = this.power(id);
    if (p === 'fastTwitch') { if (wall && twitchWalled(wall.dist, wall.frontCos, wall.speed)) walled = true; else k *= powerMods('fastTwitch', this.k(id)).finishContestK; }
    if (p === 'titanShell' && shellHolds(distToRimM)) k *= powerMods('titanShell', this.k(id)).finishContestK;
    return { k, walled };
  }
  /** An AI shooter's release error on a jump shot: his form's hand, Apex Sight (unless blinded), Hive Link off an evolved Conductor's pass. */
  aiMistake(id: string, mistake: number, contest: number, frontCos: number, assistedBy: string | null = null): { m: number; blinded: boolean } {
    if (!this.squad) return { m: mistake, blinded: false };
    let m = mistake * this.aiForm(this.squad.slot(id)).jumperMistake;
    const g = this.greenK(id, contest, frontCos, assistedBy);
    m = evoAiMistake(m, g.k);
    return { m, blinded: g.blinded };
  }
  /** × top speed (Fast Twitch; an AI body's form). Combine with another speed scale through evolutions.evoSpeed. */
  speedK(id: string): number {
    if (!this.squad) return 1;
    return this.aiForm(this.squad.slot(id)).speedK * (this.power(id) === 'fastTwitch' ? powerMods('fastTwitch', this.k(id)).speedK : 1);
  }
  slideK(id: string): number { return this.power(id) === 'mirrorSkin' ? powerMods('mirrorSkin', this.k(id)).slideK : 1; }
  pokeK(id: string): number { return this.power(id) === 'mirrorSkin' ? powerMods('mirrorSkin', this.k(id)).pokeK : 1; }
  /** + block reach (m): Titan Shell, inside the paint. */
  blockAddM(id: string, distToRimM: number): number { return this.power(id) === 'titanShell' && shellHolds(distToRimM) ? powerMods('titanShell', this.k(id)).blockReachAddM : 0; }
  /** + the contest the defending team puts on a shot: the most any of its evolved men near the shooter adds (Mirror Skin on the man he
   *  guards — the nearest; Titan Shell inside the paint), and an AI defender's form. `bodies` = the defenders, nearest first. */
  guardAdd(bodies: ReadonlyArray<{ id: string; distToShooter: number; distToRim: number }>): { add: number; pulledOut: boolean } {
    if (!this.squad || !bodies.length) return { add: 0, pulledOut: false };
    let add = 0, pulledOut = false;
    const nearest = bodies[0];
    if (nearest.distToShooter <= 2.4) add += this.aiForm(this.squad.slot(nearest.id)).guardContestAdd;
    for (const b of bodies) {
      if (b.distToShooter > 2.4) continue;
      const p = this.power(b.id);
      if (p === 'mirrorSkin' && b === nearest) add = Math.max(add, powerMods('mirrorSkin', this.k(b.id)).guardContestAdd);
      if (p === 'titanShell') { if (shellHolds(b.distToRim)) add = Math.max(add, powerMods('titanShell', this.k(b.id)).guardContestAdd); else pulledOut = true; }
    }
    return { add, pulledOut };
  }
  /** × the pick-off radius on a pass by `passerId` (Hive Link). */
  passPickK(passerId: string): number { return this.power(passerId) === 'hiveLink' ? powerMods('hiveLink', this.k(passerId)).passPickK : 1; }

  // ── the rule card ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  points(base: number, dunk = false): number { return cardPointsFor(this.card, base, dunk); }
  target(base: number): number { return cardTarget(this.card, base); }

  // ── the plays ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
  /** A play by `id` charges his meter (and a share of his team-mates'). My team's charge rides the hot streak. A block, a steal or a
   *  drawn charge reads the card's stop rate. */
  play(id: string, kind: ChargeKind): void {
    if (!this.squad) return;
    const stop = kind === 'block' || kind === 'steal' || kind === 'charge';
    const k = (this.teamOf(id) === 0 ? streakChargeK(this.streak) : 1) * (stop ? this.card?.stopChargeK ?? 1 : 1);
    this.squad.charge(id, kind, k);
  }
  /** `offTeam` completed a pass (Mirror Skin's counter on the other side). */
  passDone(offTeam: 0 | 1): void { this.squad?.passCompleted(offTeam); }
  /** `id` was stripped, blocked or picked while evolved: knocked back. */
  knock(id: string): void { if (this.squad?.active(id)) this.squad.peel(id, KNOCKBACK_SEC, 'KNOCKED BACK'); }
  /** A counter that ends an evolution outright (a charge drawn on Fast Twitch, a steal off Hive Link). */
  end(id: string, counter: string): void { if (this.squad?.active(id)) this.squad.peel(id, Infinity, counter); }
  /** A counter that only says so (Apex Sight blinded, Fast Twitch walled, Titan Shell pulled out): an event for the banner. */
  countered(id: string, counter: string): void { if (this.squad?.active(id)) this.squad.peel(id, 0, counter); }

  // ── the frame ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
  private trapCd = 0;
  /** The clocks, the AI's evolve reads, Hive Link's trap. Returns what happened (the banners). */
  tick(dt: number, r: EvoFrameRead): EvoEvent[] {
    if (!this.squad) return [];
    if (r.streakTier) this.streak = r.streakTier;
    this.squad.setScore(r.score);
    this.squad.tick(dt);
    this.trapCd = Math.max(0, this.trapCd - dt);
    if (r.carrier && this.trapCd === 0 && this.power(r.carrier.id) === 'hiveLink' && hiveTrapped(r.carrier.defenderDists)) {
      this.squad.peel(r.carrier.id, HIVE_TRAP_DRAIN_SEC, POWERS.hiveLink.counterName); this.trapCd = 2;
    }
    if (r.offTeam !== null) {
      for (const s of this.squad.slots) {
        if (s.human || !evoAiOn() || !this.squad.ready(s.id)) continue;
        const margin = r.score[s.team] - r.score[1 - s.team];
        const toWin = Math.min(r.target - r.score[0], r.target - r.score[1]);
        if (aiWantsEvolve(s.tier, ARCHETYPES[s.arch].power, { offence: s.team === r.offTeam, margin, toWin, heldSec: s.heldFullSec, roll: r.roll() })) this.squad.activate(s.id);
      }
    }
    return this.squad.drain();
  }
  /** The player pressed EVOLVE (the pad's L3, the keys' V, the EVO chip). */
  evolve(id = 'me'): boolean { return !!this.squad?.activate(id); }
  /** A body a person drives (Side by Side's P2 on the rival's man): the AI's evolve read and its form trade stand down for him, and his
   *  power runs at the hero's strength, so two people on one screen meet on equal terms. Idempotent (the frame calls it). */
  seatHuman(id: string): void {
    const s = this.squad?.slot(id);
    if (!s || s.human) return;
    s.human = true; s.tier = 'hero'; this.hudMemo = '';
  }
  ready(id = 'me'): boolean { return !!this.squad?.ready(id); }

  /** The banner for an event, from the HERO's side ('YOU', 'YOUR', 'THEIR'); null = not worth a banner. */
  banner(e: EvoEvent): string | null {
    const p = POWERS[e.power];
    const mine = this.teamOf(e.id) === 0;
    switch (e.kind) {
      // short (the banner draws ~15 px a character, so a 732 px phone holds ~47: the old 52-character line clipped in the rig's 960 px picture); theirs names the counter
      case 'evolve': return e.id === 'me' ? `EVOLVED — ${p.name}` : mine ? `MATE: ${p.name}` : `THEM: ${p.name} — ${p.counterName}`;
      case 'ready': return e.id === 'me' ? `${p.name} READY — L3 / V` : null;
      case 'counter': return e.counter ? `${e.counter}! ${p.name} ${e.sec === Infinity ? 'ENDED' : e.sec ? `−${e.sec}s` : 'SHUT'}` : null;
      case 'end': return e.id === 'me' ? `${p.name} FADES` : null;
    }
    return null;
  }

  /** The booth's line for an event (lane/hoops-sound's hook), from the person's side; null = the booth stays quiet. Its lines say
   *  "you" and "they", so a team-mate's own moment is left to the banner (a mate evolving is not "You evolve!"), as is a meter
   *  filling for someone else. A counter is told from the side that played it; a knock-back from the side that lost the form. */
  pbpOf(e: EvoEvent): PbpPowerEvent | null {
    const team = this.teamOf(e.id), me = e.id === 'me', foe = team === 1;
    if (!me && !foe) return null;
    const power = POWERS[e.power].name;
    switch (e.kind) {
      case 'ready': return me ? { kind: 'evo.ready', side: 'us', power } : null;
      case 'evolve': return { kind: 'evo.on', side: me ? 'us' : 'them', power };
      case 'end': return me ? { kind: 'evo.end', side: 'us', power } : null;
      case 'counter':
        if (!e.counter) return null;
        if (e.counter === 'KNOCKED BACK') return { kind: 'evo.knocked', side: me ? 'us' : 'them', power };
        return { kind: 'evo.counter', side: me ? 'them' : 'us', power };
    }
    return null;
  }
  /** The HUD fields (only when changed: null = nothing new). */
  hud(force = false): Record<string, string | number | boolean> | null {
    const out: Record<string, string | number | boolean> = { ruleCard: this.card?.id ?? '' };
    if (this.squad) {
      const me = this.squad.slot('me')!;
      const p = POWERS[ARCHETYPES[me.arch].power];
      const on = me.left > 0;
      out.evoMe = on ? `${p.name} ${Math.ceil(me.left)}s` : me.meter >= METER_FULL ? `${p.name} READY` : `${p.name} ${Math.floor(me.meter)}%`;
      out.evoMeK = on ? Math.round(100 * Math.min(1, me.left / evoSec())) : Math.floor(me.meter);
      out.evoMeRally = this.squad.rallying(0);   // the rally charge (hoops.evoRallyK) shows on the chip: never a hidden rubber band
      out.evoMeOn = on; out.evoMeReady = !on && me.meter >= METER_FULL; out.evoMeForm = ARCHETYPES[me.arch].name; out.evoMeColor = p.color;
      out.evoMeTrait = `+${ARCHETYPES[me.arch].strengths[0]} · −${ARCHETYPES[me.arch].weaknesses[0]}`;   // the form's best and worst, on the HUD
      const line = (s: typeof me) => `${ARCHETYPES[s.arch].name}|${POWERS[ARCHETYPES[s.arch].power].name}|${Math.floor(s.meter)}|${Math.ceil(s.left)}`;
      out.evoUs = this.squad.slots.filter((s) => s.team === 0 && s.id !== 'me').map(line).join(';');
      out.evoThem = this.squad.slots.filter((s) => s.team === 1).map(line).join(';');
      out.evo = this.squad.toNet().replace(/\.\d/g, '');
    }
    const key = JSON.stringify(out);
    if (!force && key === this.hudMemo) return null;
    this.hudMemo = key;
    return out;
  }
}

/** The hero's run with his FORM laid on his ratings (a casual run: rated, a guest or a failed load — the neutral athlete then); a
 *  rating-free or agent run, ratings off, or evolutions off for this run: the run unchanged. */
export function formedRun(r: RatedRun, form: Archetype, search: string): RatedRun {
  if (!evoRun(search) || (r.why !== 'rated' && r.why !== 'guest' && r.why !== 'failed')) return r;
  const athlete = r.why === 'rated' && r.athlete ? r.athlete : { ...NEUTRAL_ATHLETE, ratings: { ...NEUTRAL_ATHLETE.ratings } };
  const t = tuningFor({ ...athlete, ratings: formRatings(athlete.ratings, form) }, { ratingFree: false });
  return { ...r, tuning: t };
}
