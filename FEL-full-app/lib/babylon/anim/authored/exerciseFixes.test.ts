// ANIM-FIX (2026-12-26): three library loops the owner saw broken on the exercise stage, each held here by the measure of its own
// defect (the harness of exercise.test.ts: the real builders on the real bodies, a NullEngine, every frame of the loop).
//
//  ex_jab_crossover   both wrists were keyed INSIDE the pitched trunk (5 to 9 cm from the spine line, behind it by up to 11 cm)
//  ex_pos_kneerock    the lower ankle hung 7.6 cm up, inside the foot planter's contact band: the planter pinned a lying body's
//                     foot and threw its knee to a standing leg's pole (6.9 m/s on the stage)
//  ex_preacher_curl   the elbows rose 0.19 m above the shoulders and 0.37 m out to the side on the way down (an elbow pole that
//                     pointed up), and wandered 10 cm on a pad that holds them still
//
// Checked by putting the old data back: 10 of the 13 `it`s went red (the three that stayed green: the wrists a ball apart, the
// rock's speed without the planter, and the loops closed, which they always were).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { DEFAULT_CONTACT, stepContact, type ContactState } from '../FootPlanting';
import { EXERCISE_BUILDERS } from './exercise';
import { PROP_SHAPES } from '@/lib/library/demo';

const BODIES = { male: 'public/models/candidates/fel-kit-male.glb', female: 'public/models/candidates/fel-kit-female.glb' } as const;
type Body = keyof typeof BODIES;
const CLIPS = ['ex_jab_crossover', 'ex_pos_kneerock', 'ex_preacher_curl', 'ex_preacher_curl_one', 'ex_machine_triceps'] as const;
const BODY_LIST = Object.keys(BODIES) as Body[];
const rigs: Partial<Record<Body, { scene: Scene; sk: Skeleton; bind: Map<TransformNode, { p: Vector3; q: Quaternion }>; clips: Map<string, AnimationGroup> }>> = {};

beforeAll(async () => {
  for (const [body, file] of Object.entries(BODIES) as [Body, string][]) {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(file).toString('base64'), scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop();
    const sk = r.skeletons[0];
    const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
    for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
    const rig = { scene, sk, bind, clips: new Map<string, AnimationGroup>() };
    rigs[body] = rig;
    for (const name of CLIPS) { reset(body); const g = EXERCISE_BUILDERS.find(([n]) => n === name)![1](scene, sk); if (g) rig.clips.set(name, g); }
  }
}, 120_000);

function reset(body: Body): void {
  const r = rigs[body]!;
  for (const x of [...r.scene.animationGroups]) x.stop();
  for (const [n, t] of r.bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); }
  r.scene.render();
}
type Frame = Record<string, Vector3>;
const JOINTS = ['Hips', 'Neck', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
/** Every frame of the loop (30 a second), the joints in the world. */
function frames(body: Body, clip: string): Frame[] {
  const r = rigs[body]!, g = r.clips.get(clip)!;
  const out: Frame[] = [];
  for (let f = g.from; f <= g.to; f++) {
    reset(body); g.start(false, 1, g.from, g.to, false); g.goToFrame(f); r.scene.render();
    out.push(Object.fromEntries(JOINTS.map((j) => { const n = boneNode(r.sk, j)!; n.computeWorldMatrix(true); return [j, n.getAbsolutePosition().clone()]; })));
  }
  return out;
}
/** The trunk's own frame on a frame: the point of the spine line (hips to neck) nearest `p`, and the trunk's front. */
function trunk(f: Frame, p: Vector3): { off: Vector3; front: Vector3; right: Vector3 } {
  const a = f.Hips, b = f.Neck, ab = b.subtract(a);
  const t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(a), ab) / ab.lengthSquared()));
  const right = f.RightArm.subtract(f.LeftArm).normalize(), up = ab.normalizeToNew();
  let front = Vector3.Cross(right, up).normalize();
  if (front.z < 0) front = front.scale(-1);   // these loops face +z throughout (the crossover turns the hips 18°)
  return { off: p.subtract(a.add(ab.scale(t))), front, right };
}

