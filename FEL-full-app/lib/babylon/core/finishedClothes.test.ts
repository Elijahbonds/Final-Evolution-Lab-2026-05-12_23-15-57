// lane/closet-clothes: the tailored hoodie on the finished bodies, on the real files (no GPU).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mesh, NullEngine, PBRMaterial, Scene, SceneLoader, TransformNode, type AbstractMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../anim/rigNormalize';
import { defaultEquipped, defaultFace } from '../../closet/wearable-catalog';
import { emptyCreatorDoc, type CreatorCloth, type CreatorDoc } from '../../creator/look/doc';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL, hideUnderBody } from './castOne';
import { bringClothes, buildOf, CLOSET_CLOTHES, clothesHere, colourPoints, drawnOf, insideHoodie, insideJacket, insideShoes, insideTrousers, legColours, MADE_CLOTHES, madeOf, madeOn, shoeColours, sunkUnder, withoutCovered, withoutPieces, zoneColours, ZONES, type MadePiece } from './finishedClothes';
import { finishHeroOne, HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { dressHeroOne, skinOf } from './heroOneDress';
import { ATOMS } from '../creator/paint/bodyChart';
import { ownMaterials } from './mirrorLook';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import { clothMeshOf } from '../creator/clothes/renderClothes';
import { OUTFITS } from '../../outfits/registry';
import { outfitPieces } from '../../outfits/wear';
import * as feelNow from '../../feel-panel/feel';

const HOODIE: CreatorCloth = { id: 'c1', kind: 'top', style: 'hoodie', colour: '#3D4350' };
const PANTS: CreatorCloth = { id: 'p', kind: 'bottom', style: 'pants', colour: '#4A5240' };
/** the top (or bottom) of a look that has a file, or null */
const top = (d: CreatorDoc | null, on = true, sex = 'kit-male', kind: MadePiece['kind'] = 'top'): MadePiece | null => madeOf(d, sex, on).find((m) => m.kind === kind) ?? null;
const legs = (d: CreatorDoc, sex = 'kit-male'): MadePiece | null => top(d, true, sex, 'bottom');
/** two colours a step or two of eight bits apart: the outfits' pipe rounds a dark one on its way through */
const near = (a: string, b: string): boolean => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 12);
const doc = (clothes: CreatorCloth[], more: Partial<CreatorDoc> = {}): CreatorDoc => ({ ...emptyCreatorDoc(), clothes, ...more });
const player = (creator: CreatorDoc | null, body: string): PlayerIdentity => ({ ...identityFrom({ skins: [], look: { face: defaultFace(), equipped: defaultEquipped(), jersey: { number: 0, name: '' } } }, { body, guest: false, frame: null, palette: null } as never, null), creator });
const real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader), data = (url: string): string => 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64');
const fromDisk = (gone = false) => vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => (gone ? Promise.reject(new Error('404')) : real('', data(file as string), scene, undefined, '.glb'))) as never);
const turn = (on: number) => { const was = feelNow.feel; vi.spyOn(feelNow, 'feel').mockImplementation(((id: string, d: number) => (id === 'art.closetClothes' ? on : was(id, d))) as never); };
afterEach(() => { vi.restoreAllMocks(); });
async function up(url: string, tier: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier; const c = await real('', data(url), scene, undefined, '.glb'); gateContainerRig(c, url);
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[];
  for (const m of meshes) m.name = `${m.name}_c7`;   // (as the game names a spawned body's parts)
  ownMaterials(root, meshes); finishHeroOne(meshes, scene, tier); hideUnderBody(meshes); return { scene, body: { root, skeleton: inst.skeletons[0], meshes } };
}

