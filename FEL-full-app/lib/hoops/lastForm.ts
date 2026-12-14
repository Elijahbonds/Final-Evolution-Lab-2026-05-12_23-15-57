// lastForm — LAST FORM STANDING: a short single-elimination hoops bracket (lane/hoops-online, 2026-12-08).
//
// Owner (8 Dec, "beat the 3v3 streetball benchmark"): the benchmark's short knockout tournaments, with an ORIGINAL name that fits
// Final Evolution Lab. Four or eight teams, single elimination, bots fill every empty spot. The rounds are the evolution's stages:
// FIRST FORM (the opening round of eight), EVOLVED (the semi-finals) and FINAL FORM (the final); the last team standing wins.
//   • OFFLINE against the AI: one player's team, the rest bots; each of your games is a real 1v1 or 3v3 against the bot's level,
//     the bots' own games are settled by `simulate` (stronger levels win more often).
//   • ONLINE with friends (friends-only private brackets, the city rule): one party member per team, the rest bots. The party
//     host's page keeps the bracket (lib/party/social/client.ts); a friend-vs-friend game is "Start together" with just those two
//     seated, a friend-vs-bot game seats that friend alone against the AI, and bot games are simulated on the host's page.
//
// Pure: no DOM, no storage (lastFormStore is the page's), no Babylon.
import type { Tier } from '@/lib/babylon/core/Difficulty';
import { feel } from '@/lib/feel-panel/feel';

/** lane/hoops-online knob `hoops.lastFormOn`: 1 = Last Form Standing is offered (offline, and online to a party on a netd that speaks
 *  `bracket1`); 0 = today (no bracket anywhere). */
export const LAST_FORM_ON = 1;
export const lastFormOn = (): boolean => feel('hoops.lastFormOn', LAST_FORM_ON) >= 0.5;

export type CupMode = 'onevone' | 'threevthree';
export type CupSize = 4 | 8;
export const CUP_SIZES: readonly CupSize[] = [4, 8];

export interface CupTeam {
  id: string;
  name: string;
  /** A person plays this team (offline: you; online: a party member, by `peer`). */
  human: boolean;
  /** A bot team's level (the AI the human faces, and its strength in a simulated game). */
  tier: Tier;
  peer?: string;
}

export interface CupMatch {
  /** 0 = the first round. */
  round: number;
  /** Position in its round. */
  slot: number;
  a: string | null;
  b: string | null;
  winner: string | null;
  /** [a's points, b's points], once played. */
  score: [number, number] | null;
  /** Settled without being played (a bot game, simulated). */
  simulated?: boolean;
}

export interface Cup {
  v: 1;
  id: string;
  mode: CupMode;
  size: CupSize;
  online: boolean;
  teams: CupTeam[];
  matches: CupMatch[];
  champion: string | null;
  /** Online: the game the party host has started together (its members' pages read the bot's level from it), or null. */
  playing?: number | null;
}

/** The bracket order of seeds (1-based): seed 1 meets the last seed, and seeds 1 and 2 can only meet in the final. */
export const SEED_ORDER: Readonly<Record<CupSize, readonly number[]>> = { 4: [1, 4, 2, 3], 8: [1, 8, 4, 5, 2, 7, 3, 6] };

/** The bots' crews: original names, street-court flavoured, nobody real. */
export const BOT_CREWS: readonly string[] = [
  'RUST OWLS', 'NIGHT SHIFT', 'CONCRETE FOXES', 'TIDE RUNNERS', 'LOW POST LAB', 'CHAIN NET CLUB', 'LATE BUS', 'BLOCK PARTY',
  'GLASS CUTTERS', 'NORTH LOT', 'SUNDOWN FIVE', 'BACKBOARD SAINTS',
];

export const rounds = (size: CupSize): number => (size === 8 ? 3 : 2);

/** The round's name on the bracket: the evolution's stages. */
export function roundName(size: CupSize, round: number): string {
  const left = rounds(size) - round;
  return left === 1 ? 'FINAL FORM' : left === 2 ? 'EVOLVED' : 'FIRST FORM';
}

/** A small seeded random (mulberry32), so a bracket's bots and its simulated games replay the same from the same seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MakeCup {
  id: string;
  mode: CupMode;
  size: CupSize;
  /** The people (offline: one; online: up to the party's six, never more than the bracket holds). In seed order. */
  humans: readonly { name: string; peer?: string }[];
  /** The level of the bots you meet first; later bots are a step up (the bracket gets harder as it goes). */
  tier: Tier;
  seed: number;
  online?: boolean;
}

const TIER_UP: Readonly<Record<Tier, Tier>> = { rookie: 'pro', pro: 'elite', elite: 'elite' };

/**
 * A fresh bracket: the people take the top seeds (spread across the bracket, so they meet as late as possible), the bots fill the
 * rest — the lower seeds at the picked level, the higher seeds a step up.
 */
export function makeCup(o: MakeCup): Cup {
  const rnd = seeded(o.seed);
  const size = o.size;
  const humans = o.humans.slice(0, size);
  const crews = [...BOT_CREWS].sort(() => rnd() - 0.5);
  const seeds: CupTeam[] = [];
  humans.forEach((h, i) => seeds.push({ id: `t${i + 1}`, name: (h.name || `PLAYER ${i + 1}`).toUpperCase().slice(0, 16), human: true, tier: o.tier, ...(h.peer ? { peer: h.peer } : {}) }));
  for (let s = seeds.length; s < size; s++) {
    const strong = s < size / 2;   // the top half of the seeds are a step up
    seeds.push({ id: `t${s + 1}`, name: crews[s % crews.length], human: false, tier: strong ? TIER_UP[o.tier] : o.tier });
  }
  const order = SEED_ORDER[size];
  const matches: CupMatch[] = [];
  for (let i = 0; i < size / 2; i++) {
    matches.push({ round: 0, slot: i, a: seeds[order[i * 2] - 1].id, b: seeds[order[i * 2 + 1] - 1].id, winner: null, score: null });
  }
  for (let r = 1; r < rounds(size); r++) {
    for (let i = 0; i < size >> (r + 1); i++) matches.push({ round: r, slot: i, a: null, b: null, winner: null, score: null });
  }
  return { v: 1, id: o.id, mode: o.mode, size, online: !!o.online, teams: seeds, matches, champion: null };
}

