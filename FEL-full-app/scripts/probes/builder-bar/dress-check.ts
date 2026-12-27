// (Under node the file loader's materials come from another copy of the engine, so nothing is coloured or painted here: that is the browser probe's and vitest's.)
// lane/builder-bar: a finished file dressed in everything the builder has, without a browser: what fails to fit, what is drawn, how long it takes.
//   [FAST=1] npx tsx scripts/probes/builder-bar/dress-check.ts <file.glb>...
import { readFileSync } from 'node:fs';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { defaultEquipped, defaultFace, HAIR_STYLES } from '../../../lib/closet/wearable-catalog';
import { BEARD_STYLES, emptyCreatorDoc } from '../../../lib/creator/look/doc';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
import { finishHeroOne } from '../../../lib/babylon/core/heroOne';
import { dressHeroOne, skinOf } from '../../../lib/babylon/core/heroOneDress';
import { HERO_ONE_CAN } from '../../../lib/babylon/core/heroOneWho';
import { ownMaterials } from '../../../lib/babylon/core/mirrorLook';
import { identityFrom, type PlayerIdentity } from '../../../lib/babylon/core/playerIdentity';
import { hairMeshesOf } from '../../../lib/babylon/creator/hair/renderHair';

const can = { ...HERO_ONE_CAN, faces: true }, t0 = Date.now(), say = (...a: unknown[]): void => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
const look = (face: object = {}, creator: unknown = null, eq: object = {}): PlayerIdentity => ({ ...identityFrom({ skins: [], look: { face: { ...defaultFace(), ...face }, equipped: { ...defaultEquipped(), ...eq }, jersey: { number: 7, name: 'ACE' } } }, { body: 'kit-male', guest: false } as never, null), creator } as PlayerIdentity);
async function main(): Promise<void> {
  for (const f of process.argv.slice(2)) {
    const tier = /mobile/.test(f) ? 'mobile' : 'desktop', scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier;
    const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(f).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, f);
    const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes); finishHeroOne(meshes, scene, tier);
    const body = { root, skeleton: inst.skeletons[0], meshes }, put = (id: PlayerIdentity) => dressHeroOne(body, id, scene, tier, can);
    let t = Date.now(); put(look()); say(f, 'plain', Date.now() - t, 'ms', meshes.map((m) => `${m.name}/${m.material?.name}`).join(' '));
    const R = skinOf(body, scene)!; say('one skin', R.body.getTotalVertices(), R.parts.map((p) => `${p.mesh.name} ${p.count}`).join(', '));
    let most = 0; const hairTris = () => { most = Math.max(most, hairMeshesOf(root).reduce((a, m) => a + m.getTotalIndices() / 3, 0)); };
    const bad: string[] = []; const h0 = Date.now(); for (const hairStyle of process.env.FAST ? ['Afro'] : HAIR_STYLES) try { put(look({ hairStyle, sliders: { faceRound: 0.8 } })); hairTris(); } catch (e) { bad.push(`${hairStyle}: ${(e as Error).message}`); }
    say('styles', Date.now() - h0, 'ms');
    for (const beard of BEARD_STYLES) try { put(look({ hairStyle: 'Bald' }, { ...emptyCreatorDoc(), hair: { beard } })); hairTris(); if (!hairMeshesOf(root).length) bad.push(`${beard}: no mesh`); } catch (e) { bad.push(`${beard}: ${(e as Error).message}`); }
    say('hair and beards that do not fit:', bad.length ? bad : 'none', '; most triangles', most);
    const doc = { ...emptyCreatorDoc(), paint: [{ id: 'a', type: 'fill', region: 'forearmLeft', surface: 'both', at: { x: 0.5, y: 0.5, rot: 0, scale: 1, stretch: 1 }, colours: ['#1040C0'], opacity: 1, mirror: false }], clothes: [{ id: 'c1', kind: 'top', style: 'hoodie', colour: '#444444' }] };
    t = Date.now(); put(look({}, doc)); say('paint and a hoodie', Date.now() - t, 'ms, skin points hidden', ((R.body.metadata as { felClothHide?: Uint8Array }).felClothHide ?? new Uint8Array()).reduce((a, x) => a + x, 0));
    say('drawn', meshes.filter((m) => m.isVisible && m.isEnabled(false)).map((m) => `${m.name}:${(m as Mesh).getTotalIndices() / 3}`).join(' ')); scene.dispose();
  }
  process.exit(0);
}
void main();
