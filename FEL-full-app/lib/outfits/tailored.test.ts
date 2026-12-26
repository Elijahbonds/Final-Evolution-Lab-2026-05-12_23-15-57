// The tailored outfit's pure half, and the shipped files themselves: what the registry names exists, is inside the phone budget, and
// reads back as one skinned mesh on the 22 joints.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyCreatorDoc } from '../creator/look/doc';
import { OUTFITS, OUTFIT_CEILING } from './registry';
import { PLAIN_TRIM_SHADE, TAILORED_CHANNELS, tailoredLook } from './tailored';
import { validateRegistry } from './validate';
import { toPipe, wearOutfit } from './wear';
import { parseTailored, tailoredColours, tailoredHide } from '../babylon/creator/clothes/tailored';

const PUBLIC = join(__dirname, '..', '..', 'public');
const adv = OUTFITS.find((o) => o.id === 'adventurer_first')!;
const docFor = (body: 'male' | 'female', pick?: Parameters<typeof wearOutfit>[4]) => {
  const l = wearOutfit({ equipped: {}, clothes: [], parts: [], colours: {} }, adv, body, new Set(), pick, true);
  return { ...emptyCreatorDoc(), clothes: [...l.clothes], parts: [...l.parts] };
};
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const load = (url: string) => { const b = readFileSync(join(PUBLIC, url)); return parseTailored(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };

describe('a tailored outfit on a look', () => {
  it('the registry is still sound, and every tailored file it names is shipped', () => {
    expect(validateRegistry(OUTFITS)).toEqual([]);
    let n = 0;
    for (const o of OUTFITS) for (const fit of [o.fits.male, o.fits.female]) if (fit?.kind === 'built' && fit.art) for (const u of [fit.art.url, fit.art.mobileUrl]) { n++; expect(existsSync(join(PUBLIC, u)), u).toBe(true); }
    expect(n).toBeGreaterThanOrEqual(4);
  });
  it('reads the outfit, its file and its colours from the worn pieces, and takes the built pieces and fixed parts out', () => {
    const t = tailoredLook(docFor('male'), 'male')!;
    expect(t.outfit.id).toBe('adventurer_first');
    expect(t.url).toBe('/models/outfits/adventurer_first/adventurer_first-male.glb');
    expect(t.colours.primary).toEqual(rgb(toPipe(adv.colours.primary)));
    expect(t.colours.yoke).toEqual(t.colours.primary);
    expect(t.colours.fixed).toEqual([1, 1, 1]);
    expect(t.rest.clothes).toEqual([]);
    const fit = adv.fits.male; if (fit.kind !== 'built') throw new Error('built');
    expect(t.rest.parts.length).toBe(fit.swing?.reduce((s) => s + 1, 0) ?? 0);          // the swinging tails stay, the belt and buckle go
    expect(tailoredLook(docFor('female'), 'female')!.url).toMatch(/-female\.glb$/);
  });
  it('a colour pick and a trim option land on the channels', () => {
    const picked = tailoredLook(docFor('male', { colours: { primary: '#22385C' }, trim: 'yoke' }), 'male')!;
    expect(picked.colours.primary).toEqual(rgb(toPipe('#22385C')));
    expect(picked.colours.yoke).toEqual(picked.colours.trim);
    const plain = tailoredLook(docFor('male', { trim: 'plain' }), 'male')!;
    plain.colours.trim.forEach((v, i) => expect(v).toBeCloseTo(plain.colours.primary[i] * PLAIN_TRIM_SHADE, 6));
  });
  it('the swing is never drawn twice: a file that swings its own skirt takes the stand-in\'s swinging strips off the body', () => {
    // put on with closet.outfitSwing on: the doc carries the stand-in's swinging coat tails
    const o = OUTFITS.find((x) => x.id === 'adventurer_first')!;
    const l = wearOutfit({ equipped: {}, clothes: [], parts: [], colours: {} }, o, 'male', new Set(), null, true);
    const doc = { ...emptyCreatorDoc(), clothes: [...l.clothes], parts: [...l.parts, { ...l.parts[0], id: 'mine01' }] };
    const fit = o.fits.male; if (fit?.kind !== 'built') throw new Error('not built');
    const look = tailoredLook(doc, 'male')!;
    expect(look.rest.parts.filter((p) => p.id !== 'mine01').length).toBe(fit.swing!.length);       // a file with no swing of its own keeps them
    expect(look.restNoSwing.parts.map((p) => p.id)).toEqual(['mine01']);                           // a file that swings: none of the outfit's, the player's own part stays
    expect(look.restNoSwing.clothes).toEqual(look.rest.clothes);
    // put on WITHOUT its swinging pieces: there is nothing to take off, and the two are the same look
    const bare = wearOutfit({ equipped: {}, clothes: [], parts: [], colours: {} }, o, 'male', new Set(), null, false);
    const still = tailoredLook({ ...emptyCreatorDoc(), clothes: [...bare.clothes], parts: [...bare.parts] }, 'male')!;
    expect(still.rest.parts.length).toBe(0); expect(still.restNoSwing).toEqual(still.rest);
  });
  it('wears nothing tailored without an outfit, with a piece added, or for an outfit that has no file', () => {
    expect(tailoredLook(null, 'male')).toBeNull();
    expect(tailoredLook(emptyCreatorDoc(), 'male')).toBeNull();
    const d = docFor('male');
    expect(tailoredLook({ ...d, clothes: [...d.clothes, { ...d.clothes[0], id: 'c1' }] }, 'male')).toBeNull();
    const fighter = OUTFITS.find((o) => o.id === 'fighter_first')!;
    const l = wearOutfit({ equipped: {}, clothes: [], parts: [], colours: {} }, fighter, 'male', new Set(), null, false);
    expect(tailoredLook({ ...emptyCreatorDoc(), clothes: [...l.clothes], parts: [...l.parts] }, 'male')).toBeNull();
  });
});

describe('the shipped tailored files', () => {
  for (const body of ['male', 'female'] as const) for (const tier of ['desktop', 'mobile'] as const) {
    it(`adventurer_first ${body} ${tier}: one skin on the 22 joints, inside the phone ceiling, every vertex weighted and coloured`, () => {
      const fit = adv.fits[body]; if (fit?.kind !== 'built' || !fit.art) throw new Error('no art');
      const f = load(tier === 'mobile' ? fit.art.mobileUrl : fit.art.url);
      expect(f.id).toBe('adventurer_first');
      expect(f.jointNames.length).toBe(22);
      const tris = f.indices.length / 3, nv = f.positions.length / 3;
      expect(tris).toBeLessThanOrEqual(OUTFIT_CEILING.mobile.tris);
      expect(tris).toBeGreaterThan(12000);
      expect(Math.max(...f.indices)).toBeLessThan(nv);
      let worst = 0; for (let v = 0; v < nv; v++) { const s = f.weights[v * 4] + f.weights[v * 4 + 1] + f.weights[v * 4 + 2] + f.weights[v * 4 + 3]; worst = Math.max(worst, Math.abs(s - 1)); }
      expect(worst).toBeLessThan(1e-3);
      const seen = new Set(f.channel); for (const c of ['primary', 'secondary', 'trim', 'metal', 'fixed', 'yoke'] as const) expect(seen.has(TAILORED_CHANNELS.indexOf(c)), c).toBe(true);
      // rest space, metres: it stands on the floor and stops at the collar
      let lo = 9, hi = -9; for (let v = 0; v < nv; v++) { lo = Math.min(lo, f.positions[v * 3 + 1]); hi = Math.max(hi, f.positions[v * 3 + 1]); }
      expect(lo).toBeGreaterThan(-0.04); expect(lo).toBeLessThan(0.0);
      expect(hi).toBeGreaterThan(f.hide.neckY); expect(hi).toBeLessThan(f.hide.neckY + 0.07);
      for (const k of ['base', 'normal', 'orm'] as const) expect(f.images[k].bytes.length).toBeGreaterThan(10000);
      const col = tailoredColours(f.channel, tailoredLook(docFor(body), body)!.colours);
      expect(col.length).toBe(nv * 4);
    });
  }
  it('the skin rule hides the trunk, arms and legs and keeps the head and the fingers', () => {
    const h = { neckY: 1.48, neckX: 0.1, handX: 0.8 };
    //            chest          arm above the neck line   head          fingertip        foot
    const rest = [0, 1.2, 0.1,   0.4, 1.52, 0,             0, 1.6, 0,    0.88, 1.4, 0,    0.1, 0.02, 0.1];
    expect([...tailoredHide(rest, h)]).toEqual([1, 1, 0, 0, 1]);
  });
});
