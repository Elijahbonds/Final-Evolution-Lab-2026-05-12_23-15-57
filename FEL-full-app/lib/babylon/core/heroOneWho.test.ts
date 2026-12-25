// lane/hero-closet: who gets the finished body at art.heroOne 2 (docs/HERO-CLOSET.md). The promise under test: nothing a player chose or
// owns ever goes missing.
import { describe, expect, it } from 'vitest';
import { defaultEquipped, defaultFace, defaultJersey, SKIN_TONES, WEARABLES } from '../../closet/wearable-catalog';
import { FREE_ITEMS } from '../../closet/ownership';
import { emptyCreatorDoc } from '../../creator/look/doc';
import { identityFrom, type HeroBodyAnswer, type PlayerIdentity } from './playerIdentity';
import { accentChosen, CAST_ONE_CAN, canFor, HERO_ONE_CAN, heroOneFor, neverChanged, ownsCut } from './heroOneWho';

const GUEST: HeroBodyAnswer = { body: 'kit-male', guest: true, frame: null, palette: null };
const IN: HeroBodyAnswer = { ...GUEST, guest: false };
type Look = { face?: Record<string, unknown>; equipped?: Record<string, string | null>; jersey?: { number: number; name: string }; skinCardId?: string | null };
const closet = (l: Look = {}, skins: unknown[] = []) => ({ skins, look: { face: { ...defaultFace(), ...l.face }, equipped: { ...defaultEquipped(), ...l.equipped }, jersey: l.jersey ?? defaultJersey(), skinCardId: l.skinCardId ?? null } });
const player = (l: Look = {}, body: HeroBodyAnswer = IN): PlayerIdentity => identityFrom(closet(l), body, null);
const wear = (id: PlayerIdentity | null) => heroOneFor(id).wear;

describe('nobody chose anything', () => {
  it('a guest gets the body as made', () => { expect(heroOneFor(identityFrom(null, GUEST, null))).toEqual({ wear: 'own', why: [] }); });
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
    const id = player({ face: { hairStyle: 'Locs' } }); expect([wear({ ...id, creator: { ...emptyCreatorDoc(), hair: { colour2: '#FF3366' } } }), wear({ ...id, creator: { ...emptyCreatorDoc(), hair: { acc: ['beads'] } } })]).toEqual(['dress', null]); });
  it('their own colours from the Athlete Creator', () => { expect(wear(player({}, { ...IN, palette: { jersey: '#B0202A' } }))).toBe('dress'); });
});

describe('what keeps today’s body', () => {
  it('any garment that is bought or earned, in any slot', () => {
    for (const w of WEARABLES) {
      if (w.slot === 'headwear' || w.slot === 'accessory' || FREE_ITEMS.has(w.itemId)) continue;
      expect(wear(player({ equipped: { [w.slot]: w.itemId } })), w.itemId).toBeNull();
    }
  });
  it('anything worn on the head or as an accessory shows only if it is on the list', () => {
    for (const w of WEARABLES) {
      if (w.slot !== 'headwear' && w.slot !== 'accessory') continue;
      const id = player({ equipped: { [w.slot]: w.itemId } }), v = heroOneFor(id);
      const shown = (id.accessories ?? []).length > 0 && !(id.wornParts ?? []).length && id.accessories!.every((a) => HERO_ONE_CAN.accessories.has(a));
      const drawnToday = (id.accessories ?? []).length + (id.wornParts ?? []).length > 0;
      if (drawnToday) expect(v.wear, `${w.itemId}: ${v.why}`).toBe(shown ? 'dress' : null);
    }
  });
  it('the scan, another height or build', () => {
    expect([wear(player({}, { ...IN, body: 'scan' })), wear(player({}, { ...IN, frame: { heightScale: 94 } })), wear(player({}, { ...IN, frame: { buildScale: 110 } }))]).toEqual([null, null, null]);
  });
  it('a hair style that is not on the list', () => {
    for (const face of [{ hairStyle: 'Hijab' }, { hairStyle: 'Ponytail' }, { hairStyle: 'Bald' }]) expect(wear(player({ face })), JSON.stringify(face)).toBeNull();
  });
  it('Creator work: parts, paint, clothes, a sculpted body, a suit, special eyes, a beard', () => {
    const base = player();
    const empty = emptyCreatorDoc();
    const withDoc = (d: object): string | null => wear({ ...base, creator: { ...empty, ...d } as PlayerIdentity['creator'] });
    expect(withDoc({})).toBe('dress');
    for (const d of [{ parts: [{}] }, { paint: [{}] }, { clothes: [{}] }, { shape: { face: {}, body: { chest: 0.5 } } }, { flags: { suit: true } }, { flags: { hide: { hair: true } } }, { eyes: { glow: 1 } }, { hair: { beard: 'full' } }]) expect(withDoc(d), JSON.stringify(d)).toBeNull();
  });
  it('a device that cannot recolour it keeps today’s body for a dressed look, and the made one for a guest', () => {
    expect([heroOneFor(player({ face: { skinTone: '#FBE7D3' } }), undefined, { paint: false }).wear, heroOneFor(identityFrom(null, GUEST, null), undefined, { paint: false }).wear]).toEqual([null, 'own']);
  });
  it('a skin colour no person has', () => { for (const skinTone of ['#3A7BD5', '#3FA34D', '#FFFFFF', '#808080']) expect(wear(player({ face: { skinTone } })), skinTone).toBeNull(); });
  it('says why', () => { expect(heroOneFor(player({ equipped: { shoes: 'shoes_evo' }, face: { hairStyle: 'Hijab' } })).why).toEqual(['hair: Hijab', 'shoes: shoes_evo']); });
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
    expect([wear(player({}, HER)), wear(player({ face: { skinTone: SKIN_TONES[0] } }, HER)), wear(player({ equipped: { shoes: 'shoes_evo' } }, HER)), wear(player({}, { ...HER, frame: { heightScale: 94 } }))]).toEqual(['dress', 'dress', null, null]);
    expect(heroOneFor(player({}, HER), HERO_ONE_CAN).wear).toBeNull(); expect(neverChanged(player({}, HER))).toBe(true);
  });
  it('keeps her braids under the style every account starts with; he has his own cut only for his own style', () => {
    expect(['Box Braids', 'Fade', 'Taper'].map((s) => ownsCut(CAST_ONE_CAN, s))).toEqual([true, true, false]); expect(['Box Braids', 'Fade', 'Taper'].map((s) => ownsCut(HERO_ONE_CAN, s))).toEqual([false, true, false]);
  });
});
