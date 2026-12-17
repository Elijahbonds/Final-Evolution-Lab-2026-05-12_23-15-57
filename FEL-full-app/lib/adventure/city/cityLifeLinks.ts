/**
 * LANTERNSIDE, PHASE 8 "LIFE I: PEOPLE" — the cards of the five places, and the rules that decide whose Creator Card may show
 * (lane/city-c8; docs/WORLD-LOCATIONS-SPEC.md §6 phase 8, §4b, §4c, §4d; owner pick 2026-12-16 "game-life": phase 8 WITHOUT the
 * channel on the city's screens — The Set, the Green Room, the Jumbotron, the Diner TVs and Your TV stay dark arches, and nothing
 * here plays video, stores an episode or reaches /live).
 *
 *   ven.legends     The Legends Wall by Venice's courts: each court's king, the best published card in that court's mode by the
 *                   card's own session-derived top score (CreatorCard.topScore, recomputed server-side from real sessions).
 *   ven.walkoffame  The Walk of Fame: brass plates in the street, the city's local legends (published cards, by PRQ).
 *   ev.voices       The Voice Booth Wall: a voice cast member's card ONLY once that card is `signed` (SPEC-THE-MIC: a real take is
 *                   never used without a signed card). No card is signed today, so the wall stands empty and says so. No take,
 *                   signed or not, is played from the city.
 *   sr.radio        The Radio Tower: a door, a booth and the same signed-cards rule. No route of its own. Story-gated on Chapter 2
 *                   (C2's rule: drained only under world.lifeOn; its door always opens its booth).
 *   com.portals     Made-Game Portals: a curated list of approved, published made games (CITY_PORTALS, the owner fills it), each
 *                   opening /play/shared/<token> with its maker's card. Nothing is approved yet: the portals stand dark with a card.
 *
 * CARD-SAFE-1 is binding everywhere here: only `published` cards of verified-adult owners ever show (the server decides it,
 * cityLife-server.ts, with the same check the public card page uses); no public card for an under-18 account; each frame opens
 * `/card/<slug>`, whose own page applies the rule again.
 *
 * LEAN ON PURPOSE (no Babylon, no React, no server): the page, the view and the tests all read it.
 */

import { CAST, type CastMember } from '@/lib/babylon/audio/mic/cast';

export const LIFE_IDS: readonly string[] = ['ven.legends', 'ven.walkoffame', 'ev.voices', 'sr.radio', 'com.portals'];

/** How a place stands (cityLifePlaces draws each). */
export type LifeLook = 'wall' | 'plates' | 'booth' | 'tower' | 'portals';

export interface LifePlaceCard {
  id: string;
  name: string;
  district: string;
  look: LifeLook;
  /** One line under the name: what it is (the spec card's "Looks"). */
  line: string;
  /** The rule it keeps, said on the card. */
  note: string;
  /** What the card says when nothing may show yet (the honest empty state). */
  empty: string;
  /** The façade's colours: the frame, the trim and the lit opening (or a plate's brass). */
  colors: { frame: string; trim: string; lit: string };
  /** The story flag that relights it (C2's rule: drawn drained only under world.lifeOn while unset; the door still opens). */
  unlock?: string;
  drained?: string;
}

