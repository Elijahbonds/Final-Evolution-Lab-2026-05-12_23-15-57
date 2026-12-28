import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../babylon/anim/boneLookup';
import { THINGS, THING_KINDS, type ThingDef, type ThingKind } from './catalog';
import { SEATS, SWITCHED, liveLabel, seatAt } from './live';
import { LIE_CLIP, SIT, SIT_CLIP, mountSitter } from './sit';
import { USES } from './uses';
import { buildHome } from './build';
import { readKit } from './kitFile';
import { homeTemplate } from './templates';

const kit = () => { const b = readFileSync(join(process.cwd(), 'public/models/homes/kit-phone.glb')); return readKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };

describe('things that answer on the spot', () => {
  it('each has a card, a button that says what it does and what undoes it, and every seat is on its thing', () => {
    for (const k of THING_KINDS) {
      const d = THINGS[k] as ThingDef, live = SWITCHED.has(k) || !!SEATS[k];
      expect(['seat', 'bed', 'lamp', 'stove', 'fridge'].includes(d.use ?? ''), k).toBe(live);
      if (!live) continue;
      expect(USES[d.use!].title).toBeTruthy(); expect(liveLabel(k, true)).not.toBe(liveLabel(k, false));
      for (const s of SEATS[k] ?? []) { expect(Math.abs(s.x)).toBeLessThan(d.w / 2); expect(Math.abs(s.z)).toBeLessThan(d.d / 2); expect(s.h).toBeLessThan(d.h); }
    }
  });
  it('the seat nearest you is the one you get, whichever way the sofa is turned', () => {
    for (const t of [0, 1, 2, 3] as const) for (const side of [-1, 1]) {
      const r = [[1, 0], [0, -1], [-1, 0], [0, 1]][t], f = [[0, 1], [1, 0], [0, -1], [-1, 0]][t], at = { k: 'sofa' as ThingKind, at: [3, 0, 2] as [number, number, number], t };
      const s = seatAt(at, 3 + r[0] * side + f[0], 2 + r[1] * side + f[1])!; expect(Math.sign((s.x - 3) * r[0] + (s.z - 2) * r[1])).toBe(side); expect(s.t).toBe(t);
    }
  });
  it('a lamp put out darkens the room, the stove and the fridge light up, and nothing of it is in the document', () => {
    const d = homeTemplate('cottage').make(), k = kit(), was = JSON.stringify(d), sum = (a: number[]) => a.reduce((n, v) => n + v, 0), of = (n: ThingKind) => d.items.find((i) => i.k === n)!.id;
    const base = buildHome(d, k, { mode: 'inside' }), dark = buildHome(d, k, { mode: 'inside', live: new Set([of('lamp_floor')]) }), hot = buildHome(d, k, { mode: 'inside', live: new Set([of('stove')]) }), open = buildHome(d, k, { mode: 'inside', live: new Set([of('fridge')]) });
    expect(sum(dark.solid.col)).toBeLessThan(sum(base.solid.col)); expect(dark.solid.tris).toBe(base.solid.tris); expect(dark.shade.tris).toBe(base.shade.tris);
    expect(hot.glow.tris).toBeGreaterThan(base.glow.tris); expect(open.glow.tris).toBeGreaterThan(base.glow.tris); expect(open.solid.tris - base.solid.tris).toBeLessThan(80); expect(JSON.stringify(d)).toBe(was);
  });
});

describe('sitting down', () => {
  let scene: Scene, sk: Skeleton, model: TransformNode, body: TransformNode;
  beforeAll(async () => {
    scene = new Scene(new NullEngine()); scene.metadata = { felModeId: 'city' }; new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop();
    sk = r.skeletons[0]; model = r.meshes[0] as TransformNode; model.rotation = Vector3.Zero(); model.scaling.setAll(1); body = new TransformNode('body', scene); model.parent = body;
  });
  const y = (b: string): Vector3 => { const n = boneNode(sk, b)!, up: TransformNode[] = []; for (let q: TransformNode | null = n; q; q = q.parent as TransformNode | null) up.unshift(q); for (const q of up) q.computeWorldMatrix(true); return n.getAbsolutePosition(); };
  const rider = () => { const own = new Map<string, AnimationGroup>(), played: string[] = []; let now: AnimationGroup | null = null;
    return { played, own, r: { body, model, clip: () => 'bball_idle_stand', animator: { clipNames: own, register: (g: AnimationGroup) => own.set(g.name, g), play: (n: string) => { played.push(n); now?.stop(); now = own.get(n) ?? null; now?.start(true, 1, now.from, now.to, false); now?.goToFrame(0); return now; } } } as never }; };
  const settle = (s: ReturnType<typeof mountSitter>, at = { x: 5, z: 2 }) => { for (let i = 0; i < 60; i++) { s.frame(1 / 60, at); scene.render(); } };

  it('puts the hips on the cushion and the feet on the floor, facing out of the seat, and gives the body back', () => {
    const { r, played } = rider();
    for (const turn of [0, Math.PI / 2, 2.6]) {
      body.position.set(5, 0, 2); body.rotation.y = 1.1; const s = mountSitter(scene, r);
      expect(s.sit({ x: 5.4, y: 0.5, z: 1.1, yaw: turn, pose: 'sit' })).toBe(true); settle(s);
      const h = y('Hips'), f = y('LeftFoot'), kn = y('LeftLeg');
      expect(Math.hypot(h.x - 5.4, h.z - 1.1)).toBeLessThan(0.08); expect(h.y).toBeGreaterThan(0.52); expect(h.y).toBeLessThan(0.7); expect(f.y).toBeGreaterThan(0); expect(f.y).toBeLessThan(0.2);
      expect((kn.x - h.x) * Math.sin(turn) + (kn.z - h.z) * Math.cos(turn), `turn ${turn}`).toBeGreaterThan(0.25);
      s.up(); expect(s.seated()).toBe(false); settle(s); expect(model.parent).toBe(body); expect(played.at(-1)).toBe('bball_idle_stand'); expect(played).toContain(SIT_CLIP);
    }
  });
  it('lies along the bed with the head at the pillow, and a step gets you up', () => {
    body.position.set(5, 0, 2); body.rotation.y = 0; const { r, played } = rider(), s = mountSitter(scene, r);
    s.sit({ x: 4, y: 0.63, z: 2, yaw: 0, pose: 'lie' }); settle(s);
    const h = y('Head'), hips = y('Hips'), f = y('LeftFoot'); expect(h.z).toBeLessThan(hips.z - 0.3); expect(f.z).toBeGreaterThan(hips.z + 0.5); for (const p of [h, hips, f]) { expect(p.y).toBeGreaterThan(0.6); expect(p.y).toBeLessThan(1); } expect(played).toContain(LIE_CLIP);
    settle(s, { x: 5 + SIT.step + 0.05, z: 2 }); expect(s.seated()).toBe(false); expect(model.parent).toBe(body);
  });
});
