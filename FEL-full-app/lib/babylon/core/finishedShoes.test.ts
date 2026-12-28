// lane/outfits: the Evolution Low-Tops on the finished bodies, on the real files (no GPU: the pictures are named in docs/BUILDER-BAR.md).
import { readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mesh, NullEngine, PBRMaterial, Scene, SceneLoader, TransformNode, type AbstractMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../anim/rigNormalize';
import { defaultEquipped, defaultFace, WEARABLES } from '../../closet/wearable-catalog';
import { emptyCreatorDoc } from '../../creator/look/doc';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL } from './castOne';
import { bringShoes, FINISHED_SHOES, isAnkle, shoesOf } from './finishedShoes';
import { finishHeroOne, HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { hideUnderBody } from './castOne';
import { dressHeroOne, sheetOf } from './heroOneDress';
import { CHALK, clothAlbedo, INK, linearOf, MAX_ZONES, paintOf } from './heroOnePaint';
import { ownMaterials } from './mirrorLook';
import { identityFrom, type PlayerIdentity } from './playerIdentity';

const player = (equipped: Record<string, string> = {}, palette: Record<string, string> | null = null, body = 'kit-male'): PlayerIdentity => identityFrom({ skins: [], look: { face: defaultFace(), equipped: { ...defaultEquipped(), ...equipped }, jersey: { number: 0, name: '' } } }, { body, guest: false, frame: null, palette } as never, null);
const real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader), data = (url: string): string => 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64');
const fromDisk = (gone = false) => vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => (gone ? Promise.reject(new Error('404')) : real('', data(file as string), scene, undefined, '.glb'))) as never);
afterEach(() => { vi.restoreAllMocks(); });
async function up(url: string, tier: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier; const c = await real('', data(url), scene, undefined, '.glb'); gateContainerRig(c, url);
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[];
  ownMaterials(root, meshes); finishHeroOne(meshes, scene, tier); hideUnderBody(meshes); return { scene, body: { root, skeleton: inst.skeletons[0], meshes } };
}
const box = (m: AbstractMesh): { lo: number[]; hi: number[] } => { const P = m.getVerticesData('position')!, I = m.getIndices()!, lo = [9, 9, 9], hi = [-9, -9, -9]; for (const v of I) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v * 3 + k]); hi[k] = Math.max(hi[k], P[v * 3 + k]); } return { lo, hi }; };
const live = (m: AbstractMesh): boolean => m.isEnabled(false) && m.isVisible;

describe('which pair', () => {
  it('only the bought pair has a file, and clothes that cover the feet, or a full suit, go before it', () => {
    expect(Object.keys(FINISHED_SHOES)).toEqual(['shoes_evo']); for (const k of Object.keys(FINISHED_SHOES)) expect(WEARABLES.find((w) => w.itemId === k)?.slot).toBe('shoes');
    expect([shoesOf(player()), shoesOf(player({ shoes: 'shoes_evo' })), shoesOf(player({ shoes: 'shoes_flight' })), shoesOf(player({ shoes: 'toString' })), shoesOf(player({ shoes: 'shoes_evo' }), 0)]).toEqual([null, 'shoes_evo', null, null, null]);
    const doc = emptyCreatorDoc(), id = player({ shoes: 'shoes_evo' }); expect(shoesOf({ ...id, creator: doc })).toBe('shoes_evo');
    expect(shoesOf({ ...id, creator: { ...doc, flags: { ...doc.flags, suit: true } } })).toBeNull(); expect(shoesOf({ ...id, creator: { ...doc, clothes: [{ id: 'c', kind: 'feet', style: 'runner', colour: '#111111' }] } as never })).toBeNull();
  });
});

