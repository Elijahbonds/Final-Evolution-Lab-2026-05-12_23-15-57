// RIVALS-ONE (lane/cast-24, 2026-12-25; owner: "All new bodies everywhere, no more weak models"): the 24 opponents as finished bodies, built by the
// same command as hero-one and cast-one (scripts/avatar/hero-one/, specs/rivals/<name>.json) on the same 22 joints. Who plays is still decided by
// athleteRoster.ts; this only says which file that person is made of, and which of the game's own hair styles goes on. `art.rivalsOne` 0 = never:
// nothing here runs past the knob's read, no file is fetched and every opponent is as before. A person without a finished body yet, or whose
// file will not load, wears today's. Kit colours are the file's own; a phone gets the phone's file.
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';
import { HERO_ONE_CAN, type HeroCan } from './heroOneWho';
import { LOCKED_MODES } from './playerBody';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import type { AccessoryId, Side } from './accessories';

/** art.rivalsOne: 1 = opponents who have a finished body play in it; 0 = as before. Waits for the owner's look. */
export const RIVALS_ONE = 0;
export function readRivalsOne(): number { const u = urlLook('art.rivalsOne'); return u !== null && Number.isFinite(u) ? u : feel('art.rivalsOne', RIVALS_ONE); }

/** Where they may play: basketball, because the finished bodies wear a basketball kit. Other sports dress their people from the kit system, which
 *  these bodies do not take yet. The dunk contests are left out: they are locked (playerBody.ts LOCKED_MODES, Karate Endless with them). */
export const RIVALS_ONE_MODES: readonly string[] = ['onevone', 'threevthree', 'threepoint'];
/** art.storyOne: the same bodies for the people of the story (the partner who walks with you, the person in the Sanctuary); 0 = as before. Waits for the owner's look.
 *  The partner is dealt from the whole roster and changes from visit to visit, so whoever has no finished body yet keeps today's. */
