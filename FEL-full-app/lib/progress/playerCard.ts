/**
 * lib/progress/playerCard.ts — quality pass 5, item #51: THE PLAYER CARD. The builder character's look, the build label and the best
 * results, PRIVATE BY DEFAULT, shared only after an opt-in, with NO PERSONAL DETAILS.
 *
 * (The Creator Card at /card/<slug> is a different thing: a public page with a display name, for verified adults who publish it.
 * This card has no page, no slug and no name.)
 *
 * NO PERSONAL DETAILS, BY CONSTRUCTION. The card is rebuilt field by field from a fixed list (PLAYER_CARD_FIELDS). Nothing typed by a
 * person can reach it: the position is one of three, the look's colours are hex swatches, the hair style is one of the catalogue's
 * names, a worn item's name is read from the catalogue by its id, numbers are bounded. The jersey NAME PLATE is never read (a plate
 * is usually a name). There is no field for a name, a place, an age, a birth year, an email, a photo or a link. The playing height
 * (a builder choice) shows on the device and is left out of what is shared.
 *
 * PRIVATE BY DEFAULT. The card is drawn on the device from data the device already holds. Nothing is uploaded: there is no card
 * table and no card route. Sharing hands the card's own words to the phone's share sheet (or the clipboard), and only when ALL hold:
 *   1. the switch progress.playerCard is on (the component's check);
 *   2. the account is a verified adult (`adult === true`; a teen, an under-13 and an unknown age can never share: owner rule, "under
 *      18 the look stays on the device", docs/OWNER-DECISIONS.md, lib/creator/lookPrivacy.ts);
 *   3. the player ticked the opt-in on this device (off until ticked; unticking closes it again).
 *
 * Pure but for the two opt-in storage helpers. No network.
 */
import { HAIR_STYLES, SLOTS, getWearable, wearableLabel, type WearableSlot } from '@/lib/closet/wearable-catalog';
import { HOOPS_POSITIONS, HOOPS_RATING_IDS, POSITION_LABEL, RATING_LABEL, heightLabel, type HoopsPosition, type HoopsRatingId } from '@/lib/babylon/hoops/ratings';
import { GRADE_LETTERS, type GradeLetter } from '@/lib/performance-grade/scale';

/** The modes whose results the card can show, and what each is called on it. */
export const CARD_MODE_LABEL: Readonly<Record<string, string>> = {
  hoops1v1: '1v1', hoops3v3: '3v3', threePoint: '3-point contest', dunkContest: 'Dunk contest',
};
export const CARD_MODES: readonly string[] = Object.keys(CARD_MODE_LABEL);

export interface PlayerCardData {
  v: 1;
  /** "Wing · Shooting build": the position and the build's highest rating. Null before a build exists. */
  buildLabel: string | null;
  /** The builder's playing height, for the device only (never in the shared words). */
  playingHeight: string | null;
  look: {
    skinTone: string | null;
    hairColor: string | null;
    hairStyle: string | null;
    jerseyNumber: number | null;
    worn: { slot: WearableSlot; name: string; accent: string }[];
  };
  /** The best accepted score per mode this device has seen. */
  bests: { mode: string; label: string; score: number }[];
  /** The last Performance Grade per mode on this device. */
  grades: { mode: string; label: string; letter: GradeLetter }[];
}

/** Every key the card may carry, at every depth. The test walks a built card against this list. */
export const PLAYER_CARD_FIELDS: readonly string[] = [
  'v', 'buildLabel', 'playingHeight', 'look', 'skinTone', 'hairColor', 'hairStyle', 'jerseyNumber', 'worn', 'slot', 'name', 'accent',
  'bests', 'grades', 'mode', 'label', 'score', 'letter',
];

/** Words that must never be a key on the card (the test also feeds them in as input and checks they do not come out). */
export const PERSONAL_KEYS: readonly string[] = [
  'displayName', 'username', 'firstName', 'lastName', 'plate', 'email', 'phone', 'city', 'state', 'country', 'location', 'school', 'team',
  'age', 'dob', 'dobYear', 'birthYear', 'birthday', 'photo', 'avatarUrl', 'userId', 'slug', 'refCode',
];