export const teamById = (c: Cup, id: string | null): CupTeam | null => (id ? c.teams.find((t) => t.id === id) ?? null : null);
export const matchIndex = (c: Cup, round: number, slot: number): number => c.matches.findIndex((m) => m.round === round && m.slot === slot);
const ready = (m: CupMatch): boolean => !!m.a && !!m.b && !m.winner;
export const isHumanMatch = (c: Cup, m: CupMatch): boolean => !!teamById(c, m.a)?.human || !!teamById(c, m.b)?.human;

/** The games that can be played now, in bracket order (the earliest round first). */
export function playable(c: Cup): number[] {
  return c.matches.map((m, i) => [m, i] as const).filter(([m]) => ready(m)).sort(([x], [y]) => x.round - y.round || x.slot - y.slot).map(([, i]) => i);
}

/** The next game with a person in it, or null (only bot games left, or the bracket is done). */
export function nextHumanMatch(c: Cup): number | null {
  return playable(c).find((i) => isHumanMatch(c, c.matches[i])) ?? null;
}

/** A team is still in (not knocked out). */
export function alive(c: Cup, id: string): boolean {
  return !c.matches.some((m) => m.winner && (m.a === id || m.b === id) && m.winner !== id);
}

/** Record a game's result; the winner moves on to the next round (or is the champion). Unknown or decided games change nothing. */
export function record(c: Cup, index: number, winner: string, score: [number, number], simulated = false): Cup {
  const m = c.matches[index];
  if (!m || !ready(m) || (winner !== m.a && winner !== m.b)) return c;
  const matches = c.matches.map((x) => ({ ...x }));
  matches[index] = { ...m, winner, score: [Math.max(0, Math.round(score[0])), Math.max(0, Math.round(score[1]))], ...(simulated ? { simulated: true } : {}) };
  let champion = c.champion;
  if (m.round === rounds(c.size) - 1) champion = winner;
  else {
    const ni = matchIndex({ ...c, matches }, m.round + 1, m.slot >> 1);
    if (ni >= 0) matches[ni] = { ...matches[ni], ...(m.slot % 2 === 0 ? { a: winner } : { b: winner }) };
  }
  return { ...c, matches, champion };
}

/** The points a game is played to (the modes' own: 1v1 to 11, 3v3 to 21). */
export const targetFor = (mode: CupMode): number => (mode === 'onevone' ? 11 : 21);
const STRENGTH: Readonly<Record<Tier, number>> = { rookie: 0, pro: 1, elite: 2 };

/** A bot game, settled: the stronger level wins more often (0.5 level for level, +0.18 a level), and a plausible score. */
export function simulate(c: Cup, index: number, rnd: () => number): Cup {
  const m = c.matches[index];
  const A = teamById(c, m?.a ?? null), B = teamById(c, m?.b ?? null);
  if (!m || !A || !B || !ready(m)) return c;
  const pA = Math.min(0.86, Math.max(0.14, 0.5 + 0.18 * (STRENGTH[A.tier] - STRENGTH[B.tier])));
  const aWins = rnd() < pA;
  const top = targetFor(c.mode);
  const lose = Math.floor(top * 0.45 + rnd() * (top * 0.5));
  return record(c, index, aWins ? A.id : B.id, aWins ? [top, lose] : [lose, top], true);
}

/** Settle every bot-vs-bot game that can be played now (and the ones they unlock), leaving the games with people in them. */
export function simulateBots(c: Cup, rnd: () => number): Cup {
  let cur = c;
  for (let guard = 0; guard < 16; guard++) {
    const i = playable(cur).find((k) => !isHumanMatch(cur, cur.matches[k]));
    if (i === undefined) break;
    cur = simulate(cur, i, rnd);
  }
  return cur;
}

/** Where a person's game is played: the mode's page with the bracket and the game named, against the bot's level. */
export function matchHref(c: Cup, index: number): string {
  const m = c.matches[index];
  const bot = [teamById(c, m.a), teamById(c, m.b)].find((t) => t && !t.human) ?? null;
  const q = new URLSearchParams({ cup: c.id, m: String(index) });
  if (bot) q.set('tier', bot.tier);
  return `/play/${c.mode}?${q.toString()}`;
}

/** The bracket line for a finished game: "RUST OWLS 11–7". */
export function scoreLine(c: Cup, m: CupMatch): string {
  if (!m.winner || !m.score) return '';
  const w = teamById(c, m.winner);
  const hi = Math.max(m.score[0], m.score[1]), lo = Math.min(m.score[0], m.score[1]);
  return `${w?.name ?? ''} ${hi}–${lo}`;
}

/** Parse a stored bracket: anything that is not a well-formed v1 bracket is null (never throws). */
export function parseCup(raw: unknown): Cup | null {
  try {
    const c = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<Cup> | null;
    if (!c || c.v !== 1 || typeof c.id !== 'string' || (c.mode !== 'onevone' && c.mode !== 'threevthree') || (c.size !== 4 && c.size !== 8)) return null;
    if (!Array.isArray(c.teams) || c.teams.length !== c.size || !Array.isArray(c.matches) || c.matches.length !== c.size - 1) return null;
    return c as Cup;
  } catch { return null; }
}