export const LIFE_CARDS: readonly LifePlaceCard[] = [
  {
    id: 'ven.legends', name: 'The Legends Wall (Venice courts)', district: 'venice', look: 'wall',
    line: 'A painted wall by the courts: the king of each court, framed.',
    note: 'Only published cards of adult players are framed. A king is the best score in that court\'s game.',
    empty: 'No court has a king yet. Play a court\'s game and publish your card to be framed here.',
    colors: { frame: '#3A2E5A', trim: '#E0B24A', lit: '#F2E6C9' },
  },
  {
    id: 'ven.walkoffame', name: 'The Walk of Fame', district: 'venice', look: 'plates',
    line: 'Brass card plates set into the street: the city\'s local legends.',
    note: 'Only published cards of adult players get a plate.',
    empty: 'No plates are set yet. The first legends get theirs when they publish their cards.',
    colors: { frame: '#8A6A2E', trim: '#B8954A', lit: '#E8CF8A' },
  },
  {
    id: 'ev.voices', name: 'The Voice Booth Wall', district: 'crossroads', look: 'booth',
    line: 'A booth with a mic, and the cards of the voices you hear at the courts.',
    note: 'A voice\'s card shows here only once it is signed. Until then the voices are original characters.',
    empty: 'No voice card is signed yet, so the wall is empty for now.',
    colors: { frame: '#B8954A', trim: '#3A2E5A', lit: '#2A2230' },
  },
  {
    id: 'sr.radio', name: 'The Radio Tower', district: 'soundcheck', look: 'tower',
    line: 'A thin tower with a red light, and one booth inside where the MCs come off duty.',
    note: 'Only signed voice cards show in the booth. Nothing is broadcast from here yet.',
    empty: 'No voice card is signed yet, so the booth is quiet for now.',
    colors: { frame: '#4A4F5C', trim: '#D2453A', lit: '#FFD9A8' },
    unlock: 'chapter.ch02.done',
    drained: 'Static for now: it comes on air with Chapter 2. The booth is open.',
  },
  {
    id: 'com.portals', name: 'Made-Game Portals', district: 'commons', look: 'portals',
    line: 'Portal frames in the park: approved games that players made, each with its maker\'s card.',
    note: 'Only curated, approved games stand here. Each one opens on its own page.',
    empty: 'The portals are dark: no made game has been approved for the city yet.',
    colors: { frame: '#2E3A4A', trim: '#22B8C9', lit: '#1E2630' },
  },
];

export const lifeCardById = (id: string | null | undefined): LifePlaceCard | undefined => (id ? LIFE_CARDS.find((c) => c.id === id) : undefined);

// ── whose card shows ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** A card the server cleared for the city (published, its owner a verified adult: CARD-SAFE-1). Display fields only. */
export interface PublicCityCard {
  slug: string;
  displayName: string;
  accent: string;
  /** Its signature mode (an MP_MODES key). */
  mode: string;
  topScore: number;
  prq: number;
}

/** The Legends Wall's courts: Venice's four courts and the game each is king of (lib/adventure/venice/layout.ts spots; the card's
 *  `mode` is an MP_MODES key, lib/mp/match-core.ts). `play` is the court's own route (a guest signs in first, as at a door). */
export const LEGEND_COURTS: ReadonlyArray<{ court: string; mode: string; label: string; play: string }> = [
  { court: 'court.ones', mode: 'onevone', label: 'Court 1 (Ones)', play: '/play/onevone' },
  { court: 'court.run', mode: 'threevthree', label: 'Court 2 (The Run)', play: '/play/threevthree' },
  { court: 'court.flight', mode: 'dunk', label: 'Court 3 (Flight Night)', play: '/play/dunk' },
  { court: 'court.arc', mode: 'threepoint', label: 'Court 4 (Downtown)', play: '/play/threepoint' },
];
export const LEGEND_MODES: readonly string[] = LEGEND_COURTS.map((c) => c.mode);
/** How many plates the Walk of Fame sets. [TUNE] a first-cut layout size */
export const FAME_PLATES = 6;

/** A curated made game for a portal: its share token (the owner pastes the link the maker gave him), its title, its maker's card. */
export interface CityPortal { token: string; title: string; maker: string; /** lane/city-c10: its StudioModeDef id and version (the party's made-game room names them; absent = no room shown) */ def?: string; ver?: number }
/** The curated list (owner-reviewed, like lib/nexus-studio/published). EMPTY: nothing is approved for the city yet. A portal is
 *  only ever an approved, published game (spec §4d "A made game appears in the world only after approval"). */
export const CITY_PORTALS: readonly CityPortal[] = [];
/** How many portal frames stand (lit or dark). [TUNE] */
export const PORTAL_FRAMES = 3;

