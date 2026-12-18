/**
 * lib/mp/match-core.ts — PURE async-multiplayer match logic.
 *
 * No DB / network / server-only imports — the routes AND the unit tests import
 * this same module (never fork a core). Covers challenge-code generation and
 * winner resolution from two final scores.
 */
import { isStakingPaused } from '../stakingPause';

// Unambiguous alphabet (no 0/O/1/I) so codes read cleanly aloud / over text.
export const MP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type MpOutcome = 'host' | 'guest' | 'tie';

/** Generate a shareable challenge code. */
export function generateMatchCode(len = 6, rnd: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < len; i++) out += MP_CODE_ALPHABET[Math.floor(rnd() * MP_CODE_ALPHABET.length)];
  return out;
}

/** Is a string a well-formed challenge code? */
export function isValidMatchCode(code: string): boolean {
  return /^[A-Z2-9]{4,10}$/.test((code || '').toUpperCase());
}

/**
 * Resolve the winner from two final scores. Higher score wins; equal is a tie.
 * Pure and total — non-finite inputs are treated as 0 so it can never throw.
 */
export function resolveOutcome(hostScore: number, guestScore: number): MpOutcome {
  const h = Number.isFinite(hostScore) ? hostScore : 0;
  const g = Number.isFinite(guestScore) ? guestScore : 0;
  if (h > g) return 'host';
  if (g > h) return 'guest';
  return 'tie';
}

/** Map an outcome to the winning user id (or null for a tie). */
export function winnerIdFor(outcome: MpOutcome, hostId: string, guestId: string | null): string | null {
  if (outcome === 'host') return hostId;
  if (outcome === 'guest') return guestId;
  return null;
}

/**
 * Curated score-based modes eligible for async challenges (higher score wins).
 * Quiz/co-op modes are intentionally excluded. Labels drive the lobby UI.
 */
export const MP_MODES: { key: string; label: string }[] = [
  // QA P1-27 (2026-09-27): the FIRST entry is the lobby's default (MP_CHALLENGE_MODES[0], the card editor's MP_MODES[0]),
  // and it was the retired sprint, labelled "The Track". A hub mode leads now ([DECISION-EJ] default: Flight Night).
  { key: 'dunk', label: 'Flight Night' },
  // NEW MODE (owner ask 2026-09-12): a time-attack course, so it stakes the same way every score run does.
  { key: 'aeroaces', label: 'Aero Aces' },
  { key: 'velocitykart', label: 'Velocity Kart' },
  { key: 'threepoint', label: 'Downtown' },
  { key: 'big-air', label: 'Stomp' },
  { key: 'snowboard', label: 'Gate Crasher' },
  { key: 'skateboard', label: 'Venice Lines' },
  { key: 'surf', label: 'The Break' },
  { key: 'golf', label: 'The Loop' },
  { key: 'baseball', label: 'Baseball' },   // BASEBALL-3INN: a 'baseball' challenge lands on /play/baseball, three innings
  { key: 'derby', label: 'Moonshot Derby' },   // DERBY-KEY (2026-10-23): the derby's own challenge, on its own session key
  { key: 'soccer', label: 'Twelve Yards' },
  { key: 'football', label: 'Breakaway' },
  { key: 'freerun', label: 'Free Run' },
  { key: 'tennis', label: 'Match Point' },
  { key: 'tiebreak', label: 'Tiebreak Blitz' },
  // pass 5: head-to-head modes join with their session score (rounds × 100 − rival rounds × 40 for fights; points for ball games)
  { key: 'karate-vs', label: 'Rival Rounds' },
  { key: 'onevone', label: 'Ones' },
  { key: 'threevthree', label: 'Threes' },
  { key: 'carnival', label: 'Game Night' },
  { key: 'volleyball', label: 'Beach Rally' },
  { key: 'dance', label: 'The Cypher' },
  // 2026-09-12: enabled score modes had no challenge at all, so a player could finish a GameShell run
  // and find nothing to stake it against. Their session keys are taken from what the hosts actually
  // post under, not guessed; non-GameShell camera flows stay out until they implement the same handoff.
  { key: 'karate', label: 'The Hundred' },
  { key: 'mixedcombat', label: "Ring's Edge" },
  // Prove It (/play/dunkduel) is the IRL camera flow and does not mount GameShell or honor ?c= yet.
  // Keep its Babylon mode in the registry/dev harness, but do not offer it as an async score challenge.
  { key: 'who-scene-it', label: 'Spot the Scene' },
  // REVIVED 2026-09-13 — the four that came back into the nav. The multiplayer contract is that an ENABLED
  // GameShell score mode can be staked against; a mode you can finish with nothing to challenge is a dead end, and
  // the contract test caught these the moment they were re-enabled. Still stakeable, no longer first (QA P1-27), and
  // the sprint carries its mode's name.
  { key: 'sprint', label: 'Beach Sprint' },
  { key: 'showdown', label: 'Showdown' },
  { key: 'duel', label: 'Duel' },
  { key: 'brainbrawl', label: 'Brain Brawl' },
];

