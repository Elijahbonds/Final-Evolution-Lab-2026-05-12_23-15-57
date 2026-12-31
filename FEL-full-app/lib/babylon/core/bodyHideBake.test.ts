// lane/perf-carry (KIT-FIT-PLAN 9.5): the body mask baked into the body files, applied before the first frame (bodyHideBake.ts).
// The bake (scripts/avatar/kit-fit/hide-bake.ts) runs the real fitting headless; here the game's side is held against the fitting it
// replaces: on a baked rival file, with kit.bakedHide on, applyKit leaves the body wearing EXACTLY the indices the runtime mask computes
// after the spawn's first frame (knob off, the CONTROL), before any frame is drawn; the mask step then keeps them (no rewrite); and
// every case the bake cannot vouch for falls back to the runtime mask.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ArcRotateCamera, MorphTarget, MorphTargetManager, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { applyKit } from './kit';
import { applyGarmentSet, garmentSetKnobs, garmentSetsFor, parseGarmentSet } from './kitGarmentSet';
import { gateContainerRig } from '../anim/rigNormalize';
import { maskBodyNow } from './bodyMask';
import { KIT_BAKED_HIDE, SHAPE_MORPH, hideItemOf, hideKey, keptIndices, packBits, unpackBits } from './bodyHideBake';
import { SHAPE_TARGET } from '../creator/shape/renderShape';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { registerAuthoredClips } from '../anim/authored';
import { neverBindPose, sanitizeImportedGroups } from '../anim/importSanitizer';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';

describe('bodyHideBake, the pure parts', () => {
  it('bits round-trip; a wrong length is refused', () => {
    const h = new Uint8Array(37); for (const v of [0, 5, 8, 36]) h[v] = 1;
    const back = new Uint8Array(37);
    expect(unpackBits(packBits(h), 37, back)).toBe(true);
    expect([...back]).toEqual([...h]);
    expect(unpackBits(packBits(h), 64, new Uint8Array(64))).toBe(false);
  });
  it('a triangle goes only when its three corners are hidden', () => {
    const hid = [1, 1, 1, 0];
    expect(keptIndices([0, 1, 2, 1, 2, 3], hid)).toEqual([1, 2, 3]);
  });
  it('keys: a short by the top it sits under; names parse as kit.kitOf does', () => {
    expect(hideKey('shorts', 'shorts_court', 'top_lab')).toBe('shorts:shorts_court@top_lab');
    expect(hideKey('tops', 'top_lab', 'x')).toBe('tops:top_lab');
    expect(hideItemOf('Kit_shoes_shoes_evo_primitive1_c4')).toEqual({ slot: 'shoes', itemId: 'shoes_evo' });
    expect(hideItemOf('KitSole_shoes_evo')).toBeNull();
  });
  it('the shape morph it refuses is the Creator one', () => expect(SHAPE_MORPH).toBe(SHAPE_TARGET));
  it('kit.bakedHide is a catalogue switch whose default is the constant', () => {
    const k = FEEL_KNOB_BY_ID.get('kit.bakedHide')!;
    expect([k.min, k.max, k.step, k.def]).toEqual([0, 1, 1, KIT_BAKED_HIDE]);
  });
});