describe('the owner’s locked places', () => {
  const LOCKED = ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3', 'physics_arena_soccer', 'physics_arena_3pt'];
  it('are left as they are, and every other place is not', () => { for (const m of LOCKED) expect(clothesHere({ metadata: { felModeId: m } }), m).toBe(false); for (const m of ['onevone', 'threevthree', 'threepoint', 'karate-vs', undefined]) expect(clothesHere({ metadata: { felModeId: m } }), m).toBe(true); });
  it.each(LOCKED)('%s: switched on, nothing is fetched and the code-built clothes are drawn whole', async (mode) => {
    const load = fromDisk(); turn(1); const b = await up(HERO_ONE_MOBILE_URL, 'mobile'); b.scene.metadata.felModeId = mode; load.mockClear(); const d = doc([HOODIE, PANTS]);
    await bringClothes(b.scene, d, 'kit-male', 'mobile'); dressHeroOne(b.body, player(d, 'kit-male'), b.scene, 'mobile'); expect(load).not.toHaveBeenCalled(); expect(madeOn(b.body.root)).toBeNull(); expect(madeOn(b.body.root, 'bottom')).toBeNull();
    const built = clothMeshOf(b.body.root)!; expect(built.isVisible).toBe(true); expect(built.getTotalIndices()).toBeGreaterThan(3000);
  });
});

