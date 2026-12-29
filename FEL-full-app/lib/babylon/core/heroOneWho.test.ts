// lane/hero-closet: who gets the finished body at art.heroOne 2 (docs/HERO-CLOSET.md). The promise under test: nothing a player chose or
// owns ever goes missing.
import { describe, expect, it } from 'vitest';
import { defaultEquipped, defaultFace, defaultJersey, HAIR_STYLES, SKIN_TONES, WEARABLES } from '../../closet/wearable-catalog';
import { ALL_EARNED_LOOKS } from '../../rewards/earnedLooks';
import { ALL_SEASON_WEARABLES } from '../../season/golden-hour';
import { humanHue, linearOf, skinAlbedo } from './heroOnePaint';
import { BEARD_STYLES, emptyCreatorDoc } from '../../creator/look/doc';
import { identityFrom, type HeroBodyAnswer, type PlayerIdentity } from './playerIdentity';
import { accentChosen, canFor, colourChosen, CAST_ONE_CAN, HERO_ONE_CAN, heroOneFor, neverChanged, ownsCut } from './heroOneWho';

const GUEST: HeroBodyAnswer = { body: 'kit-male', guest: true, frame: null, palette: null };
const IN: HeroBodyAnswer = { ...GUEST, guest: false };
type Look = { face?: Record<string, unknown>; equipped?: Record<string, string | null>; jersey?: { number: number; name: string }; skinCardId?: string | null };
const closet = (l: Look = {}, skins: unknown[] = []) => ({ skins, look: { face: { ...defaultFace(), ...l.face }, equipped: { ...defaultEquipped(), ...l.equipped }, jersey: l.jersey ?? defaultJersey(), skinCardId: l.skinCardId ?? null } });
const player = (l: Look = {}, body: HeroBodyAnswer = IN): PlayerIdentity => identityFrom(closet(l), body, null);
const wear = (id: PlayerIdentity | null) => heroOneFor(id).wear;

describe('nobody chose anything', () => {
  it('a guest gets the body as made, with the library’s cut on it; made whole where this device cannot recolour it', () => { expect([heroOneFor(identityFrom(null, GUEST, null)), heroOneFor(identityFrom(null, GUEST, null), undefined, { paint: false })]).toEqual([{ wear: 'dress', why: [] }, { wear: 'own', why: [] }]); });
  it('a new account wears it in the skin tone its Closet shows, in the three free starters', () => { expect(wear(player())).toBe('dress'); expect(neverChanged(player())).toBe(true); });
  it('and one whose equipped card only colours the ring', () => {
    const id = identityFrom(closet({ skinCardId: 'c1' }, [{ id: 'c1', displayName: 'X', accent: '#FF3366', mode: 'dunk' }]), IN, null);
    expect([id.palette.accent, wear(id)]).toEqual(['#FF3366', 'dress']); expect(accentChosen(id)).toBe(false);
  });
});

describe('a look that could not be read is never guessed at', () => {
  it('no identity, no body answer, or a signed-in player whose closet did not come', () => {
    expect([wear(null), wear(identityFrom(null, null, null)), wear(identityFrom(closet(), null, null)), wear(identityFrom(null, IN, null))]).toEqual([null, null, null, null]);
  });
  it('a guest is not unread', () => { expect(identityFrom(null, GUEST, null).unread).toBeUndefined(); expect(player().unread).toBeUndefined(); });
});