describe('a baked rival: the skin hidden before the first frame, exactly as the runtime mask hides it', () => {
  let scene: Scene; let c: AssetContainer;
  beforeAll(async () => {
    scene = new Scene(new NullEngine());
    scene.activeCamera = new ArcRotateCamera('c', 0, 1, 3, new Vector3(0, 1, 0), scene);
    scene.metadata = { felTier: 'mobile', felModeId: 'onevone' };
    (scene.getEngine() as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
    c = await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync('public/models/rivals/ace.glb').toString('base64')}`, scene, undefined, '.glb');
    // as CharacterLibrary.loadContainer readies a body: the rig gate, then the garment sets its knobs give it (the bake measured these)
    gateContainerRig(c, '/models/rivals/ace.glb');
    for (const u of garmentSetsFor('/models/rivals/ace.glb', garmentSetKnobs())) applyGarmentSet(c, parseGarmentSet(new Uint8Array(readFileSync(`public${u}`)).buffer));
  }, 120_000);
  afterEach(() => resetFeelForTests());
  let n = 0;
  const knob = (v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride('kit.bakedHide', v); setFeelOverride('art.kitShoe', 0); };   // (the bake measured the file's own shoe; under the mended one a baked body falls back to the runtime mask, and has to be baked anew before kit.bakedHide goes on)
  /** A spawn as CharacterLibrary makes one: the kit, then the idle loop, one frame, the fitting. */
  const spawn = (on: number, before?: (meshes: AbstractMesh[]) => void) => {
    knob(on);
    const inst = c.instantiateModelsToScene((x) => `${x}_c${++n}`, false, { doNotInstantiate: true });
    for (const g of inst.animationGroups) g.stop();
    sanitizeImportedGroups(inst.animationGroups);
    const root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes();
    const animator = new CharacterAnimator(scene, inst.animationGroups);
    registerAuthoredClips(animator, scene, inst.skeletons[0], null); neverBindPose(animator, 'idle_stand');
    before?.(meshes);
    applyKit(meshes, null, 'onevone');
    const body = meshes.find((m) => /^Body/.test(m.name)) as Mesh;
    const atApply = Array.from(body.getIndices()!);
    animator.play('idle_stand', { loop: true });
    scene.render();
    const res = maskBodyNow(body, meshes)!;
    const md = body.metadata as { felBodyMask: { baked?: boolean; hidden: Uint8Array }; felBodyIndices0: number[] };
    const out = { atApply, after: Array.from(body.getIndices()!), full: md.felBodyIndices0.length, baked: !!md.felBodyMask.baked, hidden: md.felBodyMask.hidden, res, root };
    return out;
  };

  it('CONTROL (knob off): the body is whole until the fitting after the first frame hides its skin', () => {
    const off = spawn(0);
    expect(off.atApply.length).toBe(off.full);
    expect(off.after.length).toBeLessThan(off.full);
    expect(off.baked).toBe(false);
    off.root.dispose();
  });
  it('knob on: the same indices, already on the body when applyKit returns; the fitting keeps them and computes no mask', () => {
    const off = spawn(0), on = spawn(1);
    expect(on.atApply).toEqual(off.after);   // before any frame: exactly what the runtime mask makes after the first
    expect(on.after).toEqual(off.after);
    expect(on.baked).toBe(true);
    expect([...on.hidden]).toEqual([...off.hidden]);
    off.root.dispose(); on.root.dispose();
  });
  it('falls back to the runtime mask for a shaped garment (a Creator or NPC build), a garment not the baked one, or no bits', () => {
    const shaped = spawn(1, (meshes) => {
      const top = meshes.find((m) => /^Kit_tops_/.test(m.name)) as Mesh;
      const mtm = new MorphTargetManager(scene); mtm.addTarget(MorphTarget.FromMesh(top, SHAPE_MORPH, 0)); top.morphTargetManager = mtm;
    });
    expect(shaped.atApply.length).toBe(shaped.full);
    expect(shaped.baked).toBe(false);
    expect(shaped.after.length).toBeLessThan(shaped.full);
    const moved = spawn(1, (meshes) => {
      const top = meshes.find((m) => /^Kit_tops_/.test(m.name)) as Mesh;
      top.makeGeometryUnique(); const p = top.getVerticesData('position')!.slice(); p[0] += 0.001; top.setVerticesData('position', p);
    });
    expect(moved.atApply.length).toBe(moved.full);
    expect(moved.baked).toBe(false);
    const bare = spawn(1, (meshes) => {
      const body = meshes.find((m) => /^Body/.test(m.name))!;
      body.metadata = { ...body.metadata, gltf: { ...(body.metadata.gltf ?? {}), extras: {} } };
    });
    expect(bare.atApply.length).toBe(bare.full);
    expect(bare.baked).toBe(false);
    for (const s of [shaped, moved, bare]) s.root.dispose();
  });
});