describe('which clothes have a file', () => {
  it('ships off, and a hoodie in the cut the file has is the one that takes it', () => {
    expect(CLOSET_CLOTHES).toBe(0); expect(madeOf(doc([HOODIE, PANTS]), 'kit-male')).toEqual([]); expect(Object.keys(MADE_CLOTHES)).toEqual(['hoodie', 'hoodie_waist', 'trousers', 'jacket', 'shoes_court']);
    expect(top(doc([HOODIE]))).toMatchObject({ style: 'hoodie', at: 0 }); expect(madeOf(null, 'kit-male', true)).toEqual([]); expect(madeOf(doc([]), 'kit-male', true)).toEqual([]);
    expect(madeOf(doc([{ ...PANTS, colour: '#111111' }, { ...HOODIE, colour2: '#FFFFFF' }]), 'kit-male', true).map((m) => [m.style, m.at])).toEqual([['hoodie', 1], ['trousers', 0]]);
  });
  it('another cut, a second top, paint on the clothes, a sculpted build and the full suit stay code-built', () => {
    for (const other of [{ sleeve: 'short' }, { hem: 'crop' }, { hood: 'up' }, { hood: 'none' }, { open: 0.5 }, { neck: 'v' }, { colour2: '#FFFFFF', tone: 'yoke' }, { style: 'tee' }] as Partial<CreatorCloth>[]) expect(top(doc([{ ...HOODIE, ...other }])), JSON.stringify(other)).toBeNull();
    expect(top(doc([HOODIE, { ...HOODIE, id: 'c2', style: 'jacket' }]))).toBeNull();
    const paint = (surface: string) => ({ paint: [{ id: 'a', type: 'fill', region: 'chest', surface, at: { x: 0.5, y: 0.5, rot: 0, scale: 1, stretch: 1 }, colours: ['#1040C0'], opacity: 1, mirror: false }] }) as never;
    expect(top(doc([HOODIE], paint('both')))).toBeNull(); expect(top(doc([HOODIE], paint('garments')))).toBeNull(); expect(top(doc([HOODIE], paint('skin')))).not.toBeNull();
    const d = emptyCreatorDoc(); expect(top(doc([HOODIE], { shape: { ...d.shape, girth: { chest: 1.3 } as never } }))).toBeNull(); expect(top(doc([HOODIE], { flags: { ...d.flags, suit: true } }))).toBeNull();
  });
  it('a waist-length hoodie is a cut of its own, made for her', () => { const d = doc([{ ...HOODIE, hem: 'waist' }]); expect(top(d, true, 'kit-female')?.style).toBe('hoodie_waist'); expect(top(d)).toBeNull(); expect(madeOf(d, 'scan', true)).toEqual([]); });
  it('trousers: full length, over a shoe; a tape for a side stripe, pockets for an outfit that hangs them; shorter, higher, flared, split or in a boot stays code-built', () => {
    expect(legs(doc([PANTS]))).toMatchObject({ style: 'trousers', tape: false, cargo: false }); expect(legs(doc([{ ...PANTS, colour2: '#FFFFFF', tone: 'stripe' }]))?.tape).toBe(true); expect(legs(doc([{ ...PANTS, colour2: '#FFFFFF', tone: 'trim' }]))?.tape).toBe(false);
    for (const other of [{ leg: 'capri' }, { rise: 'high' }, { flare: 0.8 }, { style: 'leggings' }, { colour2: '#FFFFFF', tone: 'split' }] as Partial<CreatorCloth>[]) expect(legs(doc([{ ...PANTS, ...other }])), JSON.stringify(other)).toBeNull();
    expect(legs(doc([PANTS, { id: 'b', kind: 'feet', style: 'boots', colour: '#111111', shaft: 'knee' }]))).toBeNull(); expect(legs(doc([PANTS, { id: 'b', kind: 'feet', style: 'shoes', colour: '#111111', shaft: 'ankle' }]))).not.toBeNull();
  });
  it('After Hours wears both on both bodies, pockets and all, in its own colours', () => {
    const o = OUTFITS.find((x) => x.id === 'streetwear_first')!;
    for (const [sex, kind, cut] of [['kit-male', 'male', 'hoodie'], ['kit-female', 'female', 'hoodie_waist']] as const) { const p = outfitPieces(o, kind), m = madeOf(doc(p.clothes, { parts: p.parts }), sex, true); expect(m.map((q) => q.style)).toEqual([cut, 'trousers', 'shoes_court']); expect(near(m[2].piece.colour, o.colours.trim)).toBe(true); expect(near(m[2].piece.colour2!, o.colours.primary)).toBe(true); expect(m[1].cargo).toBe(p.parts.some((q) => q.shape === 'box')); expect(near(m[0].piece.colour, o.colours.primary)).toBe(true); expect(near(m[1].piece.colour, o.colours.secondary)).toBe(true); }
  });
  it('a low or ankle-high shoe is the court shoe; boots, a higher shaft and a second pair stay code-built', () => {
    const S: CreatorCloth = { id: 's', kind: 'feet', style: 'shoes', colour: '#D0C6AF' }, feet = (c: CreatorCloth[]) => top(doc(c), true, 'kit-female', 'feet');
    expect(feet([S])).toMatchObject({ style: 'shoes_court', at: 0 }); expect(feet([PANTS, { ...S, shaft: 'ankle' }])?.at).toBe(1); expect(madeOf(doc([S]), 'kit-male')).toEqual([]);
    for (const other of [{ shaft: 'mid' }, { shaft: 'knee' }, { style: 'boots', shaft: 'ankle' }] as Partial<CreatorCloth>[]) expect(feet([{ ...S, ...other }]), JSON.stringify(other)).toBeNull(); expect(feet([S, { ...S, id: 's2' }])).toBeNull();
  });
  it('the jacket about half open, long-sleeved, to the hip, over a tee or on its own; zipped up, wide open, a coat, or over a hoodie it stays code-built', () => {
    const J: CreatorCloth = { id: 'j', kind: 'top', style: 'jacket', colour: '#22252E', colour2: '#E8E4DA' }, TEE: CreatorCloth = { id: 't', kind: 'top', style: 'tee', colour: '#FFFFFF' };
    expect(top(doc([J]))).toMatchObject({ style: 'jacket', at: 0 }); expect(top(doc([TEE, J]), true, 'kit-female')).toMatchObject({ style: 'jacket', at: 1 }); expect(top(doc([TEE, PANTS, J]))?.at).toBe(2); expect(top(doc([J, TEE]))).toBeNull(); expect(top(doc([HOODIE, J]))).toBeNull();
    for (const other of [{ open: 0 }, { open: 1 }, { hem: 'knee' }, { hem: 'waist' }, { neck: 'v' }, { sleeve: 'elbow' }, { hood: 'up' }, { tone: 'yoke' }] as Partial<CreatorCloth>[]) expect(top(doc([{ ...J, ...other }])), JSON.stringify(other)).toBeNull();
  });
  it('is made for the two bodies it was draped on, nobody else', () => { expect([buildOf('kit-male'), buildOf('kit-female'), buildOf(undefined), buildOf('scan')]).toEqual(['him', 'her', 'him', null]); });
});
describe('the skin under it', () => {
  it('goes from inside the cuffs to above the hem; hands, wrists, the throat and the hips stay', () => {
    const at = (...p: [number, number, number][]): number[] => Array.from(insideHoodie(p.flat()));
    expect(at([0.42, 1.39, -0.05], [0.17, 1.42, 0], [0, 1.25, 0.12], [0, 1.2, -0.1], [-0.5, 1.4, 0])).toEqual([1, 1, 1, 1, 1]);
    expect(at([0.66, 1.4, 0], [-0.75, 1.4, 0], [0, 1.44, 0.06], [0, 1.6, 0], [0, 1.6, 0.13], [0.03, 1.53, 0.12], [0.1, 0.95, 0.1])).toEqual([0, 0, 0, 0, 0, 0, 0]);   // (a face lies further forward than a throat)
  });
});
describe('the skin under the trousers, and what of them is drawn', () => {
  it('goes from inside the hems to inside the waistband; feet, belly and hands stay', () => {
    const at = (...p: [number, number, number][]): number[] => Array.from(insideTrousers(p.flat()));
    expect(at([0.1, 0.49, 0.03], [0.1, 0.25, 0], [0, 0.86, -0.08])).toEqual([1, 1, 1]); expect(at([0.09, 0.08, 0.05], [0, 1.1, 0.1], [0.7, 1.4, 0], [0.09, 0.12, 0])).toEqual([0, 0, 0, 0]);
  });
  it('the open jacket leaves the strip between its fronts, and covers the back whole', () => { expect(Array.from(insideJacket([0, 1.25, 0.12, 0.08, 1.2, 0.12, 0.14, 1.25, 0.09, 0, 1.25, -0.12, 0.42, 1.39, 0]))).toEqual([0, 0, 1, 1, 1]); });
  it('of a tee under the jacket only the front strip, the neck and the hem are drawn; other pieces whole', () => {
    const P = [[0, 1.2, 0.1], [0.03, 1.2, 0.1], [0, 1.25, 0.1], [0.15, 1.45, 0], [0.18, 1.4, 0], [0.2, 1.42, 0], [0.1, 0.93, 0.1], [0.12, 0.93, 0.1], [0.1, 0.99, 0.1]].flat(), ind = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    expect(withoutCovered(ind, Array(9).fill(2), P, [1])).toEqual([0, 1, 2, 6, 7, 8]); expect(withoutCovered([6, 7, 7], Array(9).fill(2), P, [1], [1])).toEqual([]); expect(withoutCovered(ind, Array(9).fill(2), P, [0])).toEqual(ind);
  });
  it('and it is drawn in under the jacket, but for that strip; other pieces stay where they are', () => {
    const P = [0, 1.2, 0.1, 0.1, 1.2, 0.1, 0, 1.2, -0.1], N = [0, 0, 1, 0, 0, 1, 0, 0, -1], r = Array.from(sunkUnder(P, N, [2, 2, 3], [1])); expect(r[2]).toBeCloseTo(0.1, 5); expect(r[5]).toBeCloseTo(0.091, 5); expect(r[8]).toBeCloseTo(-0.091, 5); expect(Array.from(sunkUnder(P, N, [2, 2, 3], [0]))[5]).toBeCloseTo(0.1, 5);
  });
  it('the shoe covers the foot and the ankle, and nothing above the sock', () => { expect(Array.from(insideShoes([0.09, 0.02, 0.1, -0.09, 0.15, 0, 0.09, 0.2, 0, 0.1, 0.24, 0]))).toEqual([1, 1, 1, 0]); });
  it('the tape and the pockets only for a look that has them; nothing high up under a top', () => {
    const whole = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], P = Array.from({ length: 12 }, (_, v) => [0, v < 3 ? 1 : 0.5, 0]).flat(), parts = { tape: [2, 1] as [number, number], cargo: [3, 1] as [number, number] };
    expect(drawnOf(whole, P, parts, { tape: false, cargo: false, tuck: false })).toEqual([0, 1, 2, 3, 4, 5]); expect(drawnOf(whole, P, parts, { tape: true, cargo: false, tuck: true })).toEqual([3, 4, 5, 6, 7, 8]); expect(drawnOf(whole, P, parts, { tape: true, cargo: true, tuck: false })).toEqual(whole);
  });
});
describe('its colours', () => {
  it('one colour shades its own rib and lining; a second goes on the trim or the sleeves', () => {
    const one = zoneColours({ colour: '#3D4350', colour2: null, tone: 'trim' }), trim = zoneColours({ colour: '#3D4350', colour2: '#C8102E', tone: 'trim' }), arms = zoneColours({ colour: '#3D4350', colour2: '#C8102E', tone: 'sleeves' });
    expect(one).toHaveLength(ZONES.length); expect(one[1]).toEqual(one[0]); expect(one[2][0]).toBeLessThan(one[0][0]); expect(one[4][0]).toBeGreaterThan(one[0][0]);
    const main = (colour: string): number => zoneColours({ colour, colour2: null, tone: 'trim' })[0][0]; expect(main('#111111')).toBeLessThan(0.035); expect(main('#111111')).toBeLessThan(one[0][0] / 3); expect(main('#FFFFFF')).toBeCloseTo(0.92, 2); expect(one[0][2]).toBeGreaterThan(one[0][1]); expect(one[0][1]).toBeGreaterThan(one[0][0]); expect(one[0][0]).toBeGreaterThan(0.09);   /* slate is slate: blue-grey, not black */ { const l = legColours({ colour: '#3D4350', colour2: '#C8102E', tone: 'stripe' }); expect(l).toHaveLength(ZONES.length); expect(l[0]).toEqual(one[0]); expect(l[1]).toEqual(arms[1]); expect(l[4]).toEqual(l[0]); } /* black stays black */ expect(trim[2]).toEqual(arms[1]); expect(trim[0]).toEqual(one[0]); expect(trim[1]).toEqual(one[0]); expect(arms[2]).toEqual(one[2]);
    expect(Array.from(colourPoints([1, 0, 2], [[1, 0, 0], [9, 9, 9], [0, 0, 1]]))).toEqual([1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1]);
  });
  it('a shoe’s second colour is its sole and its crescent; laces and sock take the lighter one; with one colour the sole is a shade of it', () => {
    const two = shoeColours({ colour: '#1A1A1A', colour2: '#F2EEE6' }), one = shoeColours({ colour: '#D0C6AF', colour2: null }); expect(two).toHaveLength(ZONES.length); expect(two[1][0]).toBeGreaterThan(0.8); expect(two[4]).toEqual(two[1]); expect(two[0][0]).toBeLessThan(0.06); expect(one[1][0]).toBeLessThan(one[0][0]); expect(one[4]).toEqual(one[0]);
  });
  it('takes pieces out of the built clothes and leaves the others', () => { expect(withoutPieces([0, 1, 2, 3, 4, 5, 2, 3, 4], [0, 1, 0, 2, 3, 2], [1])).toEqual([0, 1, 2, 2, 3, 4]); expect(withoutPieces([0, 1, 2, 3, 4, 5], [0, 1, 0, 2, 3, 2], [0, 1])).toEqual([]); });
});

