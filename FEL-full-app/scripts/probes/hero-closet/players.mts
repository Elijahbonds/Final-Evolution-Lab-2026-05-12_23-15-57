// The players ./shots.mts plays as: what GET /api/v1/closet?for=spawn and /api/v1/hero-body would answer for each. Nothing here is a real account.
const FACE = { skinTone: '#C68642', faceShape: 'Oval', hairStyle: 'Fade', hairColor: '#0B0B0B', eyeShape: 'Almond', eyeColor: '#3B2A1A', brows: 'Natural', mouth: 'Neutral', nose: 'Straight' };
const WEAR = { headwear: null, tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight', accessory: null };
export interface Who { doc?: Record<string, unknown>;  face?: Partial<typeof FACE>; equipped?: Partial<Record<keyof typeof WEAR, string | null>>; jersey?: { number: number; name: string }; palette?: Record<string, string>; body?: string; frame?: Record<string, number>; hair?: Record<string, unknown>; guest?: boolean }
export const PLAYERS: Record<string, Who> = {
  guest: { guest: true }, guest0: { guest: true, body: 'kit-female' },
  fresh: {},
  // three kits and skin tones
  red: { face: { skinTone: '#4A2C17' }, palette: { jersey: '#B0202A', shorts: '#B0202A', shoes: '#F2F2F2', accent: '#FFD700' }, jersey: { number: 23, name: 'ACE' } },
  navy: { face: { skinTone: '#FBE7D3', hairColor: '#8D5524', eyeColor: '#3A5A7A', hairStyle: 'Swept' }, palette: { jersey: '#14284B', shorts: '#14284B', shoes: '#14284B', accent: '#E4E8EE' }, jersey: { number: 7, name: 'NORTH' } },
  green: { face: { skinTone: '#8D5524', hairStyle: 'Cornrows' }, palette: { jersey: '#F4F4F0', shorts: '#0E6B3C', shoes: '#0E6B3C', accent: '#0E6B3C' }, jersey: { number: 10, name: '' } },
  // the made cut on the palest and the deepest swatch, him and her: the hair painted on the scalp must stay hair (lane/swap-in)
  dusk: { face: { skinTone: '#241509' } }, dusk0: { body: 'kit-female', face: { skinTone: '#241509' } },   // the Closet's deepest swatch (../art-on/tone.mts)
  drop: { face: { skinTone: '#8D5524', hairStyle: 'Drop Fade' } }, pale: { face: { skinTone: '#FBE7D3' } }, pale0: { body: 'kit-female', face: { skinTone: '#FBE7D3' } }, deep0: { body: 'kit-female', face: { skinTone: '#4A2C17' } },
  locs: { face: { skinTone: '#8D5524', hairStyle: 'Locs' } },
  // a bought pair of shoes
  bought: { face: { skinTone: '#8D5524' }, equipped: { shoes: 'shoes_evo' }, jersey: { number: 11, name: 'JAY' } },
  // the scan's account (lane/owner-one): `QS='&art.ownerOne=1'` for his finished body
  owner: { body: 'scan' },
  // owns things and never picked a colour: they show as themselves (lane/builder-bar)
  owned: { equipped: { tops: 'top_bonds', shoes: 'shoes_evo' } }, owned0: { body: 'kit-female', equipped: { shorts: 'shorts_glitch', shoes: 'shoes_evo' } },
  // one face slider moved, and the coach's coily hair (lane/art-on: what only the face-morph copy of a body has)
  slider: { doc: { v: 1, parts: [], paint: [], colours: {}, shape: { face: { noseWidth: 0.8 }, body: {} }, flags: {} } }, coily: { doc: { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: { coachCoily: true } } },
  woman: { body: 'kit-female', face: { hairStyle: 'Ponytail' } },
  // the same account as `fresh`, who chose a woman's body
  woman0: { body: 'kit-female' },
  // her in the fitted hijab (lane/cast-one: the hood on a changed head)
  hijab0: { body: 'kit-female', face: { hairStyle: 'Hijab' } },
  ...(process.env.WHO_FILE ? JSON.parse((process as unknown as { getBuiltinModule(n: string): typeof import('node:fs') }).getBuiltinModule('node:fs').readFileSync(process.env.WHO_FILE, 'utf8')) as Record<string, Who> : {}),   // (no import of fs: the probe page of swap-in/entry.mts bundles this file for the browser) more players, by name: { "built": { "doc": … } }
};
export function answers(w: Who): { closet: unknown; body: unknown } {
  const doc = w.doc ? w.doc : w.hair ? { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: w.hair } : undefined;
  return {
    closet: w.guest ? null : { skins: [], look: { face: { ...FACE, ...w.face, ...(doc ? { creator: doc } : {}) }, equipped: { ...WEAR, ...w.equipped }, jersey: w.jersey ?? { number: 0, name: '' }, skinCardId: null } },
    body: { body: w.body ?? 'kit-male', guest: !!w.guest, frame: w.frame ?? null, palette: w.palette ?? null, scanOwned: false },
  };
}
