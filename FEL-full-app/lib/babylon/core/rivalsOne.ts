// RIVALS-ONE (lane/cast-24, 2026-12-25; owner: "All new bodies everywhere, no more weak models"): the 24 opponents as finished bodies, built by the
// same command as hero-one and cast-one (scripts/avatar/hero-one/, specs/rivals/<name>.json) on the same 22 joints. Who plays is still decided by
// athleteRoster.ts; this only says which file that person is made of, and which of the game's own hair styles goes on. `art.rivalsOne` 0 = never:
// nothing here runs past the knob's read, no file is fetched and every opponent is as before. A person without a finished body yet, or whose
// file will not load, wears today's. Kit colours are the file's own; a phone gets the phone's file.
import { feel } from '../../feel-panel/feel';
import { urlLook } from '../scene/QualityTier';
import { light, screen, skinDeep } from '../../closet/skinColour';
import { FREE_ITEMS } from '../../closet/ownership';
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
export interface Signature { items: readonly AccessoryId[]; accent: string; side: Side; /** the arm sleeve's own colour, whatever the match gives the band; none: a dark one */ sleeve?: string }
export interface RivalLook { sex: 'man' | 'woman'; /** the body's own skin tone, so the paint leaves it as it was made */ skin: string; hair: string; /** a cut only opponents wear, in place of `hair` (creator/hair/fineStyles OPPONENT_STYLES) */ cut?: string; hairColour: string; beard?: string; /** the arm sleeve's own colour, where today's is not the dark one */ sleeve?: string; /** the shoes' own colour, where today's are dark (the four people of the story: one pair in both places) */ shoes?: string; /** the shirt's colour on the courts, where one colour cannot be today's under both lights (the file has the story's) */ court?: string; /** the pieces he is known by, as today's file carries them (its `look` extra, scripts/avatar/rivalWear.mts) */ wears: Signature }
/** art.rivalTone: whose skin the finished opponents and the story's partners wear. 0 = the roster's own tone, 1 = the tone that comes nearest today's body on the court, .5 = halfway:
 *  the owner, 2026-12-31, asked about all 24: "Halfway". */
export const RIVAL_TONE = 0.5;
export function readRivalTone(): number { const u = urlLook('art.rivalTone'); return u !== null && Number.isFinite(u) ? u : feel('art.rivalTone', RIVAL_TONE); }
/** The tone that is SEEN halfway on a finished body: measured in the 1v1's own light on a phone (2026-12-31), cheek and shin of today's body and of the new one in the roster's tone, the middle of
 *  the two as the eye counts lightness and colour, and what the tone has to be for that. Not the middle of two file colours: today's legs are far darker and redder than the tone they are made from. */
