// lane/adv-phone (2026-12-08): the story inside its phone row (group "Perf · story phone"). The rules are pure and held here; the
// fold is run on a NullEngine scene with thin-instanced kit parts as dress.ts makes them.
import { describe, expect, it } from 'vitest';
import { Color3, Matrix, MeshBuilder, NullEngine, PBRMaterial, Quaternion, Scene, StandardMaterial, Vector3, VertexBuffer } from '@babylonjs/core';
import {
  distToArea, FAR_HUB_HYSTERESIS, farHubHidden, foldRecipe, hubDressing, mountStoryPhonePerf, phoneNeverCasts, phoneTierOf,
  STORY_PHONE_CAPS, STORY_PHONE_FAR_HUB, STORY_PHONE_SCENE, STORY_PHONE_STREAKS, storyStreakCaps, UNCAST_SWEEP_FRAMES,
} from './storyPhonePerf';
import { SPARK_CAPACITY, SPEED_LINE_CAPACITY, SPEED_LINE_RATE } from '../../racing/speedFx';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { buildHub } from './hub/hub';

describe('perf.storyPhone* knobs', () => {
  it('ship on, and 0 is today; the far-hub distance is the shipped constant', () => {
    for (const [id, def] of [['perf.storyPhoneStreaks', STORY_PHONE_STREAKS], ['perf.storyPhoneScene', STORY_PHONE_SCENE], ['perf.storyPhoneFarHub', STORY_PHONE_FAR_HUB]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect(k.def, id).toBe(def);
      expect(k.min, id).toBe(0);
      expect(k.group, id).toBe('Perf · story phone');
    }
  });
});

describe('the streak and spark caps', () => {
  it('apply on a phone with the knob on, and nowhere else', () => {
    expect(storyStreakCaps(true, 1)).toEqual({ streakCap: STORY_PHONE_CAPS.streaks, sparkCap: STORY_PHONE_CAPS.sparks });
    expect(storyStreakCaps(true, 0)).toBeNull();
    expect(storyStreakCaps(false, 1)).toBeNull();
    expect(phoneTierOf({ metadata: { felTier: 'mobile' } })).toBe(true);
    expect(phoneTierOf({ metadata: { felTier: 'desktop' } })).toBe(false);
    expect(phoneTierOf({ metadata: null })).toBe(false);
  });

  it('leave room under the row: streaks and sparks together at most the row\'s 80 live particles, each below its own system size', () => {
    expect(STORY_PHONE_CAPS.streaks + STORY_PHONE_CAPS.sparks).toBeLessThanOrEqual(80);
    expect(STORY_PHONE_CAPS.streaks).toBeLessThan(SPEED_LINE_CAPACITY);
    expect(STORY_PHONE_CAPS.sparks).toBeLessThan(SPARK_CAPACITY);
    // the streaks' own design at a smooth frame (240 a second, 0.18–0.3 s life) averages fewer alive than the cap: the cap bites only
    // when a dropped frame emits a whole frame's worth at once
    expect(SPEED_LINE_RATE * ((0.18 + 0.3) / 2)).toBeLessThanOrEqual(STORY_PHONE_CAPS.streaks + 10);
  });
});

describe('the far hub', () => {
  const hub = buildHub().area;
  it('measures from the hub\'s floor on the ground plane', () => {
    expect(distToArea(0, 0, hub)).toBe(0);
    expect(distToArea(0, -336, hub)).toBe(300);
    expect(distToArea(40, -36, hub)).toBe(4);
  });
  it('hides past the distance, shows again 10 m nearer, never with 0', () => {
    const d = STORY_PHONE_FAR_HUB;
    expect(farHubHidden(d + 1, d, false)).toBe(true);
    expect(farHubHidden(d - 1, d, false)).toBe(false);
    expect(farHubHidden(d - FAR_HUB_HYSTERESIS + 1, d, true)).toBe(true);
    expect(farHubHidden(d - FAR_HUB_HYSTERESIS - 1, d, true)).toBe(false);
    expect(farHubHidden(10_000, 0, false)).toBe(false);
  });
  it('the hub\'s small dressing only: never its floor, rim or upper level, never World 1', () => {
    for (const n of ['spp_hub_props_0', 'dress_hub_lip', 'dress_hub_cap', 'dress_hub_post', 'story_hub_decor', 'story_gate_gate.w1']) expect(hubDressing(n), n).toBe(true);
    for (const n of ['story_hub_ground', 'story_hub_block', 'story_hub_wall', 'dress_w1_lip', 'story_w1_decor', 'w1art_stone', 'dress_prop_oak_0']) expect(hubDressing(n), n).toBe(false);
  });
});

describe('what never casts on a phone', () => {
  it('the dressing, the Stonerise art and this module; never a body or the world', () => {
    for (const n of ['dress_prop_oak_0', 'dress_hub_lip', 'w1art_birds', 'w1art_stone', 'spp_hub_props_0']) expect(phoneNeverCasts(n), n).toBe(true);
    for (const n of ['Body_c25', 'partner_body', 'c1.skitter.1_b', 'story_hub_decor', 'story_gate_gate.w1', 'boss.ch1_b']) expect(phoneNeverCasts(n), n).toBe(false);
    expect(UNCAST_SWEEP_FRAMES[0]).toBeGreaterThan(1);   // after the light rig's one-frame-late judgement
  });
});

describe('the hub props fold', () => {
  const kitPart = (scene: Scene, name: string, matName: string, hex: string, at: Array<[number, number, number]>) => {
    const m = MeshBuilder.CreateBox(name, { size: 0.5 }, scene);
    const mat = new PBRMaterial(matName, scene);
    mat.albedoColor = Color3.FromHexString(hex).toLinearSpace(); mat.metallic = 0; mat.roughness = 0.9;
    m.material = mat;
    for (const [x, y, z] of at) m.thinInstanceAdd(Matrix.Compose(new Vector3(2, 2, 2), Quaternion.RotationYawPitchRoll(0.7, 0, 0), new Vector3(x, y, z)), false);
    m.thinInstanceBufferUpdated('matrix');
    return m;
  };

  it('folds the hub\'s parts into one mesh, each copy where its instance stood, its albedo in its vertices; leaves World 1\'s alone', () => {
    const engine = new NullEngine();
    (engine.getCaps() as { instancedArrays: boolean }).instancedArrays = true;   // a browser has them; the NullEngine says it has not
    const scene = new Scene(engine);
    const grass = kitPart(scene, 'dress_prop_grass_0', 'grass', '#4C9E58', [[3, 0, 10], [-6, 0, 20]]);
    const bark = kitPart(scene, 'dress_prop_oak_0', 'woodBark', '#8B5E3C', [[10, 0, -20]]);
    const w1 = kitPart(scene, 'dress_prop_pine_0', 'leafsDark', '#2F7A45', [[0, 0, -300]]);
    const uncast: string[] = [];
    const h = mountStoryPhonePerf(scene, { hubSouthZ: -110, hubArea: buildHub().area, farHubM: 0, uncast: (m) => uncast.push(m.name) });
    h.propsLanded();
    const out = scene.meshes.filter((m) => /^spp_hub_props_/.test(m.name));
    expect(out).toHaveLength(1);
    const f = out[0];
    expect(f.getTotalVertices()).toBe(24 * 3);
    expect(grass.isEnabled()).toBe(false);
    expect(bark.isEnabled()).toBe(false);
    expect(w1.isEnabled()).toBe(true);
    expect(uncast).toContain(f.name);
    expect(h.report()).toMatchObject({ hubPropParts: 2, hubProps: 3, hubFolded: 1 });
    // every vertex sits where an instance put it (the box's 0.25 half-size, scaled 2: within 0.71 m of a centre on the ground plane)
    const pos = f.getVerticesData(VertexBuffer.PositionKind)!, col = f.getVerticesData(VertexBuffer.ColorKind)!;
    const centres = [[3, 10], [-6, 20], [10, -20]];
    for (let i = 0; i < pos.length; i += 3) expect(Math.min(...centres.map(([x, z]) => Math.hypot(pos[i] - x, pos[i + 2] - z)))).toBeLessThan(0.71);
    // the colours are the parts' own albedo, and the material is white (albedo x vertex colour = the part's albedo)
    const g = (grass.material as PBRMaterial).albedoColor, b = (bark.material as PBRMaterial).albedoColor;
    const seen = new Set<string>();
    for (let i = 0; i < col.length; i += 4) seen.add([col[i], col[i + 1], col[i + 2]].map((v) => v.toFixed(5)).join(','));
    expect([...seen].sort()).toEqual([[g.r, g.g, g.b], [b.r, b.g, b.b]].map((c) => c.map((v) => v.toFixed(5)).join(',')).sort());
    expect((f.material as PBRMaterial).albedoColor.equals(Color3.White())).toBe(true);
    expect((f.material as PBRMaterial).roughness).toBe(0.9);
    // the probe's off: the scene as before
    h.setOn(false);
    expect(f.isEnabled()).toBe(false);
    expect(grass.isEnabled()).toBe(true);
    h.setOn(true);
    expect(f.isEnabled()).toBe(true);
    h.dispose();
    expect(grass.isEnabled()).toBe(true);
    scene.dispose();
  });

  it('keeps a part whose recipe differs in a mesh of its own', () => {
    const a = new PBRMaterial('a', new Scene(new NullEngine())); a.metallic = 0; a.roughness = 0.9;
    const b = a.clone('b'); b.roughness = 0.5;
    expect(foldRecipe(a)).not.toBe(foldRecipe(b));
    const c = a.clone('c'); c.albedoColor = Color3.Red();
    expect(foldRecipe(a)).toBe(foldRecipe(c));
    expect(foldRecipe(new StandardMaterial('s', a.getScene()) as never)).not.toBe(foldRecipe(a));
  });
});

describe('the far hub on a scene', () => {
  it('hides the hub\'s dressing past the distance and brings it back, and the probe\'s off shows it', () => {
    const scene = new Scene(new NullEngine());
    const lip = MeshBuilder.CreateBox('dress_hub_lip', { size: 1 }, scene);
    const gate = MeshBuilder.CreateBox('story_gate_gate.w1', { size: 1 }, scene);
    const floor = MeshBuilder.CreateBox('story_hub_ground', { size: 1 }, scene);
    const h = mountStoryPhonePerf(scene, { hubSouthZ: -110, hubArea: buildHub().area, farHubM: 250, uncast: () => {} });
    const cam = (z: number) => ({ globalPosition: { x: 0, z } });
    // drawn = on the camera's layers (a hidden caster would re-bake the phone's cached shadow map; the mask does not touch it)
    const drawn = (m: { layerMask: number; isVisible: boolean }) => (m.layerMask & 0x0fffffff) !== 0 && m.isVisible;
    const mask = lip.layerMask;
    h.update(cam(-100));
    expect(drawn(lip)).toBe(true);
    h.update(cam(-36 - 251));
    expect([drawn(lip), drawn(gate), drawn(floor)]).toEqual([false, false, true]);
    expect(lip.isVisible && gate.isVisible).toBe(true);
    h.update(cam(-36 - 245));   // inside the hysteresis: still hidden
    expect(drawn(lip)).toBe(false);
    h.setOn(false);
    expect(drawn(lip)).toBe(true);
    h.setOn(true);
    expect(drawn(lip)).toBe(false);
    h.update(cam(-36 - 200));
    expect(drawn(lip)).toBe(true);
    expect(lip.layerMask).toBe(mask);
    scene.dispose();
  });
});

describe('the placeholder bodies\' parts joined', () => {
  it('one mesh per material under the same pose, the same triangles where they stood; a lone part and another material untouched', async () => {
    const { buildCreatureBody, buildMonsterBody } = await import('./view');
    // lane/creature-size: the foes ship as one-mesh bodies now (art.foeBodiesV1 1); the join is for the primitives, so the test asks for them
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.foeBodiesV1', 0);
    const scene = new Scene(new NullEngine());
    const actor = (id: string) => ({ id, radius: 0.5, height: 1.6, pos: { x: 0, y: 0, z: 0 }, facingYaw: 0 }) as never;
    const worldVerts = (ms: { computeWorldMatrix(f: boolean): Matrix; getVerticesData(k: string): ArrayLike<number> | null }[]) => {
      const out: number[] = [];
      for (const m of ms) { const w = m.computeWorldMatrix(true), p = m.getVerticesData(VertexBuffer.PositionKind)!; for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); out.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)); } }
      return out.sort((a, b) => a - b);
    };
    const flyer = buildMonsterBody(scene, actor('f1'), 'flyer');
    flyer.root.position.set(3, 1, -40); flyer.root.rotation.y = 0.8; flyer.pose.rotation.x = 0.2;
    const before = worldVerts(flyer.meshes as never);
    const h = mountStoryPhonePerf(scene, { hubSouthZ: -110, hubArea: buildHub().area, farHubM: 0 });
    h.joinBody(flyer);
    expect(flyer.meshes).toHaveLength(1);
    expect(flyer.meshes[0].parent).toBe(flyer.pose);
    expect(flyer.meshes[0].name).toBe('f1_b');
    const after = worldVerts(flyer.meshes as never);
    expect(after.length).toBe(before.length);
    expect(Math.max(...after.map((v, i) => Math.abs(v - before[i])))).toBeLessThan(1e-3);
    const boss = buildMonsterBody(scene, actor('boss'), 'boss');   // a body and two weak points of another material: 3 → 2
    h.joinBody(boss);
    expect(boss.meshes).toHaveLength(2);
    const brute = buildMonsterBody(scene, actor('b1'), 'brute');   // one part: untouched
    const only = brute.meshes[0];
    h.joinBody(brute);
    expect(brute.meshes).toEqual([only]);
    const pal = buildCreatureBody(scene, actor('partner'), 'fire', 2);   // body, head, wings: 1
    h.joinBody(pal);
    expect(pal.meshes).toHaveLength(1);
    expect(h.report()).toMatchObject({ bodyPartsSaved: 1 + 1 + 2 });
    pal.dispose(); flyer.dispose();
    expect(pal.pose.isDisposed() && pal.meshes[0].isDisposed()).toBe(true);
    scene.dispose();
    resetFeelOverride('art.foeBodiesV1'); setFeelUser(false);
  });
});