describe.each([['desktop', 'kit-male', HERO_ONE_URL], ['mobile', 'kit-male', HERO_ONE_MOBILE_URL], ['desktop', 'kit-female', CAST_ONE_URL], ['mobile', 'kit-female', CAST_ONE_MOBILE_URL]] as const)('%s, %s', (tier, sex, url) => {
  const evo = (palette: Record<string, string> | null = null): PlayerIdentity => player({ shoes: 'shoes_evo' }, palette, sex), phone = tier === 'mobile';
  it('goes on with the body, off with another pair, and on again as the same parts', async () => {
    fromDisk(); const b = await up(url, tier), free = b.body.meshes.length, tris = (): number => b.body.meshes.filter(live).reduce((a, m) => a + (m as Mesh).getTotalIndices() / 3, 0);
    dressHeroOne(b.body, player({}, null, sex), b.scene, tier); const before = tris(), n = b.body.meshes.filter(live).length;
    await bringShoes(b.scene, evo(), tier); dressHeroOne(b.body, evo(), b.scene, tier);
    const shoe = b.body.meshes.find((m) => m.name.startsWith('Kit_shoes_shoes_evo'))!, ankle = b.body.meshes.find(isAnkle)!, skin = b.body.meshes.find((m) => m.name === 'Body')!;
    expect(b.body.meshes.length).toBe(free + 2); for (const m of [shoe, ankle]) { expect(live(m)).toBe(true); expect(m.skeleton).toBe(b.body.skeleton); expect(m.parent).toBe(skin.parent); } expect(ankle.material).toBe(skin.material);
    // the made pair is gone and no skin under the clothes comes out for it: a pair costs two parts more on a phone, one on a computer
    if (!phone) expect(b.body.meshes.find((m) => /^Kit_shoes_(hero|cast)_one/.test(m.name))!.isVisible).toBe(false); expect(b.body.meshes.filter((m) => m.name.startsWith('Body_under')).some(live)).toBe(false);
    expect(b.body.meshes.filter(live).length - n).toBe(phone ? 2 : 1); expect(tris() - before).toBeLessThan(phone ? 1_000 : 3_200);
    dressHeroOne(b.body, player({ shoes: 'shoes_flight' }, null, sex), b.scene, tier); expect([b.body.meshes.length, live(shoe), live(ankle), tris()]).toEqual([free, false, false, before]);
    dressHeroOne(b.body, evo(), b.scene, tier); expect(b.body.meshes).toContain(shoe); expect(live(shoe)).toBe(true); b.body.root.dispose(); expect(shoe.isDisposed()).toBe(true); b.scene.dispose();
  }, 60_000);
  it('the bare ankle wears the body\'s skin and never the face\'s, under the names a spawned body has in the game', async () => {
    fromDisk(); const b = await up(url, tier), skin = b.body.meshes.find((m) => m.name === 'Body')!; b.body.meshes.forEach((m, i) => { m.name = `${m.name}_c${200 + i}`; });
    await bringShoes(b.scene, evo(), tier); dressHeroOne(b.body, evo(), b.scene, tier); const ankle = b.body.meshes.find(isAnkle)!; expect(ankle.material).toBe(skin.material); expect(ankle.material!.name).not.toContain('face');
    expect(b.body.meshes.filter((m) => /^Kit_shoes_(hero|cast)_one/.test(m.name)).some((m) => m.isVisible)).toBe(false); b.scene.dispose();
  }, 60_000);
  it('asked for on a body that already stands, it changes when the file is there; a file that never comes leaves the made pair in its colour', async () => {
    fromDisk(); const b = await up(url, tier), on = (): boolean => b.body.meshes.some((m) => m.name.startsWith('Kit_shoes_shoes_evo')); dressHeroOne(b.body, evo(), b.scene, tier); expect(on()).toBe(false);
    await bringShoes(b.scene, evo(), tier); await Promise.resolve(); expect(on()).toBe(true); b.scene.dispose();
    vi.restoreAllMocks(); fromDisk(true); const said = vi.spyOn(console, 'warn').mockImplementation(() => undefined), q = await up(url, tier); await bringShoes(q.scene, evo(), tier); dressHeroOne(q.body, evo(), q.scene, tier);
    expect(said.mock.calls.flat().join()).toContain('the made pair stands in'); expect(q.body.meshes.filter((m) => /^Kit_/.test(m.name)).every(live)).toBe(true); q.scene.dispose();
  }, 60_000);
  it('stands on the court and not in it, and every colour goes to the sole and leaves the knit dark', async () => {
    fromDisk(); const b = await up(url, tier); await bringShoes(b.scene, evo(), tier); const made = phone ? null : box(b.body.meshes.find((m) => /^Kit_shoes_(hero|cast)_one/.test(m.name))!);
    dressHeroOne(b.body, evo(), b.scene, tier); const shoe = b.body.meshes.find((m) => m.name.startsWith('Kit_shoes_shoes_evo'))!, q = box(shoe), p = paintOf(shoe.material as PBRMaterial)!, sheet = sheetOf(shoe.material as PBRMaterial, phone)!;
    expect(q.lo[1]).toBeCloseTo(-0.010, 3);   // the court is the body's 0 in a match: a sole at the made pair's -0.028 stands inside it and is never seen
    if (made) { for (const k of [0, 2]) { expect(Math.abs(q.lo[k] - made.lo[k])).toBeLessThan(0.012); expect(Math.abs(q.hi[k] - made.hi[k])).toBeLessThan(0.012); } expect(made.hi[1] - q.hi[1]).toBeGreaterThan(0.08); }   // as long and as wide on the floor, and 8 cm lower: ankle bare
    expect(sheet.zones!.length).toBeLessThanOrEqual(MAX_ZONES); expect(sheet.zones!.every((z) => z.part === 'shoes' && z.rect![1] > 0.35)).toBe(true);   // (the knit, laces and sock lie above that line, or left of it: no zone, never painted)
    for (const [hex, line] of [['#101010', CHALK], ['#FFFFFF', INK], ['#1E3A8A', CHALK], ['#00E5FF', INK], ['#EF4444', INK]] as const) {
      dressHeroOne(b.body, evo({ shoes: hex }), b.scene, tier); const c = clothAlbedo(linearOf(hex)); expect([p.kind, ...[p.mains[0].x, p.mains[0].y, p.mains[0].z].map((v, i) => Math.abs(v - c[i]) < 1e-5)]).toEqual(['cloth', true, true, true]); expect(p.panels[0].x, hex).toBeCloseTo(line[0], 5);
    }
    b.scene.dispose();
  }, 60_000);
});

it('its size: under the shoe line of docs/OUTFITS.md on a computer, about the made pair on a phone, and small to fetch', () => {
  const tris = (url: string): number[] => { const f = readFileSync(`public${url}`), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()); return j.meshes.map((m: { primitives: { indices: number }[] }) => j.accessors[m.primitives[0].indices].count / 3); };
  const { url, phone } = FINISHED_SHOES.shoes_evo, d = tris(url), m = tris(phone); expect(d[0]).toBeLessThanOrEqual(8_000); expect(d[1]).toBeLessThan(1_500); expect(m[0]).toBeLessThanOrEqual(3_600); expect(m[1]).toBeLessThan(420);
  expect(statSync(`public${url}`).size).toBeLessThan(520_000); expect(statSync(`public${phone}`).size).toBeLessThan(430_000);
});