/** The mode a new challenge starts on (the lobby, the card editor): the first entry, a hub mode. */
export const MP_DEFAULT_MODE = MP_MODES[0].key;

// Challenge key → the `mode` a GameSession is stored under (the GameShell prop). Measured 2026-09-04: twelve of the
// fourteen keys never matched a session mode, so best scores read 0 and those challenges settled as ties.
export const MP_SESSION_MODE: Record<string, string> = {
  dunk: 'dunkContest', threepoint: 'threePoint', 'big-air': 'bigAir', snowboard: 'snowboarding',
  skateboard: 'skateboarding', surf: 'surfing', golf: 'golf', baseball: 'baseball', derby: 'derby', soccer: 'soccer', football: 'football',
  freerun: 'freerun', tennis: 'tennis', tiebreak: 'tiebreak',
  'karate-vs': 'karateVersus', onevone: 'hoops1v1', threevthree: 'hoops3v3', carnival: 'carnival', volleyball: 'volleyball', dance: 'dance',
  karate: 'karateEndless', mixedcombat: 'mixedcombat', dunkduel: 'dunkduel', 'who-scene-it': 'whoSceneIt',
  aeroaces: 'aeroAces', velocitykart: 'velocityKart',
  sprint: 'sprint', showdown: 'showdown', duel: 'duel', brainbrawl: 'brainBrawl',
};
export function sessionModeFor(mpKey: string): string { return MP_SESSION_MODE[mpKey] ?? mpKey; }
const MP_MODE_KEYS = new Set(MP_MODES.map((m) => m.key));

/** Is a mode key eligible for an async challenge? */
export function isValidMpMode(mode: string): boolean {
  return MP_MODE_KEYS.has(mode);
}

/** Human label for a mode key (falls back to the raw key). */
export function mpModeLabel(mode: string): string {
  return MP_MODES.find((m) => m.key === mode)?.label ?? mode;
}

/**
 * MUSIC-SUITE P1 (2026-09-25, owner decision #9: "pause staking both now" — music AND dance out of friend challenges).
 * MP_MODES stays the list of modes a challenge key can NAME: the creator card editor, /api/v1/card and every existing
 * challenge's label read it, and a dance challenge posted before the pause still has to show as The Cypher and settle
 * (/api/v1/mp/join has no pause check; it locks no stake). Whether a NEW challenge may be CREATED — online
 * (/api/v1/mp/create) or pass-and-play (/api/v1/mp/local), both of which pay coins and the winner's shards — is this
 * question, answered by lib/stakingPause.ts through the key the challenge settles under (sessionModeFor). Music has
 * no challenge key today; if one is added while music is paused, it is refused here the same way.
 */
export function isMpChallengeOpen(mode: string): boolean {
  return isValidMpMode(mode) && !isStakingPaused(sessionModeFor(mode));
}

/** The modes the multiplayer lobby offers for a NEW challenge (MP_MODES minus the paused ones), in roster order. */
export const MP_CHALLENGE_MODES: { key: string; label: string }[] = MP_MODES.filter((m) => isMpChallengeOpen(m.key));

/** The challenge modes whose staking is paused — the lobby names them instead of dropping them silently. */
export const MP_PAUSED_MODES: { key: string; label: string }[] = MP_MODES.filter((m) => !isMpChallengeOpen(m.key));