describe('ex_jab_crossover: the ball is held in front of the body', () => {
  it('both wrists stay in front of the trunk and outside it, on every frame', () => {
    const bad: string[] = [];
    for (const body of BODY_LIST) frames(body, 'ex_jab_crossover').forEach((f, i) => {
      for (const s of ['Left', 'Right']) {
        const { off, front } = trunk(f, f[`${s}Hand`]);
        const ahead = Vector3.Dot(off, front), dist = off.length();
        // a trunk is ~0.11 m deep from the spine line to the chest and ~0.16 m wide: a wrist nearer than 0.13 m is in it
        // (it was 0.05 to 0.09 m, and up to 0.11 m BEHIND the line)
        if (ahead < 0.06 || dist < 0.13) bad.push(`${body} frame ${i} ${s}: ${ahead.toFixed(3)} m ahead, ${dist.toFixed(3)} m from the spine line`);
      }
    });
    expect(bad).toEqual([]);
  });
  it('the wrists are a ball apart (0.17 to 0.32 m) on every frame', () => {
    const bad: string[] = [];
    for (const body of BODY_LIST) frames(body, 'ex_jab_crossover').forEach((f, i) => {
      const d = Vector3.Distance(f.LeftHand, f.RightHand);
      if (d < 0.17 || d > 0.32) bad.push(`${body} frame ${i}: ${d.toFixed(3)} m`);
    });
    expect(bad).toEqual([]);
  });
});

describe('ex_pos_kneerock: a body lying on its back does not stand on its feet', () => {
  it('no ankle enters the foot planter\'s contact band (the pin that threw the knee)', () => {
    const bad: string[] = [];
    for (const body of BODY_LIST) {
      const fs = frames(body, 'ex_pos_kneerock');
      for (const s of ['Left', 'Right']) {
        // the planter's own state machine, on the clip's ankle, over two loops (FootPlanting.stepContact; the root is the floor)
        let st: ContactState = { planted: false, pin: { x: 0, y: 0, z: 0 } };
        [...fs, ...fs].forEach((f, i) => {
          const a = f[`${s}Foot`];
          st = stepContact(st, a.y, { x: a.x, y: a.y, z: a.z }, DEFAULT_CONTACT);
          if (st.planted) { bad.push(`${body} ${s} planted on frame ${i % fs.length} (ankle ${a.y.toFixed(3)} m, the band is ${DEFAULT_CONTACT.downAt})`); st = { planted: false, pin: st.pin }; }
        });
        const low = Math.min(...fs.map((f) => f[`${s}Foot`].y));
        if (low < DEFAULT_CONTACT.downAt + 0.015) bad.push(`${body} ${s} ankle ${low.toFixed(3)} m: less than 1.5 cm clear of the band`);
      }
    }
    expect(bad.slice(0, 6)).toEqual([]);
  });
  it('the knees fall together to one side and then the other, and the feet stay where they are', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, 'ex_pos_kneerock');
      const mid = (f: Frame) => (f.LeftLeg.x + f.RightLeg.x) / 2, high = (f: Frame) => (f.LeftLeg.y + f.RightLeg.y) / 2;
      const xs = fs.map(mid);
      expect(Math.max(...xs), `${body} to the right`).toBeGreaterThan(0.25);
      expect(Math.min(...xs), `${body} to the left`).toBeLessThan(-0.25);
      const top = Math.max(...fs.map(high)), end = high(fs[0]);
      expect(top - end, `${body}: the knees drop from upright`).toBeGreaterThan(0.10);   // (they dropped 0.09 m)
      for (const s of ['Left', 'Right']) {
        const a = fs.map((f) => f[`${s}Foot`]);
        expect(Math.max(...a.map((p) => p.x)) - Math.min(...a.map((p) => p.x)), `${body} ${s} foot`).toBeLessThan(0.14);   // (0.42 m: the feet swung with the shins)
        expect(Math.max(...a.map((p) => p.y)), `${body} ${s} foot stays down`).toBeLessThan(0.14);   // (0.166 m)
      }
      for (const f of fs) expect(Math.abs(f.LeftLeg.x - f.RightLeg.x), `${body}: the knees stay together`).toBeLessThan(0.26);
    }
  });
  it('no joint moves faster than a slow rock (2.2 m/s) between two frames', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, 'ex_pos_kneerock');
      let top = 0;
      for (let i = 1; i < fs.length; i++) for (const j of JOINTS) top = Math.max(top, Vector3.Distance(fs[i][j], fs[i - 1][j]) * 30);
      expect(top, body).toBeLessThan(2.2);
    }
  });
});

