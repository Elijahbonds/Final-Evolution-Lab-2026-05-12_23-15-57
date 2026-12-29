// lane/closet-clothes: the tailored hoodie on the finished bodies, on the real files (no GPU).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mesh, NullEngine, PBRMaterial, Scene, SceneLoader, TransformNode, type AbstractMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../anim/rigNormalize';
import { defaultEquipped, defaultFace } from '../../closet/wearable-catalog';
import { emptyCreatorDoc, type CreatorCloth, type CreatorDoc } from '../../creator/look/doc';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL, hideUnderBody } from './castOne';
import { bringClothes, buildOf, CLOSET_CLOTHES, colourPoints, insideHoodie, MADE_CLOTHES, madeOf, madeOn, withoutPiece, zoneColours, ZONES } from './finishedClothes';
import { finishHeroOne, HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { dressHeroOne, skinOf } from './heroOneDress';
import { ATOMS } from '../creator/paint/bodyChart';
import { ownMaterials } from './mirrorLook';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import { clothMeshOf } from '../creator/clothes/renderClothes';
import * as feelNow from '../../feel-panel/feel';

const HOODIE: CreatorCloth = { id: 'c1', kind: 'top', style: 'hoodie', colour: '#3D4350' };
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

describe('which clothes have a file', () => {
  it('ships off, and a hoodie in the cut the file has is the one that takes it', () => {
    expect(CLOSET_CLOTHES).toBe(0); expect(madeOf(doc([HOODIE]))).toBeNull(); expect(Object.keys(MADE_CLOTHES)).toEqual(['hoodie']);
    expect(madeOf(doc([HOODIE]), true)).toMatchObject({ style: 'hoodie', at: 0 }); expect(madeOf(null, true)).toBeNull(); expect(madeOf(doc([]), true)).toBeNull();
    expect(madeOf(doc([{ id: 'p', kind: 'bottom', style: 'pants', colour: '#111111' }, { ...HOODIE, colour2: '#FFFFFF' }]), true)?.at).toBe(1);
  });
  it('another cut, a second top, paint on the clothes, a sculpted build and the full suit stay code-built', () => {
    for (const other of [{ sleeve: 'short' }, { hem: 'crop' }, { hood: 'up' }, { hood: 'none' }, { open: 0.5 }, { neck: 'v' }, { colour2: '#FFFFFF', tone: 'yoke' }, { style: 'tee' }] as Partial<CreatorCloth>[]) expect(madeOf(doc([{ ...HOODIE, ...other }]), true), JSON.stringify(other)).toBeNull();
    expect(madeOf(doc([HOODIE, { ...HOODIE, id: 'c2', style: 'jacket' }]), true)).toBeNull();
    const paint = (surface: string) => ({ paint: [{ id: 'a', type: 'fill', region: 'chest', surface, at: { x: 0.5, y: 0.5, rot: 0, scale: 1, stretch: 1 }, colours: ['#1040C0'], opacity: 1, mirror: false }] }) as never;
    expect(madeOf(doc([HOODIE], paint('both')), true)).toBeNull(); expect(madeOf(doc([HOODIE], paint('garments')), true)).toBeNull(); expect(madeOf(doc([HOODIE], paint('skin')), true)).not.toBeNull();
    const d = emptyCreatorDoc(); expect(madeOf(doc([HOODIE], { shape: { ...d.shape, girth: { chest: 1.3 } as never } }), true)).toBeNull(); expect(madeOf(doc([HOODIE], { flags: { ...d.flags, suit: true } }), true)).toBeNull();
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
describe('its colours', () => {
  it('one colour shades its own rib and lining; a second goes on the trim or the sleeves', () => {
    const one = zoneColours({ colour: '#3D4350', colour2: null, tone: 'trim' }), trim = zoneColours({ colour: '#3D4350', colour2: '#C8102E', tone: 'trim' }), arms = zoneColours({ colour: '#3D4350', colour2: '#C8102E', tone: 'sleeves' });
    expect(one).toHaveLength(ZONES.length); expect(one[1]).toEqual(one[0]); expect(one[2][0]).toBeLessThan(one[0][0]); expect(one[4][0]).toBeGreaterThan(one[0][0]);
    expect(zoneColours({ colour: '#111111', colour2: null, tone: 'trim' })[0][0]).toBeLessThan(0.007); /* black stays black */ expect(trim[2]).toEqual(arms[1]); expect(trim[0]).toEqual(one[0]); expect(trim[1]).toEqual(one[0]); expect(arms[2]).toEqual(one[2]);
    expect(Array.from(colourPoints([1, 0, 2], [[1, 0, 0], [9, 9, 9], [0, 0, 1]]))).toEqual([1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1]);
  });
  it('takes one piece out of the built clothes and leaves the others', () => { expect(withoutPiece([0, 1, 2, 3, 4, 5, 2, 3, 4], [0, 1, 0, 2, 3, 2], 1)).toEqual([0, 1, 2, 2, 3, 4]); });
});

describe.each([['desktop', 'kit-male', HERO_ONE_URL], ['mobile', 'kit-male', HERO_ONE_MOBILE_URL], ['desktop', 'kit-female', CAST_ONE_URL], ['mobile', 'kit-female', CAST_ONE_MOBILE_URL]] as const)('%s, %s', (tier, sex, url) => {
  const phone = tier === 'mobile', file = MADE_CLOTHES.hoodie[buildOf(sex)!][phone ? 'phone' : 'url'];
  it('one mesh on one sheet, inside its limits, with every point in a colour zone', async () => {
    expect(existsSync(`public${file}`)).toBe(true); expect(statSync(`public${file}`).size).toBeLessThan(phone ? 600_000 : 2_000_000);
    const scene = new Scene(new NullEngine()), c = await real('', data(file), scene, undefined, '.glb'), m = c.meshes.filter((x) => x.getTotalVertices() > 0) as Mesh[]; expect(m).toHaveLength(1);
    expect(m[0].getTotalIndices() / 3).toBeLessThanOrEqual(phone ? 3_000 : 9_000); const note = (m[0].material!.metadata as { gltf: { extras: { felCloth: { zones: number[]; side: number } } } }).gltf.extras.felCloth;
    expect(note.zones).toHaveLength(ZONES.length); expect(note.zones.reduce((a, b) => a + b, 0)).toBe(m[0].getTotalVertices()); expect(note.zones.every((n) => n > 0)).toBe(true); expect(c.skeletons[0].bones).toHaveLength(22);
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
  it('covers no point of this body’s head or hands, and most of its arms and trunk', async () => {
    const b = await up(url, tier), R = skinOf(b.body as never, b.scene)!, hid = insideHoodie(R.body.getVerticesData('position')!), n: Record<string, [number, number]> = {};
    for (let v = 0; v < hid.length; v++) { const a = (n[ATOMS[R.atom[v]]] ??= [0, 0]); a[0] += hid[v]; a[1]++; }
    for (const a of Object.keys(n)) if (/^(face|scalp|ears|(hand|thigh|shin|foot)[LR])$/.test(a)) expect(n[a][0], `${a}: ${n[a]}`).toBe(0);
    expect(n.face[1]).toBeGreaterThan(200); expect(n.scalp[1]).toBeGreaterThan(20); expect(n.handL[1]).toBeGreaterThan(20); expect(hid.reduce((x, y) => x + y, 0)).toBeGreaterThan(hid.length * 0.1);
  });
  it('trousers that stand out further push the hem out, and are still drawn', async () => {
    fromDisk(); turn(1); const b = await up(url, tier), d = doc([{ id: 'p', kind: 'bottom', style: 'pants', colour: '#4A5240', fit: 1 }, HOODIE]); await bringClothes(b.scene, d, sex, tier);
    dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); const m = madeOn(b.body.root)!, plain = Float32Array.from(m.getVerticesData('position')!); dressHeroOne(b.body, player(d, sex), b.scene, tier);
    const now = m.getVerticesData('position')!, moved = plain.reduce((a, x, i) => Math.max(a, Math.abs(x - now[i])), 0); expect(moved).toBeGreaterThan(0.004); expect(moved).toBeLessThan(0.06); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
    dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(Array.from(m.getVerticesData('position')!)).toEqual(Array.from(plain));
  });
  it('the code-built one stays when the file does not come, and at 0 nothing is fetched', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined); const load = fromDisk(true); const b = await up(url, tier); load.mockClear(); dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(load).not.toHaveBeenCalled(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
    turn(1); await bringClothes(b.scene, doc([HOODIE]), sex, tier); dressHeroOne(b.body, player(doc([HOODIE]), sex), b.scene, tier); expect(madeOn(b.body.root)).toBeNull(); expect(clothMeshOf(b.body.root)!.isVisible).toBe(true);
  });
});