/** SPEC-THE-MIC: the voice cast members whose card is SIGNED (a pending card is never shown, and its take never played). */
export function signedVoices(cast: readonly CastMember[] = CAST): Array<{ id: string; name: string; slug: string }> {
  return cast.filter((c) => c.card?.status === 'signed' && !!c.card.slug).map((c) => ({ id: c.id, name: c.name, slug: c.card!.slug }));
}

/** The card slugs the server is asked to clear beyond the walls' own queries: the signed voices and the portals' makers. */
export function namedSlugs(cast: readonly CastMember[] = CAST, portals: readonly CityPortal[] = CITY_PORTALS): string[] {
  return [...new Set([...signedVoices(cast).map((v) => v.slug), ...portals.map((p) => p.maker)].filter(isCardSlug))];
}

/** The card editor's slug rule (lib/creator/card-core.ts isValidSlug, repeated so this module stays import-light). */
export const isCardSlug = (s: unknown): s is string => typeof s === 'string' && /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(s);
const isAccent = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
const isToken = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(s);

export const cardHref = (slug: string): string => `/card/${encodeURIComponent(slug)}`;
export const portalHref = (token: string): string => `/play/shared/${encodeURIComponent(token)}`;

/** What GET /api/city/life answers: the cleared cards, by wall. */
export interface CityLifeCards {
  /** The king of each Legends Wall court, by mode (absent: no king). */
  legends: Record<string, PublicCityCard>;
  fame: PublicCityCard[];
  /** Cleared cards by slug (the signed voices' and the portals' makers'). */
  named: Record<string, PublicCityCard>;
  /** lane/city-finish (§4c item 7): the Callboard's daily card challenge — one cleared card a day and its maker's own challenge
   *  link (absent: none today; the board shows nothing for it). */
  daily?: DailyCityCard;
}
/** lane/city-finish: the day's featured card, its maker's live challenge code (/c/<code>) and the UTC day it was picked for. */
export interface DailyCityCard extends PublicCityCard { code: string; day: string }
/** lane/city-finish: the challenge page of a "Beat my card" link (its own rules: 48 hours, guest play, receipts). */
export const challengeHref = (code: string): string => `/c/${encodeURIComponent(code)}`;
export const NO_LIFE_CARDS: CityLifeCards = Object.freeze({ legends: {}, fame: [], named: {} }) as CityLifeCards;

function readCard(j: unknown): PublicCityCard | null {
  if (!j || typeof j !== 'object') return null;
  const o = j as Record<string, unknown>;
  if (!isCardSlug(o.slug) || typeof o.displayName !== 'string' || !o.displayName.trim()) return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  return {
    slug: o.slug, displayName: o.displayName.slice(0, 40), accent: isAccent(o.accent) ? o.accent : '#00E5FF',
    mode: typeof o.mode === 'string' ? o.mode.slice(0, 32) : '', topScore: n(o.topScore), prq: n(o.prq),
  };
}

/** PURE: the API's answer, checked field by field (anything malformed is dropped; a broken answer is the empty walls). */
export function readLifeAnswer(j: unknown): CityLifeCards {
  if (!j || typeof j !== 'object') return NO_LIFE_CARDS;
  const o = j as Record<string, unknown>;
  const legends: Record<string, PublicCityCard> = {};
  if (o.legends && typeof o.legends === 'object') {
    for (const m of LEGEND_MODES) { const c = readCard((o.legends as Record<string, unknown>)[m]); if (c) legends[m] = c; }
  }
  const fame = Array.isArray(o.fame) ? o.fame.map(readCard).filter((c): c is PublicCityCard => !!c).slice(0, FAME_PLATES) : [];
  const named: Record<string, PublicCityCard> = {};
  if (o.named && typeof o.named === 'object') {
    for (const [k, v] of Object.entries(o.named as Record<string, unknown>)) { const c = readCard(v); if (c && c.slug === k) named[k] = c; }
  }
  // lane/city-finish: the daily card, checked as the others are, with a well-formed challenge code and day
  const dj = o.daily as Record<string, unknown> | undefined, dc = readCard(dj);
  const daily: DailyCityCard | null = dc && typeof dj?.code === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(dj.code) && typeof dj.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dj.day)
    ? { ...dc, code: dj.code, day: dj.day } : null;
  return { legends, fame, named, ...(daily ? { daily } : {}) };
}