export const PLAYER_CARD_COPY = {
  title: 'Player card',
  private: 'Only you can see this card. It stays on this device.',
  optIn: 'Let me share this card',
  optInAbout: 'Sharing sends the build, the look and the results below. It never includes your name, where you are or your age.',
  share: 'Share card',
  shared: 'Shared.',
  copied: 'Copied. Paste it where you want to share it.',
  notForYou: 'Sharing is for adult accounts. Your card stays on this device.',
  noBuild: 'Make your build to fill this card.',
  noResults: 'Play a game to add your best results.',
  shareTitle: 'My FEL player card',
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (v: unknown): string | null => (typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : null);

export interface PlayerCardInput {
  /** The hoops build as the builder shows it (lib/creator/hoops/hoopsBuild.ts HoopsView), or null. */
  build?: { position?: unknown; heightIn?: unknown; ratings?: unknown } | null;
  /** The look the device holds (lib/creator/localLook.ts StoredLook), or null. Read field by field; the plate is never read. */
  look?: { face?: unknown; equipped?: unknown; jersey?: unknown } | null;
  /** Best scores per mode (lib/progress/challenges.ts ChallengeState.bests). */
  bests?: Readonly<Record<string, unknown>> | null;
  /** Last grades per mode (lib/performance-grade/store.ts). */
  grades?: Readonly<Record<string, { letter?: unknown } | null | undefined>> | null;
}

function buildLabelOf(b: PlayerCardInput['build']): { label: string | null; height: string | null } {
  if (!b || !(HOOPS_POSITIONS as readonly unknown[]).includes(b.position)) return { label: null, height: null };
  const r = (b.ratings && typeof b.ratings === 'object' ? b.ratings : {}) as Record<string, unknown>;
  let top: HoopsRatingId | null = null, best = -Infinity;
  for (const id of HOOPS_RATING_IDS) { const v = r[id]; if (typeof v === 'number' && Number.isFinite(v) && v > best) { best = v; top = id; } }
  const pos = POSITION_LABEL[b.position as HoopsPosition];
  const h = b.heightIn;
  return {
    label: top ? `${pos} · ${RATING_LABEL[top]} build` : pos,
    height: typeof h === 'number' && Number.isInteger(h) && h >= 48 && h <= 96 ? heightLabel(h) : null,
  };
}

/** Pure: the card, rebuilt from the fixed list. Anything not on the list is dropped; anything free-typed is never read. */
export function buildPlayerCard(input: PlayerCardInput): PlayerCardData {
  const { label, height } = buildLabelOf(input.build ?? null);
  const face = (input.look?.face && typeof input.look.face === 'object' ? input.look.face : {}) as Record<string, unknown>;
  const equipped = (input.look?.equipped && typeof input.look.equipped === 'object' ? input.look.equipped : {}) as Record<string, unknown>;
  const jersey = (input.look?.jersey && typeof input.look.jersey === 'object' ? input.look.jersey : {}) as Record<string, unknown>;
  const worn: PlayerCardData['look']['worn'] = [];
  for (const slot of SLOTS) {
    const id = equipped[slot];
    const w = typeof id === 'string' ? getWearable(id) : null;
    if (w && w.slot === slot) worn.push({ slot, name: wearableLabel(w), accent: w.accent });
  }
  const n = jersey.number;
  const bests: PlayerCardData['bests'] = [];
  const grades: PlayerCardData['grades'] = [];
  for (const mode of CARD_MODES) {
    const s = input.bests?.[mode];
    if (typeof s === 'number' && Number.isFinite(s) && s > 0 && s <= 100_000) bests.push({ mode, label: CARD_MODE_LABEL[mode], score: Math.floor(s) });
    const letter = input.grades?.[mode]?.letter;
    if (typeof letter === 'string' && (GRADE_LETTERS as readonly string[]).includes(letter)) grades.push({ mode, label: CARD_MODE_LABEL[mode], letter: letter as GradeLetter });
  }
  return {
    v: 1,
    buildLabel: label,
    playingHeight: height,
    look: {
      skinTone: hex(face.skinTone),
      hairColor: hex(face.hairColor),
      hairStyle: typeof face.hairStyle === 'string' && HAIR_STYLES.includes(face.hairStyle) ? face.hairStyle : null,
      jerseyNumber: typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 99 ? n : null,
      worn,
    },
    bests,
    grades,
  };
}

/** Pure: the words a share sends. The build, what is worn, the results. No height, no link, nothing else. */
export function playerCardShareText(card: PlayerCardData): string {
  const lines: string[] = [PLAYER_CARD_COPY.shareTitle];
  if (card.buildLabel) lines.push(card.buildLabel);
  if (card.look.worn.length) lines.push(`Wearing: ${card.look.worn.map((w) => w.name).join(', ')}`);
  if (card.bests.length) lines.push(`Best: ${card.bests.map((b) => `${b.label} ${b.score}`).join(' · ')}`);
  if (card.grades.length) lines.push(`Grades: ${card.grades.map((g) => `${g.label} ${g.letter}`).join(' · ')}`);
  return lines.join('\n');
}

export interface ShareGate {
  /** A verified adult, as the server answered it (lib/privacy/verifiedAdult.ts). Anything but `true` is no. */
  adult: unknown;
  /** The player's opt-in on this device. Anything but `true` is no. */
  optIn: unknown;
}

/** Pure: may this card be shared right now? */
export function canSharePlayerCard(g: ShareGate): boolean {
  return g.adult === true && g.optIn === true;
}

export type ShareOutcome = 'shared' | 'copied' | 'blocked' | 'failed';

/**
 * Share the card's words, or do nothing. `send` is the phone's share sheet (navigator.share) and `copy` the clipboard; neither is
 * called unless the gate is open. Never throws.
 */
export async function sharePlayerCard(
  card: PlayerCardData, gate: ShareGate,
  io: { send?: ((d: { title: string; text: string }) => Promise<void>) | null; copy?: ((text: string) => Promise<void>) | null },
): Promise<ShareOutcome> {
  if (!canSharePlayerCard(gate)) return 'blocked';
  const text = playerCardShareText(card);
  try {
    if (io.send) { await io.send({ title: PLAYER_CARD_COPY.shareTitle, text }); return 'shared'; }
    if (io.copy) { await io.copy(text); return 'copied'; }
  } catch { /* the sheet was closed or the clipboard refused */ }
  return 'failed';
}

// ── the opt-in, on this device (off until ticked) ──────────────────────────────────────────────────────────────────────────────
export const PLAYER_CARD_OPT_IN_KEY = 'fel.playerCard.share.v1';

export interface CardStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

function browserStore(): CardStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

/** True only when this device stored an explicit yes. Missing, junk and blocked storage all read as no. */
export function readShareOptIn(st: CardStorage | null = browserStore()): boolean {
  try { return st?.getItem(PLAYER_CARD_OPT_IN_KEY) === '1'; } catch { return false; }
}

export function writeShareOptIn(on: boolean, st: CardStorage | null = browserStore()): void {
  try { st?.setItem(PLAYER_CARD_OPT_IN_KEY, on ? '1' : '0'); } catch { /* blocked storage: the opt-in stays off, which is the safe side */ }
}