describe.each(['ex_preacher_curl', 'ex_preacher_curl_one'])('%s: the elbows stay on the pad', (clip) => {
  it('no elbow rises to the shoulders or swings out to the side', () => {
    const bad: string[] = [];
    for (const body of BODY_LIST) frames(body, clip).forEach((f, i) => {
      for (const s of ['Left', 'Right']) {
        const e = f[`${s}ForeArm`], sh = f[`${s}Arm`];
        const { off, right } = trunk(f, e);
        const out = Math.abs(Vector3.Dot(off, right));
        // (the elbows were up to 0.19 m ABOVE the shoulders and 0.37 m out)
        if (e.y > sh.y - 0.12 || out > 0.24) bad.push(`${body} frame ${i} ${s}: ${(e.y - sh.y).toFixed(3)} m to the shoulder, ${out.toFixed(3)} m out`);
      }
    });
    expect(bad).toEqual([]);
  });
  it('each elbow stays within 3 cm of one point through the rep (it wandered 10 cm)', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, clip);
      for (const s of ['Left', 'Right']) {
        const e = fs.map((f) => f[`${s}ForeArm`]);
        expect(Math.max(...e.map((p) => Vector3.Distance(p, e[0]))), `${body} ${s}`).toBeLessThan(0.03);
      }
    }
  });
  it('the working wrist goes from below the elbow to the top of the curl, and never over the head', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, clip);
      const dy = fs.map((f) => f.RightHand.y - f.RightForeArm.y);
      expect(Math.min(...dy), `${body} bottom`).toBeLessThan(-0.10);
      expect(Math.max(...dy), `${body} top`).toBeGreaterThan(0.18);
      for (const f of fs) for (const s of ['Left', 'Right']) expect(f[`${s}Hand`].y - f[`${s}Arm`].y, `${body} ${s} wrist over the shoulder`).toBeLessThan(0.08);   // (0.11 m)
    }
  });
});

// ANIM-FIX-2 (2026-12-26, an extension of the three-clip approval: the same defect class as the preacher curl). The machine
// triceps extension sits at the same pad; its arms-long pose carried the same upward elbow pole (0.3, 1, 0.4).
describe('ex_machine_triceps: the elbows stay on the pad', () => {
  it('no elbow rises to the shoulders or swings out to the side', () => {
    const bad: string[] = [];
    for (const body of BODY_LIST) frames(body, 'ex_machine_triceps').forEach((f, i) => {
      for (const s of ['Left', 'Right']) {
        const e = f[`${s}ForeArm`], sh = f[`${s}Arm`];
        const out = Math.abs(Vector3.Dot(trunk(f, e).off, trunk(f, e).right));
        if (e.y > sh.y - 0.12 || out > 0.24) bad.push(`${body} frame ${i} ${s}: ${(e.y - sh.y).toFixed(3)} m to the shoulder, ${out.toFixed(3)} m out`);
      }
    });
    expect(bad).toEqual([]);
  });
  it('each elbow stays within 3 cm of one point through the rep', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, 'ex_machine_triceps');
      for (const s of ['Left', 'Right']) {
        const e = fs.map((f) => f[`${s}ForeArm`]);
        expect(Math.max(...e.map((p) => Vector3.Distance(p, e[0]))), `${body} ${s}`).toBeLessThan(0.03);
      }
    }
  });
  it('starts bent with the hands up by the shoulders and pushes the arms long down the pad, both arms together', () => {
    for (const body of BODY_LIST) {
      const fs = frames(body, 'ex_machine_triceps');
      const dy = fs.map((f) => f.RightHand.y - f.RightForeArm.y);
      expect(dy[0], `${body} start`).toBeGreaterThan(0.15);
      expect(Math.min(...dy), `${body} long`).toBeLessThan(-0.10);
      for (const f of fs) expect(Math.abs(f.LeftHand.y - f.RightHand.y), `${body} sides`).toBeLessThan(0.02);
    }
  });
});

describe('the preacher pad the stage draws', () => {
  it('slopes down and away under the upper arm, its top face just under the elbow', () => {
    const pad = PROP_SHAPES.preacher[1];
    expect(pad.rx).toBeGreaterThan(0.6);   // (−0.8: the far end UP at shoulder height, through the arms)
    const e = frames('male', 'ex_preacher_curl')[0].RightForeArm;
    // the pad's plane: a box turned rx about x, so its top face's normal is (0, cos rx, sin rx) in the stage's frame
    const n = new Vector3(0, Math.cos(pad.rx!), Math.sin(pad.rx!));
    const gap = Vector3.Dot(new Vector3(0, e.y - pad.y, e.z - pad.z), n) - pad.h / 2;
    expect(gap).toBeGreaterThan(0.02);   // the elbow JOINT sits an arm's half-thickness over the face
    expect(gap).toBeLessThan(0.07);
    const along = Vector3.Dot(new Vector3(0, e.y - pad.y, e.z - pad.z), new Vector3(0, -Math.sin(pad.rx!), Math.cos(pad.rx!)));
    expect(Math.abs(along)).toBeLessThan(pad.d / 2);
  });
});

describe('all the fixed loops', () => {
  it('still close (the last frame is the first)', () => {
    for (const body of BODY_LIST) for (const clip of CLIPS) {
      const fs = frames(body, clip);
      for (const j of JOINTS) expect(Vector3.Distance(fs[0][j], fs[fs.length - 1][j]), `${body} ${clip} ${j}`).toBeLessThan(0.02);
    }
  });
});
