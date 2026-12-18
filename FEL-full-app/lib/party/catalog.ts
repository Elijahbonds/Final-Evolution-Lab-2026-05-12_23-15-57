// lib/party/catalog.ts — the games a living room can play together, and how (MULTIPLAYER lane, 2026-10-06).
//
// Owner, 2026-10-06: "Let's make joining and playing multiplayer way easier and encouraged" — on a TV, couch-first.
// This is the honest list: a game is here only when more than one PERSON really plays it on one screen today.
//
//   BUZZ  — both players are in the same match at once. Brain Brawl and Who Scene It seat two: P1 answers on the face
//           buttons, P2 on the d-pad (lib/babylon/core/localPads.ts answerOwner). The party room turns P2's phone face
//           buttons into that d-pad (route.ts), so both phones show the same four answer buttons.
//   TURNS — one player at a time, scores side by side (a shootout, a dunk contest). Any solo game with a score works
//           this way; the room runs one attempt per player and keeps the board.
//
// NOT here, and why (the map in the lane report has the detail): the registry's maxPlayers 2/4 on karate, karate_vs and
// carnival describe a phone LAYOUT, not a second human — those modes fight an AI rival. 1v1 / 3v3 / The Hundred's
// `?net=` co-op needs the netd server (NEXT_PUBLIC_NETD_URL), which is not deployed. The Babylon pass-and-play dunk duel
// was replaced on /play/dunkduel by the camera Prove It, by owner decision, so it is not resurfaced here.

import { MODE_INFO, canonicalModeKey } from '@/lib/game-data';

export type PartyStyle = 'buzz' | 'turns';

export interface PartyMode {
  /** The party room's key, and the Babylon / controller-link mode id. */
  id: string;
  /** MODE_INFO's key (lib/game-data.ts) — what the shelf, the shell and the results card call this mode. */
  infoKey: string;
  title: string;
  /** One line under the title on the TV. */
  blurb: string;
  style: PartyStyle;
  minPlayers: number;
  maxPlayers: number;
  /** The mode's own page, for a solo run. */
  href: string;
  /** Accent colour on the TV card. */
  color: string;
  /** lane/made-mp (§4e Stage A): a player-made game, approved (lib/nexus-studio/madeGames.ts). Absent on every shipped row. */
  made?: { def: string; ver: number; token: string; maker: string };
}

export const PARTY_MODES: readonly PartyMode[] = [
  {
    id: 'brainbrawl', infoKey: 'brainBrawl', title: 'Brain Brawl', style: 'buzz', minPlayers: 1, maxPlayers: 2,
    blurb: 'Quiz show. Spin the wheel, buzz first, steal their categories.', href: '/play/brain-brawl', color: '#a855f7',
  },
  {
    id: 'who_scene_it', infoKey: 'whoSceneIt', title: 'Who Scene It', style: 'buzz', minPlayers: 1, maxPlayers: 2,
    blurb: 'Name the scene before your friend does. A wrong buzz hands them the steal.', href: '/play/who-scene-it', color: '#f43f5e',
  },
  {
    id: 'threepoint', infoKey: 'threePoint', title: 'Downtown', style: 'turns', minPlayers: 1, maxPlayers: 4,
    blurb: 'Three-point shootout. Everyone shoots the same racks — best score takes it.', href: '/play/threepoint', color: '#22d3ee',
  },
  {
    id: 'dunk', infoKey: 'dunkContest', title: 'Flight Night', style: 'turns', minPlayers: 1, maxPlayers: 4,
    blurb: 'Dunk contest. One run each, the judges score it, the board decides.', href: '/play/dunk', color: '#facc15',
  },
];

export function partyModeById(id: string | null | undefined): PartyMode | null {
  return PARTY_MODES.find((m) => m.id === id) ?? null;
}