export const STORY_ONE = 0;
export function readStoryOne(): number { const u = urlLook('art.storyOne'); return u !== null && Number.isFinite(u) ? u : feel('art.storyOne', STORY_ONE); }
export const STORY_ONE_MODES: readonly string[] = ['adventure', 'sanctuary'];
export function storyOneHere(mode: string | null | undefined, on: number): boolean { return on >= 0.5 && !!mode && STORY_ONE_MODES.includes(mode) && !LOCKED_MODES.includes(mode); }
/** Pieces cut from this body's own skin when it is dressed (finishedAcc.ts): what, in which colour, and on which arm the one-sided ones go. */
export interface Signature { items: readonly AccessoryId[]; accent: string; side: Side }
export interface RivalLook { sex: 'man' | 'woman'; /** the body's own skin tone, so the paint leaves it as it was made */ skin: string; hair: string; /** a cut only opponents wear, in place of `hair` (creator/hair/fineStyles OPPONENT_STYLES) */ cut?: string; hairColour: string; beard?: string; /** the pieces he is known by, as today's file carries them (its `look` extra, scripts/avatar/rivalWear.mts) */ wears: Signature }
/** The looks as planned; a person joins the game's list below once their files are in public/models/rivals-one/. */
export const RIVAL_PLANS: Readonly<Record<string, RivalLook>> = {
  tusk: { sex: 'man', skin: '#6B432D', hair: 'Buzz', hairColour: '#0B0B0B', beard: 'full', wears: { items: ['chain'], accent: '#f1a208', side: 'Right' } },
  wisp: { sex: 'woman', skin: '#E6B596', hair: 'Long Layered', hairColour: '#17110E', wears: { items: [], accent: '#2a9d8f', side: 'Left' } },
  fable: { sex: 'man', skin: '#E2B291', hair: 'Cropped', hairColour: '#8E8C88', wears: { items: [], accent: '#1d3557', side: 'Right' } },
  // assumption: the nearest style of the game's own hair library to what each wears today; the colour is today's own, read off that body's hair picture
  ace: { sex: 'man', skin: '#5F3F2E', hair: 'Waves', hairColour: '#0B0B0B', wears: { items: ['headband', 'wristbands'], accent: '#e63946', side: 'Right' } },
  blaze: { sex: 'man', skin: '#F0B091', hair: 'Taper', hairColour: '#17110E', wears: { items: ['armsleeve'], accent: '#111418', side: 'Right' } },
  bolt: { sex: 'man', skin: '#DBAE8F', hair: 'Drop Fade', hairColour: '#17110E', wears: { items: ['headband'], accent: '#111418', side: 'Right' } },
  colt: { sex: 'man', skin: '#D9AC8E', hair: 'Twists', cut: 'Short Twists', hairColour: '#E6D9C4', wears: { items: ['chain'], accent: '#f1a208', side: 'Left' } },
  dash: { sex: 'man', skin: '#6D442D', hair: 'Fade', hairColour: '#492F27', wears: { items: ['headband', 'armsleeve'], accent: '#8d5bd6', side: 'Right' } },
  echo: { sex: 'woman', skin: '#6F4230', hair: 'Box Braids', hairColour: '#0B0B0B', wears: { items: ['wristbands'], accent: '#f1a208', side: 'Right' } },
  grit: { sex: 'man', skin: '#7C503A', hair: 'Buzz', hairColour: '#0B0B0B', wears: { items: ['armsleeve', 'legsleeve'], accent: '#111418', side: 'Right' } },
  halo: { sex: 'woman', skin: '#E5B89D', hair: 'Ponytail', cut: 'Full Ponytail', hairColour: '#553927', wears: { items: ['headband'], accent: '#f1a208', side: 'Right' } },
  jinx: { sex: 'man', skin: '#F0B498', hair: 'Swept', hairColour: '#2F2C27', wears: { items: ['armsleeve'], accent: '#111418', side: 'Right' } },
  kite: { sex: 'woman', skin: '#E5B492', hair: 'Bun', cut: 'Full Bun', hairColour: '#563125', wears: { items: ['headband', 'wristbands'], accent: '#111418', side: 'Left' } },
  lux: { sex: 'man', skin: '#60402D', hair: 'Afro', hairColour: '#0B0B0B', wears: { items: ['headband', 'chain'], accent: '#e63946', side: 'Right' } },
  mako: { sex: 'man', skin: '#E5B391', hair: 'Cropped', hairColour: '#0B0B0B', wears: { items: ['legsleeve'], accent: '#1d3557', side: 'Right' } },
  nyx: { sex: 'woman', skin: '#6F402C', hair: 'Braided Ponytail', cut: 'Two Braids', hairColour: '#0B0B0B', wears: { items: ['armsleeve'], accent: '#111418', side: 'Left' } },
  orbit: { sex: 'man', skin: '#E19669', hair: 'Buzz', hairColour: '#492F27', wears: { items: [], accent: '#e76f51', side: 'Right' } },
  quill: { sex: 'woman', skin: '#E5AE93', hair: 'Bob', hairColour: '#9B9484', wears: { items: ['wristbands'], accent: '#e76f51', side: 'Right' } },
  rook: { sex: 'man', skin: '#E6A47A', hair: 'Cropped', hairColour: '#2A1A12', wears: { items: ['headband'], accent: '#457b9d', side: 'Right' } },
  sol: { sex: 'man', skin: '#E2AF8F', hair: 'Wavy', hairColour: '#0B0B0B', wears: { items: ['wristbands', 'armsleeve'], accent: '#111418', side: 'Right' } },
  umber: { sex: 'woman', skin: '#70432F', hair: 'Afro', cut: 'Short Afro', hairColour: '#0B0B0B', wears: { items: ['headband'], accent: '#e63946', side: 'Right' } },
  volt: { sex: 'man', skin: '#DBAC8F', hair: 'Taper', hairColour: '#4B3D31', wears: { items: ['armsleeve', 'legsleeve'], accent: '#2a9d8f', side: 'Right' } },
  yara: { sex: 'woman', skin: '#C28C71', hair: 'Braided Ponytail', hairColour: '#17110E', wears: { items: ['wristbands'], accent: '#457b9d', side: 'Right' } },
  zeal: { sex: 'man', skin: '#E4B38F', hair: 'Swept', hairColour: '#B62756', wears: { items: ['chain', 'wristbands'], accent: '#e63946', side: 'Right' } },
};
/** Only people whose files are there. The tests hold the two together. */
export const RIVALS_BUILT: readonly string[] = ['tusk', 'wisp', 'fable', 'grit', 'echo', 'blaze', 'ace', 'bolt', 'colt', 'dash', 'halo', 'jinx', 'kite', 'nyx', 'umber'];
export const RIVAL_LOOKS: Readonly<Record<string, RivalLook>> = Object.fromEntries(RIVALS_BUILT.map((k) => [k, RIVAL_PLANS[k]]));
const DIR = '/models/rivals-one/', TODAY = /^\/models\/rivals\/([a-z]+)\.glb$/, MINE = /^\/models\/rivals-one\/([a-z]+)\/\1(?:\.mobile)?\.glb$/;
/** Pure: the finished file for one of today's opponents, or null (knob off, another sport, nobody built yet, any other body). */
export function rivalOneUrl(url: string | null | undefined, mode: string | null | undefined, tier: string | null | undefined, on: number, story = 0): string | null {
  const here = !!mode && ((on >= 0.5 && RIVALS_ONE_MODES.includes(mode)) || storyOneHere(mode, story));
  const key = here && url && !LOCKED_MODES.includes(mode!) ? TODAY.exec(url)?.[1] : undefined;
  return key && RIVAL_LOOKS[key] ? `${DIR}${key}/${key}${tier === 'mobile' ? '.mobile' : ''}.glb` : null;
}
export function rivalOneKey(url: string | null | undefined): string | null { const k = url ? MINE.exec(url)?.[1] : undefined; return k && RIVAL_LOOKS[k] ? k : null; }

/** What dressHeroOne needs to put the hair on: a look with nothing else chosen, so the kit stays as made. */
/** `accent`: the colour the match gives this person's pieces today (kitPalettes fitForName), which today's body wears instead of its own. */
export function rivalIdentity(key: string, accent?: string | null): (PlayerIdentity & { signature: Signature; cut?: string }) | null {
  const l = RIVAL_LOOKS[key]; if (!l) return null;
  const creator = l.beard ? { creator: { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: { beard: l.beard } } } : {};
  return { ...identityFrom({ look: { face: { skinTone: l.skin, hairStyle: l.hair, hairColor: l.hairColour, ...creator } } }, { body: l.sex === 'woman' ? 'kit-female' : 'kit-male' } as Parameters<typeof identityFrom>[1], null), accessories: l.wears.items, signature: accent ? { ...l.wears, accent } : l.wears, ...(l.cut ? { cut: l.cut } : {}) };
}
/** An opponent's file carries no hair of its own, so every style is built by the game. */
export const RIVAL_CAN: HeroCan = { ...HERO_ONE_CAN, ownHair: '' };
