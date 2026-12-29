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

/** art.rivalsOne: 1 = opponents who have a finished body play in it; 0 = as before. Waits for the owner's look. */
export const RIVALS_ONE = 0;
export function readRivalsOne(): number { const u = urlLook('art.rivalsOne'); return u !== null && Number.isFinite(u) ? u : feel('art.rivalsOne', RIVALS_ONE); }

/** Where they may play: basketball, because the finished bodies wear a basketball kit. Other sports dress their people from the kit system, which
 *  these bodies do not take yet. The dunk contests are left out: they are locked (playerBody.ts LOCKED_MODES, Karate Endless with them). */
export const RIVALS_ONE_MODES: readonly string[] = ['onevone', 'threevthree', 'threepoint'];
export interface RivalLook { sex: 'man' | 'woman'; /** the body's own skin tone, so the paint leaves it as it was made */ skin: string; hair: string; hairColour: string; beard?: string }
/** The looks as planned; a person joins the game's list below once their files are in public/models/rivals-one/. */
export const RIVAL_PLANS: Readonly<Record<string, RivalLook>> = {
  tusk: { sex: 'man', skin: '#634334', hair: 'Buzz', hairColour: '#0B0B0B', beard: 'full' },
  wisp: { sex: 'woman', skin: '#C09D86', hair: 'Long Layered', hairColour: '#17110E' },
  fable: { sex: 'man', skin: '#C09D86', hair: 'Cropped', hairColour: '#8E8C88', beard: 'stubble' },
  // assumption: the nearest style of the game's own hair library to what each wears today
  ace: { sex: 'man', skin: '#634334', hair: 'Waves', hairColour: '#0B0B0B' },
  blaze: { sex: 'man', skin: '#CAAA96', hair: 'Taper', hairColour: '#7A3418' },
  bolt: { sex: 'man', skin: '#B18C71', hair: 'Drop Fade', hairColour: '#17110E' },
  colt: { sex: 'man', skin: '#B18C71', hair: 'Swept', hairColour: '#17110E' },
  dash: { sex: 'man', skin: '#865C46', hair: 'Fade', hairColour: '#0B0B0B' },
  echo: { sex: 'woman', skin: '#634334', hair: 'Box Braids', hairColour: '#0B0B0B' },
  grit: { sex: 'man', skin: '#9B735A', hair: 'Bald', hairColour: '#0B0B0B' },
  halo: { sex: 'woman', skin: '#CAAA96', hair: 'Ponytail', hairColour: '#B8935A' },
  jinx: { sex: 'man', skin: '#CAAA96', hair: 'Curly', hairColour: '#4A2F1E' },
  kite: { sex: 'woman', skin: '#C09D86', hair: 'Bun', hairColour: '#17110E' },
  lux: { sex: 'man', skin: '#634334', hair: 'Afro', hairColour: '#0B0B0B' },
  mako: { sex: 'man', skin: '#BC9B80', hair: 'Cropped', hairColour: '#0B0B0B' },
  nyx: { sex: 'woman', skin: '#9B735A', hair: 'Cornrows', hairColour: '#0B0B0B' },
  orbit: { sex: 'man', skin: '#B18C71', hair: 'Buzz', hairColour: '#2A1A12' },
  quill: { sex: 'woman', skin: '#CAAA96', hair: 'Bob', hairColour: '#B8935A' },
  rook: { sex: 'man', skin: '#BC9B80', hair: 'Cropped', hairColour: '#2A1A12' },
  sol: { sex: 'man', skin: '#9B735A', hair: 'Wavy', hairColour: '#0B0B0B' },
  umber: { sex: 'woman', skin: '#865C46', hair: 'Afro', hairColour: '#0B0B0B' },
  volt: { sex: 'man', skin: '#9B735A', hair: 'Taper', hairColour: '#2A1A12' },
  yara: { sex: 'woman', skin: '#B18C71', hair: 'Braided Ponytail', hairColour: '#17110E' },
  zeal: { sex: 'man', skin: '#C09D86', hair: 'Swept', hairColour: '#4A2F1E' },
};
/** Only people whose files are there. The tests hold the two together. */
export const RIVALS_BUILT: readonly string[] = ['tusk', 'wisp', 'fable'];
export const RIVAL_LOOKS: Readonly<Record<string, RivalLook>> = Object.fromEntries(RIVALS_BUILT.map((k) => [k, RIVAL_PLANS[k]]));
const DIR = '/models/rivals-one/', TODAY = /^\/models\/rivals\/([a-z]+)\.glb$/, MINE = /^\/models\/rivals-one\/([a-z]+)\/\1(?:\.mobile)?\.glb$/;
/** Pure: the finished file for one of today's opponents, or null (knob off, another sport, nobody built yet, any other body). */
export function rivalOneUrl(url: string | null | undefined, mode: string | null | undefined, tier: string | null | undefined, on: number): string | null {
  const key = on >= 0.5 && url && mode && RIVALS_ONE_MODES.includes(mode) && !LOCKED_MODES.includes(mode) ? TODAY.exec(url)?.[1] : undefined;
  return key && RIVAL_LOOKS[key] ? `${DIR}${key}/${key}${tier === 'mobile' ? '.mobile' : ''}.glb` : null;
}
export function rivalOneKey(url: string | null | undefined): string | null { const k = url ? MINE.exec(url)?.[1] : undefined; return k && RIVAL_LOOKS[k] ? k : null; }

/** What dressHeroOne needs to put the hair on: a look with nothing else chosen, so the kit stays as made. */
export function rivalIdentity(key: string): PlayerIdentity | null {
  const l = RIVAL_LOOKS[key]; if (!l) return null;
  const creator = l.beard ? { creator: { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: { beard: l.beard } } } : {};
  return identityFrom({ look: { face: { skinTone: l.skin, hairStyle: l.hair, hairColor: l.hairColour, ...creator } } }, { body: l.sex === 'woman' ? 'kit-female' : 'kit-male' } as Parameters<typeof identityFrom>[1], null);
}
/** An opponent's file carries no hair of its own, so every style is built by the game. */
export const RIVAL_CAN: HeroCan = { ...HERO_ONE_CAN, ownHair: '' };
