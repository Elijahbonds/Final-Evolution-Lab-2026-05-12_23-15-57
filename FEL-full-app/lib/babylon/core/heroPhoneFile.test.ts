// heroPhoneFile — the forge hero's phone file: the chooser, and that the phone file is the SAME BODY (quality pass 8, plan #54).
// "Hero is not representative": a phone file with another skeleton would play every clip wrong on phones only, where no
// desktop test would see it. So the two GLBs' JSON chunks are read here and compared, joint for joint.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { FORGE_HERO_FULL_URL, FORGE_HERO_PHONE_URL, HERO_PHONE_FILE, forgeHeroFileFor, heroPhoneFileOn } from './heroPhoneFile';
import { bodyUrlForTier, KIT_BODY_MOBILE_URL, KIT_BODY_URL, SCAN_BODY_MOBILE_URL, SCAN_BODY_URL } from './heroBody';
import { FORGE_HERO_URL } from './athleteRoster';

interface Gltf {
  nodes: Array<{ name?: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[]; mesh?: number; skin?: number }>;
  skins: Array<{ joints: number[]; skeleton?: number }>;
  meshes: Array<{ name?: string; primitives: Array<{ targets?: unknown[]; attributes: Record<string, number> }> }>;
  materials: Array<{ name?: string }>;
  images?: unknown[];
  animations?: unknown[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
}
/** The JSON chunk of a binary glTF: a 12-byte header, then a chunk of (length, type 'JSON', bytes). */
function glbJson(path: string): Gltf {
  const b = readFileSync(path);
  expect(b.readUInt32LE(0)).toBe(0x46546c67);   // 'glTF'
  expect(b.readUInt32LE(16)).toBe(0x4e4f534a);  // 'JSON'
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf;
}
const disk = (url: string) => `public${url}`;
const onDisk = (url: string) => existsSync(disk(url));

describe('#54: the URL chooser', () => {
  it('phone tier + switch on → the phone file; desktop → the full file; switch off → the full file', () => {
    expect(forgeHeroFileFor(FORGE_HERO_FULL_URL, 'mobile', true)).toBe(FORGE_HERO_PHONE_URL);
    for (const tier of ['desktop', 'high', undefined, null]) expect(forgeHeroFileFor(FORGE_HERO_FULL_URL, tier, true)).toBe(FORGE_HERO_FULL_URL);
    expect(forgeHeroFileFor(FORGE_HERO_FULL_URL, 'mobile', false)).toBe(FORGE_HERO_FULL_URL);
  });

  it('a missing phone file → the full file', () => {
    expect(forgeHeroFileFor(FORGE_HERO_FULL_URL, 'mobile', true, () => false)).toBe(FORGE_HERO_FULL_URL);
    expect(forgeHeroFileFor(FORGE_HERO_FULL_URL, 'mobile', true, onDisk)).toBe(FORGE_HERO_PHONE_URL);   // it is shipped today
  });

  it('any other file is never touched, and the phone file is never swapped again', () => {
    for (const u of ['/models/athletes/atlas.glb', '/models/rivals/ace.glb', FORGE_HERO_PHONE_URL, 'fel-hero.glb', KIT_BODY_URL.male]) {
      expect(forgeHeroFileFor(u, 'mobile', true)).toBe(u);
    }
  });

  it('SHIPS OFF: with the switch as shipped, bodyUrlForTier answers exactly as before for every file and tier', () => {
    expect(HERO_PHONE_FILE).toBe(0);
    expect(heroPhoneFileOn()).toBe(false);
    expect(heroPhoneFileOn(1)).toBe(true);
    expect(FORGE_HERO_FULL_URL).toBe(FORGE_HERO_URL);   // one spelling of the forge hero's file
    for (const tier of ['mobile', 'desktop', 'high', undefined, null]) expect(bodyUrlForTier(FORGE_HERO_URL, tier)).toBe(FORGE_HERO_URL);
    // the bodies that already had phone files are untouched by this pass
    expect(bodyUrlForTier(SCAN_BODY_URL, 'mobile')).toBe(SCAN_BODY_MOBILE_URL);
    expect(bodyUrlForTier(KIT_BODY_URL.male, 'mobile', false)).toBe(KIT_BODY_MOBILE_URL.male);
    expect(bodyUrlForTier(KIT_BODY_URL.female, 'mobile', false)).toBe(KIT_BODY_MOBILE_URL.female);
    expect(bodyUrlForTier('/models/athletes/atlas.glb', 'mobile')).toBe('/models/athletes/atlas.glb');
  });
});

describe('#54: the phone file is the same body as the full file', () => {
  const full = glbJson(disk(FORGE_HERO_FULL_URL));
  const phone = glbJson(disk(FORGE_HERO_PHONE_URL));

  it('both files are shipped, and the phone file is the smaller one', () => {
    expect(statSync(disk(FORGE_HERO_PHONE_URL)).size).toBeLessThan(statSync(disk(FORGE_HERO_FULL_URL)).size);
    expect(statSync(disk(FORGE_HERO_PHONE_URL)).size).toBeLessThan(2.4e6);
  });

  it('the same nodes, in the same order, with the same names, parents and rest pose', () => {
    expect(phone.nodes.length).toBe(full.nodes.length);
    expect(phone.nodes.map((n) => n.name)).toEqual(full.nodes.map((n) => n.name));
    expect(phone.nodes.map((n) => n.children ?? [])).toEqual(full.nodes.map((n) => n.children ?? []));
    expect(phone.nodes.map((n) => [n.translation, n.rotation, n.scale])).toEqual(full.nodes.map((n) => [n.translation, n.rotation, n.scale]));
  });

  it('the same skins on the same 22 joints, by name', () => {
    expect(phone.skins.length).toBe(full.skins.length);
    expect(phone.skins.map((s) => s.joints)).toEqual(full.skins.map((s) => s.joints));
    const names = (g: Gltf) => g.skins[0].joints.map((j) => g.nodes[j].name);
    expect(names(phone)).toEqual(names(full));
    expect(names(full)).toHaveLength(22);
    expect(names(full)).toEqual(expect.arrayContaining(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase']));
  });

  it('the same meshes, morph targets, vertex attributes and materials: only the images may differ', () => {
    expect(phone.meshes.map((m) => m.name)).toEqual(full.meshes.map((m) => m.name));
    expect(phone.meshes.map((m) => m.primitives.map((p) => (p.targets ?? []).length))).toEqual(full.meshes.map((m) => m.primitives.map((p) => (p.targets ?? []).length)));
    expect(phone.meshes.map((m) => m.primitives.map((p) => Object.keys(p.attributes).sort()))).toEqual(full.meshes.map((m) => m.primitives.map((p) => Object.keys(p.attributes).sort())));
    expect(phone.materials.map((m) => m.name)).toEqual(full.materials.map((m) => m.name));
    expect(phone.images?.length).toBe(full.images?.length);
    expect(phone.animations?.length ?? 0).toBe(full.animations?.length ?? 0);
  });

  it('neither file needs a decoder the other does not (no Draco: no worker to start on a phone)', () => {
    expect([...(phone.extensionsRequired ?? [])].sort()).toEqual([...(full.extensionsRequired ?? [])].sort());
    for (const g of [full, phone]) expect(g.extensionsUsed ?? []).not.toContain('KHR_draco_mesh_compression');
  });
});
