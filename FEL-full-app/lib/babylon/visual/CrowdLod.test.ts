// A9.9 (visual-foundation, 2026-10-06): a crowd body far from the camera drops its ink hull and its cast shadow.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DirectionalLight, FreeCamera, MeshBuilder, NullEngine, Scene, ShadowGenerator, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
import { CROWD_CHECK_EVERY, CROWD_FAR_M, CROWD_NEAR_M, CROWD_PHONE_CAST_NOW, CROWD_PHONE_CAST_ROWS, CROWD_INK_HOLD, crowdIsFar, crowdPhoneCastFor, registerCrowdBody } from './CrowdLod';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

describe('crowdIsFar', () => {
  it('goes far past CROWD_FAR_M and comes back only inside CROWD_NEAR_M (no flicker on the line)', () => {
    expect(CROWD_NEAR_M).toBeLessThan(CROWD_FAR_M);
    expect(crowdIsFar(CROWD_FAR_M + 0.1, false)).toBe(true);
    expect(crowdIsFar(CROWD_FAR_M - 0.1, false)).toBe(false);
    expect(crowdIsFar((CROWD_FAR_M + CROWD_NEAR_M) / 2, true)).toBe(true);    // in the gap it keeps what it was
    expect(crowdIsFar((CROWD_FAR_M + CROWD_NEAR_M) / 2, false)).toBe(false);
    expect(crowdIsFar(CROWD_NEAR_M - 0.1, true)).toBe(false);
    expect(crowdIsFar(NaN, true)).toBe(true);
  });
});

function world(tier?: string) {
  const scene = new Scene(new NullEngine());
  if (tier) (scene.metadata ??= {}).felTier = tier;
  const cam = new FreeCamera('cam', new Vector3(0, 1.6, 0), scene);
  scene.activeCamera = cam;
  const sun = new DirectionalLight('fel_sun', new Vector3(-0.5, -1, -0.3), scene);
  const gen = new ShadowGenerator(512, sun);
  const root = new TransformNode('onlooker', scene);
  const body = MeshBuilder.CreateBox('Body_c', {}, scene);
  body.parent = root;
  body.skeleton = new Skeleton('sk', 'sk', scene);
  body.renderOutline = true;   // what the ink pass gave it
  gen.addShadowCaster(body, false);
  const casts = () => (gen.getShadowMap()?.renderList ?? []).includes(body);
  const frames = (n: number) => { for (let i = 0; i < n; i++) scene.render(); };
  return { scene, root, body, casts, frames };
}