/** The portals that may light: curated, a well-formed token, and the maker's card cleared by the server (no maker card, no
 *  portal: "each with its maker's card"). */
export function litPortals(cards: CityLifeCards, portals: readonly CityPortal[] = CITY_PORTALS): Array<CityPortal & { card: PublicCityCard }> {
  const out: Array<CityPortal & { card: PublicCityCard }> = [];
  for (const p of portals) {
    const card = cards.named[p.maker];
    if (isToken(p.token) && p.title.trim() && card) out.push({ ...p, card });
    if (out.length >= PORTAL_FRAMES) break;
  }
  return out;
}

/** The signed voices whose card the server cleared (a signed card of a minor, or an unpublished one, does not show either). */
export function shownVoices(cards: CityLifeCards, cast: readonly CastMember[] = CAST): Array<{ id: string; name: string; card: PublicCityCard }> {
  return signedVoices(cast).flatMap((v) => (cards.named[v.slug] ? [{ id: v.id, name: v.name, card: cards.named[v.slug] }] : []));
}

// ── the posters and the trophy case by the court doors (read from what the games already keep; nothing new is stored) ─────────

/** One line of the court poster: this week's Signature Challenge in a hoops game (GET /api/signature, public), and its top score. */
export interface PosterLine { mode: string; label: string; twist: string; target: number; top: number | null }

/** PURE: /api/signature's answer as poster lines. The leaderboard's names are left off on purpose (a name there is any account's,
 *  a teen's too; the walls show only cleared cards), so the poster says the top score, not whose it is. */
export function readPoster(j: unknown): PosterLine[] {
  if (!j || typeof j !== 'object' || !Array.isArray((j as { signatures?: unknown }).signatures)) return [];
  const out: PosterLine[] = [];
  for (const s of (j as { signatures: unknown[] }).signatures) {
    if (!s || typeof s !== 'object') continue;
    const o = s as Record<string, unknown>;
    const mod = (o.modifier ?? {}) as Record<string, unknown>;
    if (typeof o.mode !== 'string' || typeof o.modeLabel !== 'string' || typeof mod.name !== 'string') continue;
    const target = typeof o.targetScore === 'number' && Number.isFinite(o.targetScore) ? Math.round(o.targetScore) : 0;
    const lb = Array.isArray(o.leaderboard) ? o.leaderboard : [];
    const top = lb.length && typeof (lb[0] as { score?: unknown })?.score === 'number' ? Math.round((lb[0] as { score: number }).score) : null;
    out.push({ mode: o.mode.slice(0, 32), label: o.modeLabel.slice(0, 40), twist: mod.name.slice(0, 40), target, top });
    if (out.length >= 3) break;
  }
  return out;
}

/** The trophy case's games: the hoops games' record keys (the end screen's mode keys) and their names. */
export const TROPHY_MODES: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'dunkContest', label: 'Flight Night' }, { key: 'threePoint', label: 'Downtown' }, { key: 'hoops1v1', label: 'Ones' }, { key: 'hoops3v3', label: 'Threes' },
];
export interface TrophyLine { key: string; label: string; best: number; runs: number }

/** PURE: the trophy case from the records the end screen keeps (this device's, with a verified adult's account bests folded in by
 *  the end screen's own merge): the games you have a best in. */
export function trophyLines(records: { modes: Record<string, { best: number; runs: number } | undefined> }): TrophyLine[] {
  return TROPHY_MODES.flatMap((m) => {
    const r = records.modes[m.key];
    return r && r.runs > 0 && Number.isFinite(r.best) ? [{ key: m.key, label: m.label, best: Math.round(r.best), runs: r.runs }] : [];
  });
}