describe('what the body can wear', () => {
  it('every skin tone, every hair and eye colour, a number, a name', () => {
    for (const skinTone of SKIN_TONES) expect(wear(player({ face: { skinTone } })), skinTone).toBe('dress');
    expect([wear(player({ face: { hairColor: '#B0B0B0' } })), wear(player({ face: { eyeColor: '#3A5A7A' } })), wear(player({ jersey: { number: 23, name: 'ACE' } }))]).toEqual(['dress', 'dress', 'dress']);
  });
  it('the hair styles looked at on this head, and a second colour in them', () => { for (const hairStyle of HERO_ONE_CAN.builtHair) if (hairStyle !== 'Fade') expect(wear(player({ face: { hairStyle } })), hairStyle).toBe('dress');
    const id = player({ face: { hairStyle: 'Locs' } }); expect([wear({ ...id, creator: { ...emptyCreatorDoc(), hair: { colour2: '#FF3366' } } }), wear({ ...id, creator: { ...emptyCreatorDoc(), hair: { acc: ['beads'] } } })]).toEqual(['dress', 'dress']); });
  // lane/builder-bar, 2026-12-25 (owner: "All new bodies everywhere"): these kept today's body until the finished one took them itself (finishedRef.ts)
  it('another height or build', () => { expect([wear(player({}, { ...IN, frame: { heightScale: 94 } })), wear(player({}, { ...IN, frame: { buildScale: 110 } }))]).toEqual(['dress', 'dress']); });
  it('every style in the Closet, and every beard', () => { for (const hairStyle of HAIR_STYLES) expect(wear(player({ face: { hairStyle } })), hairStyle).toBe('dress'); for (const beard of BEARD_STYLES) expect(wear({ ...player(), creator: { ...emptyCreatorDoc(), hair: { beard } } }), beard).toBe('dress'); });
  it('Creator work: parts, paint, clothes, a sculpted body, a suit, special eyes', () => {
    const base = player(), empty = emptyCreatorDoc();
    for (const d of [{ parts: [{}] }, { paint: [{}] }, { clothes: [{}] }, { shape: { face: {}, body: { chest: 0.5 } } }, { flags: { suit: true } }, { flags: { hide: { hair: true } } }, { eyes: { glow: 1 } }]) expect(wear({ ...base, creator: { ...empty, ...d } as PlayerIdentity['creator'] }), JSON.stringify(d)).toBe('dress');
  });
  it('a face option today’s body has no shape for either: nothing is lost by it', () => { for (const face of [{ eyeShape: 'Monolid' }, { brows: 'Thick' }, { mouth: 'Full' }, { nose: 'Wide' }]) expect(wear(player({ face })), JSON.stringify(face)).toBe('dress'); });
  it('their own colours from the Athlete Creator', () => { expect(wear(player({}, { ...IN, palette: { jersey: '#B0202A' } }))).toBe('dress'); });
});

describe('what keeps today’s body', () => {
  it('a garment with a cut of its own that this body lacks; every other bought or earned one is shown in its colour', () => {
    expect([...HERO_ONE_CAN.missing]).toEqual([]);   // (the two jerseys with a cut of their own are let out to him now: finishedPack.ts)
    for (const w of [...WEARABLES, ...ALL_SEASON_WEARABLES, ...ALL_EARNED_LOOKS]) {
      if (w.slot === 'headwear' || w.slot === 'accessory') continue;
      expect(wear(player({ equipped: { [w.slot]: w.itemId } })), w.itemId).toBe(HERO_ONE_CAN.missing.has(w.itemId) ? null : 'dress');
    }
  });
  it('anything worn on the head or as an accessory shows only if it is on the list', () => {
    for (const w of WEARABLES) {
      if (w.slot !== 'headwear' && w.slot !== 'accessory') continue;
      const id = player({ equipped: { [w.slot]: w.itemId } }), v = heroOneFor(id);
      const shown = (id.accessories ?? []).every((a) => HERO_ONE_CAN.accessories.has(a));   // (a worn part is a Creator part: shown)
      const drawnToday = (id.accessories ?? []).length + (id.wornParts ?? []).length > 0;
      if (drawnToday) expect(v.wear, `${w.itemId}: ${v.why}`).toBe(shown ? 'dress' : null);
    }
  });
  it('the scan; and a woman never wears the man', () => {
    const her = player({}, { ...IN, body: 'kit-female' });
    expect([wear(player({}, { ...IN, body: 'scan' })), heroOneFor(her, HERO_ONE_CAN).wear]).toEqual([null, null]);
    expect(canFor('kit-female')).toBe(CAST_ONE_CAN); expect(heroOneFor(her, canFor('kit-female')).wear).toBe('dress'); expect(heroOneFor(player(), CAST_ONE_CAN).wear).toBe(null);
  });
  it('a face shape or a slider, while its file carries none', () => {
    const bare = { ...HERO_ONE_CAN, faces: false }, look = (face: object): PlayerIdentity => player({ face } as Look);
    for (const face of [{ faceShape: 'Round' }, { brows: 'Arched' }, { sliders: { jawOpen: 0.4 } }]) expect([heroOneFor(look(face), bare).wear, heroOneFor(look(face), { ...bare, faces: true }).wear], JSON.stringify(face)).toEqual([null, 'dress']);
    const sculpted = { ...player(), creator: { ...emptyCreatorDoc(), shape: { face: { noseWide: 1 }, body: {} } } } as PlayerIdentity; expect([heroOneFor(sculpted, bare).wear, heroOneFor(sculpted, { ...bare, faces: true }).wear]).toEqual([null, 'dress']);
  });
  it('a body that takes none of the Creator’s layers still says so', () => {
    const none = { ...HERO_ONE_CAN, layers: false, eyes: false, frame: false, beards: undefined }, base = player(), empty = emptyCreatorDoc();
    for (const d of [{ parts: [{}] }, { paint: [{}] }, { clothes: [{}] }, { flags: { suit: true } }, { eyes: { glow: 1 } }, { hair: { beard: 'full' } }]) expect(heroOneFor({ ...base, creator: { ...empty, ...d } as PlayerIdentity['creator'] }, none).wear, JSON.stringify(d)).toBeNull();
  });
  it('a device that cannot recolour it keeps today’s body for a dressed look, and the made one for a guest', () => {
    expect([heroOneFor(player({ face: { skinTone: '#FBE7D3' } }), undefined, { paint: false }).wear, heroOneFor(identityFrom(null, GUEST, null), undefined, { paint: false }).wear]).toEqual([null, 'own']);
  });
  it('not a skin colour no person has: it is worn as picked (lane/builder-bar), with no brown put in it', () => {
    for (const skinTone of ['#3A7BD5', '#3FA34D', '#FFFFFF', '#808080']) expect(wear(player({ face: { skinTone } })), skinTone).toBe('dress');
    const [r, g, b] = skinAlbedo(linearOf('#3A7BD5')); expect(b).toBeGreaterThan(g * 1.5); expect(g).toBeGreaterThan(r * 1.5); for (const t of SKIN_TONES) expect(humanHue(linearOf(t)), t).toBe(1);
  });
  it('says why', () => { expect(heroOneFor(player({ equipped: { tops: 'top_football' }, face: { faceShape: 'Round' } }), { ...HERO_ONE_CAN, faces: false, missing: new Set(['top_football']) }).why).toEqual(['faceShape: Round', 'tops: top_football']); });
});

