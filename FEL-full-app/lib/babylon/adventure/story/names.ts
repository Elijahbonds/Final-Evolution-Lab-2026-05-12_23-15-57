/**
 * The story's names, as the owner picked them (owner 2026-12-03 22:39 UTC, card v14; docs/OWNER-DECISIONS.md and
 * docs/STORY-PROPOSALS-2026-12.md §1). One place for every name a player reads; the data and the code take them from here.
 *
 * DISPLAY TEXT ONLY. Every id and key stays as it was (`hub`, `w1`, `gate.w1`, `wisp`, `champion`, `boss.ch1`, `cinderpup`,
 * `bolt.fire`, `story.gate`, the cast ids `guide` / `warden`, the chapter file `01-first-gate`), so a save written before the
 * names keeps loading and resuming exactly as it did.
 *
 * THE GUARDS. Before the card, every validator said "a name must stay `[PLACEHOLDER]` until the owner names it". They now say
 * "a name is `[PLACEHOLDER]`, or it is one the owner picked": `isOwnerName()`. A name nobody picked still fails, so an agent
 * cannot slip a name of its own past them (names.test.ts holds that with mutation checks). A name the owner has not given yet
 * (the move names, the A2 monsters, the Battle Royale's landmarks, the real-life slots) keeps its `[PLACEHOLDER]` mark.
 *
 * IP LINE (docs/ADVENTURE-PLAN.md "The IP line (strict)"): every name here is original; none is taken from a feel reference.
 * Pure: no imports.
 */

/** The card the names (and Chapter 1's words) were approved on. A chapter that is not a placeholder names it (format.ts). */
export const OWNER_CARD_V14 = 'owner 2026-12-03 (card v14)';
/** Every owner card a chapter may cite as its approval. */
export const OWNER_CARDS: readonly string[] = [OWNER_CARD_V14];

/** The story's own names (STORY-PROPOSALS §1.1–§1.10, §1.13). */
export const STORY_NAMES = Object.freeze({
  /** The mode (the page said "The Adventure"). */
  mode: 'Open Run',
  /** The hub (the data said "The Hub"). */
  hub: 'Crossroads Court',
  /** The hub's three gates and their worlds. */
  world1: 'Stonerise',
  world2: 'Stormside Courts',
  world3: 'The Lantern Gym',
  /** Chapter 1's title. */
  chapter1: 'Chapter 1 — Where You Go, I Go',
  /** The two speakers. */
  guide: 'The Lamplighter',
  warden: 'The Stillwarden',
  /** Chapter 1's mid-boss (the data said "Champion"). */
  midBoss: 'Stonebanner',
  /** Chapter 1's boss is the warden himself (the data said "Chapter 1 Warden"). */
  boss: 'The Stillwarden',
  /** The light spirits on the chain: "Glints", one of them a Glint. */
  lightSpirits: 'Glints',
  lightSpirit: 'Glint',
  /** The Venice story gate (the data said "The Story Gate"). */
  storyGate: 'The Lamplit Gate',
} as const);

/** The three partner creatures, by the Garden's species id (STORY-PROPOSALS §1.11). Their stages keep the Garden's labels. */
export const SPECIES_NAMES: Readonly<Record<string, string>> = Object.freeze({
  cinderpup: 'Hearthpup',
  strideraptor: 'Skipwing',
  gardenite: 'Mossbud',
});

/** The spells, by spell id: the court words (STORY-PROPOSALS §1.12, option 1). */
export const SPELL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  'bolt.fire': 'Hot Hand',
  'bolt.water': 'Splash',
  'bolt.earth': 'Hard Screen',
  'bolt.wind': 'Outlet',
  'bolt.lightning': 'Snap Pass',
  'bolt.ice': 'Ice Water',
  'bolt.light': 'Spotlight',
  'bolt.shadow': 'No-Look',
  'mind.telekinesis': 'Pick Up',
  'mind.slowTime': 'Timeout',
  'mind.barrier': 'Hands Up',
  'mind.foresight': 'Read the Floor',
  'partner.surge': 'Give and Go',
  'partner.burst': 'Alley-Oop',
});

const OWNER_NAMES: ReadonlySet<string> = new Set<string>([
  ...Object.values(STORY_NAMES), ...Object.values(SPECIES_NAMES), ...Object.values(SPELL_NAMES),
]);

/** A name the owner picked (exactly as written here). */
export function isOwnerName(name: unknown): boolean { return typeof name === 'string' && OWNER_NAMES.has(name); }

/** The guards' rule: a name is still `[PLACEHOLDER]`, or it is one the owner picked. Anything else is an agent's name and fails. */
export function namedOrPlaceholder(name: unknown): name is string {
  return typeof name === 'string' && (name.startsWith('[PLACEHOLDER]') || isOwnerName(name));
}
