/**
 * lib/crews/model.ts — quality pass 20 (audit Phase 14): THE CREW MODEL. Pure: data in, a card out. No clock, no storage, no
 * switch, no network.
 *
 * A CREW IS NOT A NEW KIND OF GROUP. It is a squad or a team (lib/groups: one TrainingGroup row, its members, its colour key
 * and its home court) seen as a crew: the same name, the same members, plus a look and a standing in the city. Nothing here
 * adds a member, an invite, a message or a list of people (docs/DESIGN-CREWS-SOCIAL.md §2).
 *
 * WHAT THE CARD ADDS, and where each part comes from:
 *   · the name and the member COUNT: the group's own, as its page already shows them. No member's name is on the card.
 *   · the colour: one of the group's eight colour keys (lib/groups/types GROUP_COLORS). A closed set, no new colour.
 *   · the emblem: one of CREW_EMBLEMS, a closed list of twelve picture ids. No upload, nothing typed.
 *   · the home place: one of the city's places (lib/reputation/places.ts, handed in as data), from the group's own home
 *     court where one maps, or picked on this device.
 *   · the crew standing: the step the home place has for THE PLAYER ON THIS DEVICE. That is all a device can know today:
 *     reputation is kept per device (lib/reputation/store.ts), so no other member's step exists anywhere to read. The card
 *     says "1 of N members" in words and never shows a number of points.
 *   · the crew rivals: the city rivals this device already has (lib/reputation, roster characters, never real people),
 *     the ones whose home is the crew's home place first.
 */
import { GROUP_COLORS, type GroupColor, type GroupKind } from '@/lib/groups/types';
import { CREW_COPY } from './lines';

// ── the closed sets ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The colours a crew may wear: exactly the group colour keys, in their order. */
export const CREW_COLOURS: readonly GroupColor[] = Object.freeze(Object.keys(GROUP_COLORS) as GroupColor[]);
export const isCrewColour = (v: unknown): v is GroupColor => typeof v === 'string' && (CREW_COLOURS as readonly string[]).includes(v);

/** assumption: the twelve emblems. Plain objects of sport and weather; no letter, no number, no flag, no face, no hand sign. */
export const CREW_EMBLEMS = Object.freeze([
  { id: 'star', label: 'Star' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'flame', label: 'Flame' },
  { id: 'shield', label: 'Shield' },
  { id: 'crown', label: 'Crown' },
  { id: 'wave', label: 'Wave' },
  { id: 'mountain', label: 'Mountain' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'anchor', label: 'Anchor' },
  { id: 'compass', label: 'Compass' },
  { id: 'sun', label: 'Sun' },
] as const);
export type CrewEmblemId = (typeof CREW_EMBLEMS)[number]['id'];
export const CREW_EMBLEM_IDS: readonly CrewEmblemId[] = Object.freeze(CREW_EMBLEMS.map((e) => e.id));
export const isCrewEmblem = (v: unknown): v is CrewEmblemId => typeof v === 'string' && (CREW_EMBLEM_IDS as readonly string[]).includes(v);
/** The emblem a crew wears before anyone picks one. assumption. */
export const CREW_DEFAULT_EMBLEM: CrewEmblemId = 'star';

/**
 * assumption: where a group's home court (a lib/game-data VENUES key, stored as 'venue:<key>') stands in the city (a
 * lib/reputation/places.ts id). The two lists are different vocabularies; this is the one table that joins them. A venue not
 * here has no home place until one is picked.
 */
export const VENUE_HOME_PLACE: Readonly<Record<string, string>> = Object.freeze({
  dojo: 'cs.ringhall',
  octagon: 'cs.ringhall',
  venicebeach: 'com.courts',
  dunkduel: 'com.blossom',
  tenniscourt: 'fh.clay',
  skatepark: 'ven.skate',
  surfbreak: 'ven.skate',
  mountainslope: 'hp.lift',
  links: 'com.green',
  soccerstadium: 'fh.stadium',
  gridiron: 'fh.stadium',
  baseballpark: 'fh.ballpark',
  courtcarnival: 'sr.cypher',
});

/** assumption: the most rivals a crew card lists. */
export const CREW_RIVALS_MAX = 2;
/** The longest name the card draws (the team name rule's own limit, lib/groups/rules.ts). */
export const CREW_NAME_MAX = 32;
/** The most members a card will ever say (the team cap, lib/groups/types MAX_MEMBERS.team). */
export const CREW_MEMBERS_MAX = 60;
/** The reputation steps run 0..4 (lib/reputation REP_TIERS). */
export const CREW_TIER_MAX = 4;

// ── what goes in ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The group as its own page already holds it (lib/groups/view.ts GroupView / GroupSummary). Nothing about any member. */
export interface CrewSource {
  id: string;
  kind: GroupKind;
  name: string;
  color: string;
  /** How many members: a count, never the list. */
  members: number;
  /** The group's home court ('venue:<key>') and its name, when it has one. */
  homeCourt?: { ref: string; name: string } | null;
}

/** What this device picked for one crew (lib/crews/prefs.ts). Every field is optional and from a closed set. */
export interface CrewPrefs { colour?: GroupColor; emblem?: CrewEmblemId; homePlace?: string }

/** A city place, as data (lib/reputation/places.ts through lib/crews/rivalry.ts). */
export interface CrewPlace { id: string; name: string; district: string }

/** A city rival this device knows, as data. A roster character: never a real player. */
export interface CrewRivalFact { id: string; name: string; venue: string; href: string; heat: number; heatName: string }