it('never changed means just that', () => { expect(neverChanged(player())).toBe(true); expect(neverChanged(player({ jersey: { number: 7, name: '' } }))).toBe(false); });

describe('a face of their own (lane/swap-in: both files carry the shapes)', () => {
  const FACES = [{ faceShape: 'Round' }, { brows: 'Arched' }, { brows: 'Thick' }, { eyeShape: 'Monolid' }, { mouth: 'Full' }, { nose: 'Wide' }, { sliders: { jawOpen: 0.4 } }];
  it('a shape, a menu option, a slider and a sculpted face go on', () => {
    for (const body of ['kit-male', 'kit-female'] as const) for (const face of FACES) expect(wear(player({ face }, { ...IN, body })), JSON.stringify(face)).toBe('dress');
    const base = player(), empty = emptyCreatorDoc(); expect(wear({ ...base, creator: { ...empty, shape: { ...empty.shape, face: { noseWide: 1 } } } })).toBe('dress');
  });
  it('a file without them turns away what shows today, and only that', () => {
    const bare = { ...HERO_ONE_CAN, faces: false }; expect(FACES.map((face) => heroOneFor(player({ face }), bare).wear)).toEqual([null, null, 'dress', 'dress', 'dress', 'dress', null]);
  });
});
describe('a woman (lane/swap-in)', () => {
  const HER: HeroBodyAnswer = { ...IN, body: 'kit-female' };
  it('is asked the same questions as he is, on her own body', () => {
    expect([canFor('kit-female'), canFor('kit-male'), canFor(null), canFor('scan')]).toEqual([CAST_ONE_CAN, HERO_ONE_CAN, HERO_ONE_CAN, HERO_ONE_CAN]);
    expect([wear(player({}, HER)), wear(player({ face: { skinTone: SKIN_TONES[0] } }, HER)), wear(player({ equipped: { shoes: 'shoes_evo' } }, HER)), wear(player({}, { ...HER, frame: { heightScale: 94 } }))]).toEqual(['dress', 'dress', 'dress', 'dress']);
    expect(heroOneFor(player({}, HER), HERO_ONE_CAN).wear).toBeNull(); expect(neverChanged(player({}, HER))).toBe(true);
  });
  it('keeps her braids under the style every account starts with; he wears the library’s cut for every style', () => {
    expect(['Box Braids', 'Fade', 'Taper'].map((s) => ownsCut(CAST_ONE_CAN, s))).toEqual([false, true, false]); expect(['Box Braids', 'Fade', 'Taper'].map((s) => ownsCut(HERO_ONE_CAN, s))).toEqual([false, false, false]);
  });
});
it('a bought or earned garment shows in its own colour with nobody picking one; what an account is born in stays as made', () => {
  const free = defaultEquipped(), sold = [...WEARABLES, ...ALL_EARNED_LOOKS, ...ALL_SEASON_WEARABLES];
  for (const s of ['tops', 'shorts', 'shoes'] as const) {
    expect(colourChosen(player(), s), s).toBe(false);
    const own = sold.filter((w) => w.slot === s && w.itemId !== free[s]); expect(own.length, s).toBeGreaterThan(0);
    for (const w of own) expect(colourChosen(player({ equipped: { [s]: w.itemId } }), s), w.itemId).toBe(true);
  }
});