function routePathFromValue(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const first = raw.split(/[?#]/)[0] ?? '';
  if (first.startsWith('/')) return first.replace(/\/+$/, '') || '/';
  try {
    const url = new URL(raw);
    return url.pathname.replace(/\/+$/, '') || '/';
  } catch {
    return null;
  }
}

function routeSlug(path: string | null): string | null {
  if (!path || path === '/') return null;
  const parts = path.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? null;
}

/** By MODE_INFO key (the shelf and the shell speak that), or by mode id. */
export function partyModeFor(key: string | null | undefined): PartyMode | null {
  const raw = String(key ?? '').trim();
  if (!raw) return null;
  const canonical = canonicalModeKey(raw);
  const inputPath = routePathFromValue(raw);
  const inputSlug = routeSlug(inputPath) ?? raw;
  return PARTY_MODES.find((m) => {
    if (m.infoKey === raw || m.id === raw || m.infoKey === canonical || m.id === canonical) return true;
    const hrefPath = routePathFromValue(MODE_INFO[m.infoKey]?.href ?? '');
    return (inputPath !== null && hrefPath === inputPath) || routeSlug(hrefPath) === inputSlug;
  }) ?? null;
}

/** The badge a tile wears: "2 PLAYERS", "1–4 PLAYERS". */
export function playersBadge(m: Pick<PartyMode, 'minPlayers' | 'maxPlayers'>): string {
  return m.minPlayers === m.maxPlayers ? `${m.maxPlayers} PLAYERS` : `${m.minPlayers}–${m.maxPlayers} PLAYERS`;
}

/** How the players share it, in two words. */
export function styleLine(m: Pick<PartyMode, 'style'>): string {
  return m.style === 'buzz' ? 'SAME TIME' : 'TAKE TURNS';
}

/** Where "play this with friends" goes: the party room with this game already picked. */
export function partyHref(key?: string | null): string {
  const m = partyModeFor(key ?? null);
  return m ? `/play/party?mode=${encodeURIComponent(m.id)}` : '/play/party';
}

// ── COUCH (FN-0, 2026-10-19) ──────────────────────────────────────────────────────────────────────────────────────────
// The /play pages that offer "Couch (2–4)": a signed-in host opens the host-seat room on the TV for this mode, and up to
// three more sit down by pad or phone code (lib/party/seats.ts couchSeatTable). Each mode reads ctx.seatCount() and the
// per-seat stream (InputBus.onSlot) when its own tip lands; until then seat 1 drives the game as it does solo.

export interface CouchMode {
  /** The Babylon / controller-link mode id the host stage runs. */
  id: string;
  /** The mode's /play page. */
  href: string;
}

export const COUCH_MODES: readonly CouchMode[] = [
  { id: 'tennis', href: '/play/tennis' },
  { id: 'volleyball', href: '/play/volleyball' },
  { id: 'threepoint', href: '/play/threepoint' },
  { id: 'golf', href: '/play/golf' },
  { id: 'skateboard', href: '/play/skateboard' },
  { id: 'karate_vs', href: '/play/karate-vs' },
];

export function couchModeById(id: string | null | undefined): CouchMode | null {
  return COUCH_MODES.find((m) => m.id === id) ?? null;
}

/** The search param a /play page reads to open its couch room. */
export const COUCH_PARAM = 'couch';

/** Where a mode's "Couch (2–4)" start goes: its own page, couch on (the page keeps its sign-in gate). */
export function couchHref(m: CouchMode): string {
  return `${m.href}?${COUCH_PARAM}=1`;
}

/** Whether a /play page's search params ask for the couch room. */
export function couchRequested(searchParams: { [k: string]: string | string[] | undefined } | undefined): boolean {
  const v = searchParams?.[COUCH_PARAM];
  return (Array.isArray(v) ? v[0] : v) === '1';
}

// ── MADE GAMES IN THE ROOM (lane/made-mp, WORLD-LOCATIONS-SPEC §4e Stage A) ─────────────────────────────────────────────────
// A player-made game runs in the party room like Downtown and Flight Night: the TV runs the made game's host (the test pad's match,
// lib/nexus-studio/testPad.ts) and each pad is a seat (lib/controller-link/modeBridge.ts toMadeSeat). The rows come ONLY from the
// approved list (madeGames.ts; empty today): an unapproved game is never listed. Same room: at most PLAYER_LIMITS.sameRoom (4) pads.
// Behind `made.partyRow` (0: the shelf is exactly PARTY_MODES).

/** The id a made-game row carries: `made:<def id>` (the controller layout is MADE_CONTROLLER's, whatever the game). */
export const MADE_ROW_PREFIX = 'made:';
export const isMadeRow = (m: Pick<PartyMode, 'made'>): boolean => !!m.made;

/** An approved made game as a party row: same time on one board, its own seats (capped at the room's four pads). */
export function madePartyRow(g: { token: string; ver: number; title: string; maker: string; def: { id: string; players?: { min: number; max: number } } }, sameRoomCap = 4): PartyMode {
  const max = Math.max(1, Math.min(sameRoomCap, g.def.players?.max ?? 1));
  return {
    id: `${MADE_ROW_PREFIX}${g.def.id}`, infoKey: `${MADE_ROW_PREFIX}${g.def.id}`, title: g.title, style: 'buzz',
    minPlayers: Math.min(max, Math.max(1, g.def.players?.min ?? 1)), maxPlayers: max,
    blurb: `Made by ${g.maker}. Practice: nothing is ranked or saved.`, href: `/play/shared/${encodeURIComponent(g.token)}`, color: '#34d399',
    made: { def: g.def.id, ver: g.ver, token: g.token, maker: g.maker },
  };
}

/** The room's shelf: the shipped games, then (with the knob on) the approved made games. Off: PARTY_MODES itself. */
export function partyShelf(on: boolean, approved: ReadonlyArray<Parameters<typeof madePartyRow>[0]>): readonly PartyMode[] {
  if (!on || !approved.length) return PARTY_MODES;
  return [...PARTY_MODES, ...approved.map((g) => madePartyRow(g))];
}