describe.each([['desktop', 'kit-male', HERO_ONE_URL], ['mobile', 'kit-male', HERO_ONE_MOBILE_URL], ['desktop', 'kit-female', CAST_ONE_URL], ['mobile', 'kit-female', CAST_ONE_MOBILE_URL]] as const)('%s, %s', (tier, sex, url) => {
  const phone = tier === 'mobile', cuts = Object.keys(MADE_CLOTHES).filter((k) => MADE_CLOTHES[k][buildOf(sex)!]);
  it.each(cuts)('%s: one mesh on one sheet, inside its limits, with every point in a colour zone', async (cut) => {
    const file = MADE_CLOTHES[cut][buildOf(sex)!]![phone ? 'phone' : 'url'];
    expect(existsSync(`public${file}`)).toBe(true); expect(statSync(`public${file}`).size).toBeLessThan(phone ? 600_000 : 2_000_000);
    const scene = new Scene(new NullEngine()), c = await real('', data(file), scene, undefined, '.glb'), m = c.meshes.filter((x) => x.getTotalVertices() > 0) as Mesh[]; expect(m).toHaveLength(1);
    expect(m[0].getTotalIndices() / 3).toBeLessThanOrEqual(phone ? 3_000 : 9_000); const note = (m[0].material!.metadata as { gltf: { extras: { felCloth: { zones: number[]; side: number } } } }).gltf.extras.felCloth;
    expect(note.zones).toHaveLength(ZONES.length); expect(note.zones.reduce((a, b) => a + b, 0)).toBe(m[0].getTotalVertices()); expect(note.zones.every((n, z) => n > 0 || ((cut === 'trousers' || cut === 'shoes_court') && z === 5))).toBe(true); expect(c.skeletons[0].bones).toHaveLength(22);
  });
  it('hangs in the code-built one, on the body’s own bones, and comes off again; a colour is a colour', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), look = (colour: string, on = true) => player(on ? doc([{ ...HOODIE, colour }]) : doc([]), sex);
    await bringClothes(b.scene, look('#3D4350').creator, sex, tier); dressHeroOne(b.body, look('#3D4350'), b.scene, tier);
    const m = madeOn(b.body.root)!, skin = b.body.meshes.find((x) => x.name === 'Body_c7')!; expect(m).not.toBeNull(); expect(m.skeleton).toBe(b.body.skeleton); expect(m.parent).toBe(skin.parent); expect(b.body.meshes).not.toContain(m);
    expect(clothMeshOf(b.body.root)!.isVisible).toBe(false); expect(b.body.meshes.filter((x) => /^Kit_tops_/.test(x.name)).some((x) => x.isVisible)).toBe(false);
    const drawn = (): number => b.body.meshes.filter((x) => /^Body(_c7)?$/.test(x.name)).reduce((n, x) => n + x.getTotalIndices() / 3, 0), under = drawn();
    const was = m.getVerticesData('color')![0]; dressHeroOne(b.body, look('#C8102E'), b.scene, tier); expect(madeOn(b.body.root)).toBe(m); expect(m.getVerticesData('color')![0]).toBeGreaterThan(was);
    dressHeroOne(b.body, look('', false), b.scene, tier); expect(madeOn(b.body.root)).toBeNull(); expect(clothMeshOf(b.body.root)).toBeNull(); expect(drawn()).toBeGreaterThan(under);
    dressHeroOne(b.body, look('#3D4350'), b.scene, tier); expect(madeOn(b.body.root)).toBe(m); expect((m.material as PBRMaterial).ambientTexture).toBeNull();
  });
  it('the jacket hangs over a tee, which stays, and clears it; the file’s own top goes', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), d = doc([{ id: 't', kind: 'top', style: 'tee', colour: '#E8E4DA', fit: 0.4 }, { id: 'j', kind: 'top', style: 'jacket', colour: '#22252E' }]); await bringClothes(b.scene, d, sex, tier); dressHeroOne(b.body, player(d, sex), b.scene, tier);
    const m = madeOn(b.body.root)!; expect(m).not.toBeNull(); expect(m.name).toMatch(/^Cloth_jacket_/); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true); expect(clothMeshOf(b.body.root)!.getTotalIndices()).toBeGreaterThan(300); expect(b.body.meshes.filter((x) => /^Kit_tops_/.test(x.name)).some((x) => x.isVisible)).toBe(false);
    const alone = Float32Array.from(m.getVerticesData('position')!); dressHeroOne(b.body, player(doc([d.clothes[1]]), sex), b.scene, tier); expect(madeOn(b.body.root)).toBe(m); expect(Array.from(m.getVerticesData('position')!).some((v, i) => Math.abs(v - alone[i]) > 0.001)).toBe(true);
  });
  it('covers no point of this body’s head or hands, and most of its arms and trunk', async () => {
    const b = await up(url, tier), R = skinOf(b.body as never, b.scene)!, hid = insideHoodie(R.body.getVerticesData('position')!), n: Record<string, [number, number]> = {};
    for (let v = 0; v < hid.length; v++) { const a = (n[ATOMS[R.atom[v]]] ??= [0, 0]); a[0] += hid[v]; a[1]++; }
    for (const a of Object.keys(n)) if (/^(face|scalp|ears|(hand|thigh|shin|foot)[LR])$/.test(a)) expect(n[a][0], `${a}: ${n[a]}`).toBe(0);
    expect(n.face[1]).toBeGreaterThan(200); expect(n.scalp[1]).toBeGreaterThan(20); expect(n.handL[1]).toBeGreaterThan(20); expect(hid.reduce((x, y) => x + y, 0)).toBeGreaterThan(hid.length * 0.1);
  });
  it('the trousers cover no point of its head, hands or feet, and hang beside the hoodie; the file’s shorts go, the tape comes and goes', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), R = skinOf(b.body as never, b.scene)!, hid = insideTrousers(R.body.getVerticesData('position')!), hit = new Set<string>(); for (let v = 0; v < hid.length; v++) if (hid[v]) hit.add(ATOMS[R.atom[v]]); for (const a of ['face', 'scalp', 'ears', 'handL', 'handR', 'footL', 'footR', 'upperArmL']) expect(hit.has(a), a).toBe(false); for (const a of ['thighL', 'thighR', 'shinL', 'shinR']) expect(hit.has(a), a).toBe(true);
    const d = doc([PANTS, HOODIE]); await bringClothes(b.scene, d, sex, tier); dressHeroOne(b.body, player(d, sex), b.scene, tier); const leg = madeOn(b.body.root, 'bottom')!; expect(leg).not.toBeNull(); expect(madeOn(b.body.root)).not.toBeNull(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(false); expect(b.body.meshes.filter((x) => /^Kit_shorts_/.test(x.name)).some((x) => x.isVisible)).toBe(false);
    const plain = leg.getTotalIndices(); dressHeroOne(b.body, player(doc([{ ...PANTS, colour2: '#FFFFFF', tone: 'stripe' }, HOODIE]), sex), b.scene, tier); expect(madeOn(b.body.root, 'bottom')).toBe(leg); expect(leg.getTotalIndices()).toBeGreaterThan(plain);
    dressHeroOne(b.body, player(doc([{ ...PANTS, leg: 'capri' }, HOODIE]), sex), b.scene, tier); expect(madeOn(b.body.root, 'bottom')).toBeNull(); expect(madeOn(b.body.root)).not.toBeNull(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
  });
  it('the court shoe takes the code-built one’s place under the trousers; the file’s own pair and the foot go, and come back', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), SHOES: CreatorCloth = { id: 's', kind: 'feet', style: 'shoes', colour: '#D0C6AF', colour2: '#22252E', shaft: 'ankle' }, d = doc([PANTS, SHOES]); await bringClothes(b.scene, d, sex, tier); dressHeroOne(b.body, player(d, sex), b.scene, tier);
    const shoe = madeOn(b.body.root, 'feet')!; expect(shoe).not.toBeNull(); expect(shoe.skeleton).toBe(b.body.skeleton); expect(clothMeshOf(b.body.root)!.isVisible).toBe(false); expect(b.body.meshes.filter((x) => /^Kit_shoes_/.test(x.name)).some((x) => x.isVisible)).toBe(false); expect((shoe.material as PBRMaterial).metallicTexture).not.toBeNull();
    const y = Array.from(shoe.getVerticesData('position')!).filter((_, i) => i % 3 === 1); expect(Math.min(...y)).toBeGreaterThan(-0.03); expect(Math.max(...y)).toBeLessThan(0.23);
    dressHeroOne(b.body, player(doc([PANTS]), sex), b.scene, tier); expect(madeOn(b.body.root, 'feet')).toBeNull(); expect(madeOn(b.body.root, 'bottom')).not.toBeNull();
  });
  it('trousers clear a tee tucked into them and the look’s own boots; a tee picked after them is let out over them', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), TEE: CreatorCloth = { id: 't', kind: 'top', style: 'tee', colour: '#E8E4DA', fit: 0.4 }, SHOES: CreatorCloth = { id: 's', kind: 'feet', style: 'boots', colour: '#D0C6AF', shaft: 'ankle' };
    const wear = async (list: CreatorCloth[]): Promise<Float32Array> => { const d = doc(list); await bringClothes(b.scene, d, sex, tier); dressHeroOne(b.body, player(d, sex), b.scene, tier); return Float32Array.from(madeOn(b.body.root, 'bottom')!.getVerticesData('position')!); };
    const far = (p: Float32Array, q: Float32Array, y0: number, y1: number): number => p.reduce((m, x, i) => { const y = p[i - (i % 3) + 1]; return y > y0 && y < y1 ? Math.max(m, Math.abs(x - q[i])) : m; }, 0);
    const plain = await wear([PANTS]), tee = await wear([TEE, PANTS]); expect(far(plain, tee, 0.9, 1.1)).toBeGreaterThan(0.0005); expect(far(plain, tee, 0.9, 1.1)).toBeLessThan(0.05); expect(far(plain, tee, 0, 0.45)).toBeLessThan(0.0005);
    const shod = await wear([PANTS, SHOES]); expect(far(plain, shod, 0, 0.2)).toBeGreaterThan(0.002); expect(far(plain, shod, 0.65, 1.1)).toBeLessThan(0.0005);
    const later = await wear([PANTS, TEE]); expect(Array.from(later)).toEqual(Array.from(plain)); const built = clothMeshOf(b.body.root)!; expect(built.isVisible).toBe(true); expect(Array.from(built.getVerticesData('position')!).every(Number.isFinite)).toBe(true);
  });
  it('trousers that stand out further push the hem out, and are still drawn', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), d = doc([{ ...PANTS, fit: 1, leg: 'capri' }, HOODIE]);   // (a cut that has no file)
    await bringClothes(b.scene, d, sex, tier);
    dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); const m = madeOn(b.body.root)!, plain = Float32Array.from(m.getVerticesData('position')!); dressHeroOne(b.body, player(d, sex), b.scene, tier);
    const now = m.getVerticesData('position')!, moved = plain.reduce((a, x, i) => Math.max(a, Math.abs(x - now[i])), 0); expect(moved).toBeGreaterThan(0.004); expect(moved).toBeLessThan(0.06); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
    dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(Array.from(m.getVerticesData('position')!)).toEqual(Array.from(plain));
  });
  it('the code-built one stays when the file does not come, and at 0 nothing is fetched', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined); const load = fromDisk(true); const b = await up(url, tier); load.mockClear(); dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(load).not.toHaveBeenCalled(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
    turn(1); await bringClothes(b.scene, doc([HOODIE]), sex, tier); dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(madeOn(b.body.root)).toBeNull(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
  });
});