export const HALF_TONE: Readonly<Record<string, string>> = {
  grit: '#653E2C', nyx: '#613322', blaze: '#DF9979', ace: '#482B1E', umber: '#5F3121', bolt: '#C38E6F', echo: '#5D2F1F', tusk: '#5B311F', wisp: '#DAA485', fable: '#CE9777',
  colt: '#C49073', dash: '#583221', halo: '#D7A387', jinx: '#E19E81', kite: '#D8A07E', lux: '#462A1D', mako: '#CF9674', orbit: '#CB794E', quill: '#D7997E',
};
/** Somebody not built yet, so not measured: what the measured ones needed, by how light the tone is (share of red, green and blue kept at 0.08 of the light and under, and at 0.5 and over). */
const HALF_DEEP = [0.67, 0.56, 0.54], HALF_LIGHT = [0.84, 0.73, 0.68];
/** Pure: this person's skin at `t` (0 the roster's, .5 halfway, 1 today's), as light is mixed. */
export function rivalTone(key: string, t: number): string {
  const own = RIVAL_PLANS[key].skin, k = Math.min(1, Math.max(0, t)); if (!(k > 0)) return own;
  const c = (h: string): number[] => [1, 3, 5].map((i) => light(parseInt(h.slice(i, i + 2), 16) / 255)), o = c(own), l = 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2], u = Math.min(1, Math.max(0, (l - 0.08) / 0.42));
  const half = HALF_TONE[key] ? c(HALF_TONE[key]) : o.map((v, i) => v * (HALF_DEEP[i] + (HALF_LIGHT[i] - HALF_DEEP[i]) * u));
  const deep = skinDeep(o.map((v, i) => v * (half[i] / v) ** (2 * k)) as [number, number, number]);   // the deepest keep the lift the owner chose for a player's deep skin (2026-12-30): never darker than that
  return '#' + deep.map((v) => Math.round(255 * screen(Math.min(1, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
/** Today's dark trainers. assumption: by eye beside today's. */
const SHOES = '#1B1B1F';
/** In the story today's bands are cream, whatever the person's colour: the match's accent read as orange there on the finished bodies (the coordinator, 2026-12-31). The same cream as Nyx's sleeve. */
export const STORY_BAND = '#EBD29A';
/** The looks as planned; a person joins the game's list below once their files are in public/models/rivals-one/. */
export const RIVAL_PLANS: Readonly<Record<string, RivalLook>> = {
  tusk: { sex: 'man', skin: '#6B432D', hair: 'Buzz', hairColour: '#0B0B0B', beard: 'full', wears: { items: ['chain'], accent: '#f1a208', side: 'Right' } },
  wisp: { sex: 'woman', skin: '#E6B596', hair: 'Long Layered', hairColour: '#17110E', wears: { items: [], accent: '#2a9d8f', side: 'Left' } },
  fable: { sex: 'man', skin: '#E2B291', hair: 'Cropped', hairColour: '#8E8C88', wears: { items: [], accent: '#1d3557', side: 'Right' } },
  // assumption: the nearest style of the game's own hair library to what each wears today; the colour is today's own, read off that body's hair picture
  ace: { sex: 'man', skin: '#5F3F2E', hair: 'Waves', hairColour: '#0B0B0B', wears: { items: ['headband', 'wristbands'], accent: '#e63946', side: 'Right' } },
  blaze: { sex: 'man', skin: '#F0B091', hair: 'Taper', hairColour: '#17110E', wears: { items: ['armsleeve'], accent: '#111418', side: 'Right' } },
  bolt: { sex: 'man', skin: '#DBAE8F', hair: 'Swept', cut: 'Combed Back', hairColour: '#0B0B0B', shoes: SHOES, wears: { items: ['headband'], accent: '#111418', side: 'Right' } },
  colt: { sex: 'man', skin: '#D9AC8E', hair: 'Twists', cut: 'Short Twists', hairColour: '#E6D9C4', wears: { items: ['chain'], accent: '#f1a208', side: 'Left' } },
  dash: { sex: 'man', skin: '#6D442D', hair: 'Fade', hairColour: '#492F27', wears: { items: ['headband', 'armsleeve'], accent: '#8d5bd6', side: 'Right' } },
  echo: { sex: 'woman', skin: '#6F4230', hair: 'Box Braids', cut: 'Light Box Braids', hairColour: '#0B0B0B', shoes: SHOES, court: '#675791', wears: { items: ['wristbands'], accent: '#f1a208', side: 'Right' } },
  grit: { sex: 'man', skin: '#7C503A', hair: 'Buzz', hairColour: '#0B0B0B', wears: { items: ['armsleeve', 'legsleeve'], accent: '#111418', side: 'Right' } },
  halo: { sex: 'woman', skin: '#E5B89D', hair: 'Ponytail', cut: 'Full Ponytail', hairColour: '#553927', wears: { items: ['headband'], accent: '#f1a208', side: 'Right' } },
  jinx: { sex: 'man', skin: '#F0B498', hair: 'Swept', hairColour: '#2F2C27', wears: { items: ['armsleeve'], accent: '#111418', side: 'Right' } },
  kite: { sex: 'woman', skin: '#E5B492', hair: 'Bun', cut: 'Full Bun', hairColour: '#563125', wears: { items: ['headband', 'wristbands'], accent: '#111418', side: 'Left' } },
  lux: { sex: 'man', skin: '#60402D', hair: 'Afro', cut: 'Light Afro', hairColour: '#0B0B0B', wears: { items: ['headband', 'chain'], accent: '#e63946', side: 'Right' } },
  mako: { sex: 'man', skin: '#E5B391', hair: 'Cropped', hairColour: '#0B0B0B', wears: { items: ['legsleeve'], accent: '#1d3557', side: 'Right' } },
  nyx: { sex: 'woman', skin: '#6F402C', hair: 'Bob', cut: 'Swept Bob', hairColour: '#0B0B0B', shoes: SHOES, wears: { items: ['armsleeve'], accent: '#111418', side: 'Left' }, sleeve: '#EBD29A' },
  orbit: { sex: 'man', skin: '#E19669', hair: 'Buzz', hairColour: '#492F27', wears: { items: [], accent: '#e76f51', side: 'Right' } },
  quill: { sex: 'woman', skin: '#E5AE93', hair: 'Bob', cut: 'Swept Bob', hairColour: '#D8CCB2', wears: { items: ['wristbands'], accent: '#e76f51', side: 'Right' } },
  rook: { sex: 'man', skin: '#E6A47A', hair: 'Cropped', hairColour: '#2A1A12', wears: { items: ['headband'], accent: '#457b9d', side: 'Right' } },
  sol: { sex: 'man', skin: '#E2AF8F', hair: 'Wavy', hairColour: '#0B0B0B', wears: { items: ['wristbands', 'armsleeve'], accent: '#111418', side: 'Right' } },
  umber: { sex: 'woman', skin: '#70432F', hair: 'Afro', cut: 'Short Afro', hairColour: '#0B0B0B', shoes: SHOES, court: '#4F715B', wears: { items: ['headband'], accent: '#e63946', side: 'Right' } },
  volt: { sex: 'man', skin: '#DBAC8F', hair: 'Taper', hairColour: '#4B3D31', wears: { items: ['armsleeve', 'legsleeve'], accent: '#2a9d8f', side: 'Right' } },
  yara: { sex: 'woman', skin: '#C28C71', hair: 'Braided Ponytail', hairColour: '#17110E', wears: { items: ['wristbands'], accent: '#457b9d', side: 'Right' } },
  zeal: { sex: 'man', skin: '#E4B38F', hair: 'Swept', hairColour: '#B62756', wears: { items: ['chain', 'wristbands'], accent: '#e63946', side: 'Right' } },
};
/** Only people whose files are there. The tests hold the two together. */
export const RIVALS_BUILT: readonly string[] = ['tusk', 'wisp', 'fable', 'grit', 'echo', 'blaze', 'ace', 'bolt', 'colt', 'dash', 'halo', 'jinx', 'kite', 'nyx', 'umber', 'lux', 'mako', 'orbit', 'quill'];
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
/** `given`: the colour the match gives this person's pieces today (kitPalettes fitForName), which today's body wears instead of its own. */
export function rivalIdentity(key: string, given?: string | null, story = false): (PlayerIdentity & { signature: Signature; cut?: string; shirt?: string }) | null {
  const l = RIVAL_LOOKS[key]; if (!l) return null; const accent = story ? STORY_BAND : given;
  const creator = l.beard ? { creator: { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: { beard: l.beard } } } : {};
  const id = identityFrom({ look: { face: { skinTone: rivalTone(key, readRivalTone()), hairStyle: l.hair, hairColor: l.hairColour, ...creator } } }, { body: l.sex === 'woman' ? 'kit-female' : 'kit-male' } as Parameters<typeof identityFrom>[1], null);
  return { ...id, ...(l.shoes ? { palette: { ...id.palette, shoes: l.shoes } } : {}), ...(l.court && !story ? { shirt: l.court } : {}), accessories: l.wears.items, signature: accent || l.sleeve ? { ...l.wears, ...(accent ? { accent } : {}), ...(l.sleeve ? { sleeve: l.sleeve } : {}) } : l.wears, ...(l.cut ? { cut: l.cut } : {}) };
}
/** An opponent's file carries no hair of its own, so every style is built by the game. */
export const RIVAL_CAN: HeroCan = { ...HERO_ONE_CAN, ownHair: '' };
/** art.storyOne: what the shadow rival wears. He is the player again, and on whoever owns no shirt but the first ones today's body shows a plain light top and shorts, drained to gray; the finished
 *  body's own say FEL and a number. So his are plain and light: his own sewn cloth in one colour, no letters, no number (`plain`, heroOneDress.ts). A tee with sleeves needs a file of its own: the
 *  code-built one hung ragged on this body. A shirt he bought, built or numbered stays his (an account's number is 0 until it picks one). */
export function shadeLook(id: PlayerIdentity): PlayerIdentity & { plain?: true } {
  const doc = id.creator, top = id.wardrobe.tops; if ((top && !FREE_ITEMS.has(top)) || id.jersey?.number || id.jersey?.name || (doc?.clothes ?? []).some((c) => c.kind === 'top') || doc?.flags.suit) return id;
  const own = (slot: 'shorts'): boolean => !!id.wardrobe[slot] && !FREE_ITEMS.has(id.wardrobe[slot]!);
  return { ...id, jersey: null, palette: { ...id.palette, jersey: SHADE_CLOTH, ...(own('shorts') ? {} : { shorts: SHADE_CLOTH }) }, creator: doc ? { ...doc, colours: {} } : doc, plain: true };
}
/** assumption: by eye beside today's shadow. */
const SHADE_CLOTH = '#DADADA';