describe('the crowd rule on a scene', () => {
  it('a far body loses its ink and its cast shadow; walking the camera up gives both back', () => {
    const w = world('desktop');
    w.root.position.set(0, 0, CROWD_FAR_M + 5);
    registerCrowdBody(w.scene, w.root);
    w.frames(CROWD_CHECK_EVERY + 1);
    expect(w.body.renderOutline).toBe(false);
    expect(w.casts()).toBe(false);
    w.root.position.set(0, 0, CROWD_NEAR_M - 2);
    w.frames(CROWD_CHECK_EVERY + 1);
    expect(w.body.renderOutline).toBe(true);
    expect(w.casts()).toBe(true);
  });
  it('a near body keeps both — on desktop', () => {
    const w = world('desktop');
    w.root.position.set(0, 0, 4);
    registerCrowdBody(w.scene, w.root);
    w.frames(CROWD_CHECK_EVERY * 2);
    expect(w.body.renderOutline).toBe(true);
    expect(w.casts()).toBe(true);
  });
  it('on the phone tier a crowd body never casts into the map, near or far; its ink follows distance', () => {
    const w = world('mobile');
    w.root.position.set(0, 0, 4);
    registerCrowdBody(w.scene, w.root);
    w.frames(CROWD_CHECK_EVERY + 1);
    expect(w.casts()).toBe(false);
    expect(w.body.renderOutline).toBe(true);
  });
  it('scenery-seat: in the Dunk on a phone a line inked after the far check comes off at the next one, and is back when the body is near (perf.crowdInkHold)', () => {
    expect(CROWD_INK_HOLD).toBe(2);
    // [tier, mode, knob, is the late line still drawn far away]: 0, a desktop and any other mode are as before
    for (const [tier, mode, v, kept] of [['mobile', 'dunk', 1, false], ['mobile', 'dunk', 0, true], ['desktop', 'dunk', 1, true], ['mobile', 'onevone', 1, true]] as const) {
      setFeelUser(true); setFeelSession(null); setFeelOverride('perf.crowdInkHold', v);
      try {
        const w = world(tier); (w.scene.metadata as { felModeId?: string }).felModeId = mode;
        w.body.renderOutline = false;   // the body lands before the ink pass has seen it
        w.root.position.set(0, 0, CROWD_FAR_M + 5);
        registerCrowdBody(w.scene, w.root);
        w.frames(CROWD_CHECK_EVERY + 1);
        w.body.renderOutline = true;    // the ink pass, a frame after the far check
        w.frames(CROWD_CHECK_EVERY + 1);
        expect(w.body.renderOutline, `${tier} ${mode} ${v}`).toBe(kept);
        if (kept) continue;
        w.root.position.set(0, 0, CROWD_NEAR_M - 2);
        w.frames(CROWD_CHECK_EVERY + 1);
        expect(w.body.renderOutline).toBe(true);
      } finally { resetFeelOverride('perf.crowdInkHold'); setFeelUser(false); }
    }
  });
  it('dunk-row: at 2 (shipped) an onlooker in the Dunk on a phone has no line at any distance; a body of the game, a desktop and other modes keep theirs', () => {
    for (const [tier, mode, line] of [['mobile', 'dunk', false], ['desktop', 'dunk', true], ['mobile', 'onevone', true]] as const) {
      const w = world(tier); (w.scene.metadata as { felModeId?: string }).felModeId = mode;
      const rival = MeshBuilder.CreateBox('Body_rival', {}, w.scene); rival.skeleton = new Skeleton('r', 'r', w.scene); rival.renderOutline = true;   // never registered: not a crowd body
      w.root.position.set(0, 0, 4);
      registerCrowdBody(w.scene, w.root);
      w.frames(CROWD_CHECK_EVERY + 1);
      expect(w.body.renderOutline, `${tier} ${mode}`).toBe(line);
      w.root.position.set(0, 0, CROWD_FAR_M + 5); w.frames(CROWD_CHECK_EVERY + 1);
      w.root.position.set(0, 0, 4); w.frames(CROWD_CHECK_EVERY + 1);   // away and back
      expect(w.body.renderOutline, `${tier} ${mode} back`).toBe(line);
      expect(rival.renderOutline).toBe(true);
    }
  });
  it('one watcher per scene, however many bodies join', () => {
    const w = world('desktop');
    const before = w.scene.onBeforeRenderObservable.observers.length;
    registerCrowdBody(w.scene, w.root);
    registerCrowdBody(w.scene, new TransformNode('onlooker2', w.scene));
    expect(w.scene.onBeforeRenderObservable.observers.length - before).toBe(1);
    expect((w.scene.metadata as { felCrowdLod: { bodies: unknown[] } }).felCrowdLod.bodies.length).toBe(2);
  });
  it('a disposed body leaves the rule', () => {
    const w = world('desktop');
    w.root.position.set(0, 0, 30);
    registerCrowdBody(w.scene, w.root);
    w.root.dispose();
    expect(() => w.frames(CROWD_CHECK_EVERY * 2)).not.toThrow();
    expect((w.scene.metadata as { felCrowdLod: { bodies: unknown[] } }).felCrowdLod.bodies.length).toBe(0);
  });
});