/** What this device knows about reputation. `on` false = reputation is not counted: no standing, no rivals. */
export interface CrewRepRead {
  on: boolean;
  /** The step (0..4) of each place that knows the local player, by place id, and the step names. */
  placeTiers: Readonly<Record<string, number>>;
  tierNames: readonly string[];
  /** The live rivals, hottest first (empty when rivalries are off). */
  rivals: readonly CrewRivalFact[];
  /** A rival's home place id, by rival id. */
  rivalHomes: Readonly<Record<string, string>>;
}
export const NO_REP: CrewRepRead = Object.freeze({ on: false, placeTiers: Object.freeze({}), tierNames: Object.freeze([]), rivals: Object.freeze([]), rivalHomes: Object.freeze({}) });

// ── what comes out ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CrewStanding {
  /** 0..4 and its name. */
  tier: number;
  tierName: string;
  /** How many members' standing is in it (always 1 today: the local player) and how many members there are. */
  counted: number;
  of: number;
  words: string;
}
export interface CrewRivalView extends CrewRivalFact { atHome: boolean; rematch: string }

export interface CrewCardModel {
  id: string;
  kind: GroupKind;
  name: string;
  members: number;
  membersWords: string;
  colour: GroupColor;
  colourHex: string;
  emblem: CrewEmblemId;
  emblemLabel: string;
  /** The home place and where it came from: picked on this device, or the group's own home court. */
  home: { id: string; name: string; district: string; from: 'picked' | 'group' } | null;
  /** null = reputation is not counted on this device, or there is no home place. `standingWords` says which. */
  standing: CrewStanding | null;
  standingWords: string;
  rivals: CrewRivalView[];
}

const clampInt = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo);

/** The name as the card draws it: the group's own, whitespace folded, cut at the team name limit. Never altered otherwise. */
export function crewName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, CREW_NAME_MAX) : '';
  return s || CREW_COPY.title;
}

/** The city place a group's own home court maps to, or null. */
export function placeOfHomeCourt(ref: string | null | undefined, places: readonly CrewPlace[]): CrewPlace | null {
  if (typeof ref !== 'string' || !ref.startsWith('venue:')) return null;
  const key = ref.slice('venue:'.length);
  const id = Object.prototype.hasOwnProperty.call(VENUE_HOME_PLACE, key) ? VENUE_HOME_PLACE[key] : null;
  return (id && places.find((p) => p.id === id)) || null;
}

/** The crew's home place: the one picked on this device when it is a real place, else the group's own home court's. */
export function crewHome(src: Pick<CrewSource, 'homeCourt'>, prefs: CrewPrefs, places: readonly CrewPlace[]): CrewCardModel['home'] {
  const picked = prefs.homePlace ? places.find((p) => p.id === prefs.homePlace) : undefined;
  if (picked) return { id: picked.id, name: picked.name, district: picked.district, from: 'picked' };
  const own = placeOfHomeCourt(src.homeCourt?.ref, places);
  return own ? { id: own.id, name: own.name, district: own.district, from: 'group' } : null;
}

/**
 * The crew standing: a BOUNDED read of the members' reputation that this device can know. Today that is one member, the local
 * player, at the crew's home place. The step is clamped to 0..4; the points are never read here at all.
 */
export function crewStanding(members: number, homeId: string | null, rep: CrewRepRead): CrewStanding | null {
  if (!rep.on || !homeId) return null;
  const tier = clampInt(rep.placeTiers[homeId], 0, Math.min(CREW_TIER_MAX, Math.max(0, rep.tierNames.length - 1)));
  const of = clampInt(members, 1, CREW_MEMBERS_MAX);
  return { tier, tierName: rep.tierNames[tier] ?? '', counted: 1, of, words: CREW_COPY.standingOne(of) };
}

/** The crew rivals: this device's live city rivals, the ones at home at the crew's home place first, CREW_RIVALS_MAX at most. */
export function crewRivals(homeId: string | null, rep: CrewRepRead, on: boolean): CrewRivalView[] {
  if (!on || !rep.on) return [];
  return rep.rivals
    .map((r, i) => ({ r, i, atHome: !!homeId && rep.rivalHomes[r.id] === homeId }))
    .sort((a, b) => Number(b.atHome) - Number(a.atHome) || a.i - b.i)
    .slice(0, CREW_RIVALS_MAX)
    .map(({ r, atHome }) => ({ ...r, heat: clampInt(r.heat, 0, 5), atHome, rematch: CREW_COPY.rematch(r.venue) }));
}

/** The whole card. `identityOn` false = the group's own colour and the default emblem, whatever the device holds. */
export function crewCard(
  src: CrewSource, prefs: CrewPrefs, places: readonly CrewPlace[], rep: CrewRepRead,
  flags: { identityOn: boolean; rivalryOn: boolean } = { identityOn: false, rivalryOn: false },
): CrewCardModel {
  const p: CrewPrefs = flags.identityOn ? prefs : {};
  const colour: GroupColor = isCrewColour(p.colour) ? p.colour : isCrewColour(src.color) ? src.color : CREW_COLOURS[0];
  const emblem: CrewEmblemId = isCrewEmblem(p.emblem) ? p.emblem : CREW_DEFAULT_EMBLEM;
  const members = clampInt(src.members, 0, CREW_MEMBERS_MAX);
  const home = crewHome(src, p, places);
  const standing = crewStanding(members, home?.id ?? null, rep);
  return {
    id: src.id, kind: src.kind === 'team' ? 'team' : 'squad', name: crewName(src.name), members, membersWords: CREW_COPY.members(members),
    colour, colourHex: GROUP_COLORS[colour], emblem, emblemLabel: CREW_EMBLEMS.find((e) => e.id === emblem)!.label,
    home, standing,
    standingWords: standing ? standing.words : !rep.on ? CREW_COPY.standingOff : CREW_COPY.standingNoHome,
    rivals: crewRivals(home?.id ?? null, rep, flags.rivalryOn),
  };
}
