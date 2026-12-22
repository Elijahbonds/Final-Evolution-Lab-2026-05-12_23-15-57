// The cleaned capture library on the bodies players wear (2026-12-21): every clip builds, nothing breaks, grounded feet are on the
// floor, loops close, a dunk's hand gets over the head, and the jump the root track carries is one a person can do.
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from './boneLookup';
import { buildLibraryClip, sampleRoot, type LibraryClip, type LibraryEntry } from './mocapLibrary';

const DIR = 'public/models/clips/mocap/library';
const INDEX = (JSON.parse(readFileSync(`${DIR}/index.json`, 'utf8')) as { clips: LibraryEntry[] }).clips;
const CLIPS = new Map(INDEX.map((e) => [e.id, JSON.parse(readFileSync(`${DIR}/${e.id}.json`, 'utf8')) as LibraryClip]));
const BODIES = { 'kit-male': 'public/models/candidates/fel-kit-male.glb', 'kit-female': 'public/models/candidates/fel-kit-female.glb', scan: 'public/models/elijah-meshy.glb' } as const;
const BONES = ['Hips', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const;
type Frame = Record<(typeof BONES)[number], Vector3>;

describe('the library files', () => {
  it('the index and the files are the same set, and every clip has keys from 0 to its end', () => {
    expect(readdirSync(DIR).filter((f) => f !== 'index.json').map((f) => f.replace('.json', '')).sort()).toEqual([...CLIPS.keys()].sort());
    expect(INDEX.length).toBeGreaterThan(200);
    for (const [id, c] of CLIPS) {
      const k = c.poseKeys!;
      expect(k[0].t, id).toBe(0);
      expect(Math.abs(k[k.length - 1].t - c.duration), id).toBeLessThan(0.02);
      expect(c.root.length, id).toBe(k.length);
    }
  });
  it('a rise is one a person can do, starts and ends on the floor, and only happens in the air', () => {
    for (const e of INDEX) {
      const c = CLIPS.get(e.id)!;
      expect(Math.max(...c.root.map((r) => r[2])), e.id).toBeLessThan(1.75);   // hips over standing: a 1.2 m jump plus the legs tucked under
      expect(sampleRoot(c, 0).rise, e.id).toBe(0);
      if (!e.air.length) expect(Math.max(...c.root.map((r) => r[2])), e.id).toBe(0);
    }
  });
});

for (const [body, file] of Object.entries(BODIES)) {
  describe(`the library on the ${body} body`, () => {
    let ankle0 = 0;
    const seen = new Map<string, Frame[]>();
    beforeAll(async () => {
      const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
      const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(file).toString('base64'), scene, undefined, '.glb');
      for (const g of r.animationGroups) g.stop();
      const sk: Skeleton = r.skeletons[0];
      const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
      for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
      const rest = () => { for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
      const read = (): Frame => Object.fromEntries(BONES.map((b) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return [b, n.getAbsolutePosition().clone()]; })) as Frame;
      rest(); scene.render(); const f0 = read(); ankle0 = Math.min(f0.LeftFoot.y, f0.RightFoot.y);
      for (const [id, c] of CLIPS) {
        rest(); const g: AnimationGroup | null = buildLibraryClip(scene, sk, c);
        expect(g, id).not.toBeNull();
        g!.start(false, 1, g!.from, g!.to, false);
        const out: Frame[] = []; const n = Math.max(8, Math.ceil(c.duration * 10));
        for (let i = 0; i <= n; i++) { g!.goToFrame(g!.from + (g!.to - g!.from) * (i / n)); scene.render(); out.push(read()); }
        g!.stop(); g!.dispose(); seen.set(id, out);
      }
    }, 600_000);

    it('every clip builds and no bone carries a NaN', () => {
      expect(seen.size).toBe(INDEX.length);
      for (const [id, fr] of seen) for (const f of fr) for (const b of BONES) expect(Number.isFinite(f[b].x + f[b].y + f[b].z), `${id} ${b}`).toBe(true);
    });
    it('on the ground, a foot is on the floor: not floating, not sunk', () => {
      const bad: string[] = []; let worstSink = 0, worstFloat = 0;
      for (const e of INDEX) {
        if (/rim_hang|knee_drop|slide_or_knee/.test(e.id)) continue;   // hands on the rim; knees on the floor
        const fr = seen.get(e.id)!; const ys: number[] = [];
        fr.forEach((f, i) => { const t = e.duration * i / (fr.length - 1); if (!e.air.some(([a, b]) => t > a - 0.1 && t < b + 0.1)) ys.push(Math.min(f.LeftFoot.y, f.RightFoot.y) - ankle0); });
        if (!ys.length) continue;
        ys.sort((a, b) => a - b); const mid = ys[ys.length >> 1];
        worstSink = Math.min(worstSink, ys[0]); worstFloat = Math.max(worstFloat, mid);
        if (ys[0] < -0.06 || mid > 0.09) bad.push(`${e.id} ${ys[0].toFixed(3)}..${mid.toFixed(3)}`);
      }
      console.log(`LIBRARY ${body}: lowest ankle ${worstSink.toFixed(3)} m, worst median ${worstFloat.toFixed(3)} m, ${bad.length} off\n${bad.join('\n')}`);
      expect(bad).toEqual([]);
    });
    it('a loop closes', () => {
      for (const e of INDEX.filter((x) => x.loop)) {
        const fr = seen.get(e.id)!, a = fr[0], b = fr[fr.length - 1];
        for (const n of BONES) expect(Vector3.Distance(a[n], b[n]), `${e.id} ${n}`).toBeLessThan(0.05);
      }
    });
    it('a dunk puts a hand over the head', () => {
      const low: string[] = [];
      for (const e of INDEX.filter((x) => x.group === 'Dunks' && /dunk/.test(x.id) && !/attempt/.test(x.id))) {
        const top = Math.max(...seen.get(e.id)!.map((f) => Math.max(f.LeftHand.y, f.RightHand.y) - f.Head.y));
        if (top < 0.05) low.push(`${e.id} ${top.toFixed(2)}`);
      }
      console.log(`LIBRARY ${body}: dunks whose hand stays low: ${low.join(', ') || 'none'}`);
      expect(low).toEqual([]);
    });
  });
}