// lane/models-p: a phone crowd body leaves the shadow map the moment it lands (perf.crowdPhoneCastNow), not at the first distance check —
// the body merge takes a body's shadow lists when it merges it, so a body merged before that check kept casting.
describe('perf.crowdPhoneCastNow', () => {
  const withKnob = <T>(v: number, f: () => T): T => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('perf.crowdPhoneCastNow', v);
    try { return f(); } finally { resetFeelOverride('perf.crowdPhoneCastNow'); setFeelUser(false); }
  };
  it('1: a phone body is out of the map at once, before any frame; 0: only after the first check (as before)', () => {
    expect(CROWD_PHONE_CAST_NOW === 0 || CROWD_PHONE_CAST_NOW === 1).toBe(true);
    withKnob(1, () => {
      const w = world('mobile');
      w.root.position.set(0, 0, 4);
      // the light rig judges a mesh that arrives after the venue on the frame after it was added (before the body lands) and puts it
      // back in the map: the body is taken out again on the next two frames
      const gen = (w.scene.getLightByName('fel_sun') as unknown as { getShadowGenerator(): ShadowGenerator }).getShadowGenerator();
      w.scene.onBeforeRenderObservable.addOnce(() => gen.addShadowCaster(w.body, false));
      registerCrowdBody(w.scene, w.root);
      expect(w.casts()).toBe(false);
      w.frames(1);
      expect(w.casts()).toBe(false);
    });
    withKnob(0, () => {
      const w = world('mobile');
      w.root.position.set(0, 0, 4);
      registerCrowdBody(w.scene, w.root);
      expect(w.casts()).toBe(true);
      w.frames(CROWD_CHECK_EVERY + 1);
      expect(w.casts()).toBe(false);
    });
  });
  it('1: whatever puts a phone body back in the map later (a re-fitted garment, a merged body), the next check takes it out', () => {
    withKnob(1, () => {
      const w = world('mobile');
      w.root.position.set(0, 0, 4);
      registerCrowdBody(w.scene, w.root);
      w.frames(3);
      const gen = (w.scene.getLightByName('fel_sun') as unknown as { getShadowGenerator(): ShadowGenerator }).getShadowGenerator();
      const merged = MeshBuilder.CreateBox('__felBody_1_Body_c', {}, w.scene);
      merged.parent = w.root; merged.skeleton = w.body.skeleton;
      gen.addShadowCaster(merged, false); gen.addShadowCaster(w.body, false);
      w.frames(CROWD_CHECK_EVERY + 1);
      const list = gen.getShadowMap()?.renderList ?? [];
      expect(list.includes(merged)).toBe(false);
      expect(list.includes(w.body)).toBe(false);
    });
  });
  it('models-q, scenery-seat: 1 runs only in the modes whose phone rows were measured; a scene with no mode follows the knob', () => {
    for (const id of CROWD_PHONE_CAST_ROWS) { expect(crowdPhoneCastFor(id, 1)).toBe(true); expect(crowdPhoneCastFor(id, 0)).toBe(false); }
    for (const id of ['karate_vs' /* the registry's name: the duel's scene calls itself karate-vs */, 'venice_hub', 'football']) expect(crowdPhoneCastFor(id, 1)).toBe(false);
    expect(crowdPhoneCastFor(undefined, 1)).toBe(true); expect(crowdPhoneCastFor(undefined, 0)).toBe(false);
  });
  it('models-q: every listed name is one a mode gives its own scene (the slalom is registered snowboard_slalom but its scene is snowboard)', () => {
    const dir = 'lib/babylon/modes';
    const src = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'modeConfigs.ts').map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
    const named = (id: string) => new RegExp(`modeId: '${id}'|MODE_ID = '${id}'`).test(src);
    expect(named('snowboard_slalom')).toBe(false);   // the control: a registry name alone does not count
    for (const id of CROWD_PHONE_CAST_ROWS) expect(named(id), id).toBe(true);
  });
  it('1 leaves a desktop body alone: the distance rule still decides there', () => {
    withKnob(1, () => {
      const w = world('desktop');
      w.root.position.set(0, 0, 4);
      registerCrowdBody(w.scene, w.root);
      expect(w.casts()).toBe(true);
      w.frames(CROWD_CHECK_EVERY + 1);
      expect(w.casts()).toBe(true);
    });
  });
});
