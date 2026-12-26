// A layer's turn of the foot lasts one frame (anim/footUndo). A clip that does not key the foot used to stack every turn on the last one.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { FOOT_UNDO_ON, noteFootTurn, notePostureFoot } from './footUndo';

afterEach(() => resetFeelForTests());
const rx = (deg: number) => Quaternion.RotationAxis(Vector3.Right(), deg * Math.PI / 180);
const deg = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;

function rig(o: { keyed: boolean; layers: number[]; after?: (n: TransformNode, frame: number) => void }) {
  const engine = new NullEngine(); const scene = new Scene(engine); new FreeCamera('c', Vector3.Zero(), scene);
  const foot = new TransformNode('foot', scene); foot.rotationQuaternion = rx(0); let frame = 0;
  if (o.keyed) scene.onBeforeAnimationsObservable.add(() => { foot.rotationQuaternion!.copyFrom(rx(frame)); });   // the clip's own key, after the undo (which is first)
  scene.onAfterAnimationsObservable.add(() => {
    for (const turn of o.layers) { const was = foot.rotationQuaternion!; foot.rotationQuaternion = was.multiply(rx(turn)); noteFootTurn(foot, was); }
    o.after?.(foot, frame);
  });
  const drawn: number[] = [];
  for (; frame < 60; frame++) { scene.render(); drawn.push(deg(foot.rotationQuaternion!, rx(0))); }
  scene.dispose(); engine.dispose();
  return drawn;
}

describe('footUndo', () => {
  it('ships on', () => expect(FOOT_UNDO_ON).toBe(1));
  it('a clip without foot keys: one layer or three, every frame draws one frame of turn', () => {
    for (const d of rig({ keyed: false, layers: [4] })) expect(d).toBeCloseTo(4, 1);
    for (const d of rig({ keyed: false, layers: [4, 3, -2] })) expect(d).toBeCloseTo(5, 1);
  });
  it('off, the turns stack: the fault as it was', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.footUndo', 0);
    expect(Math.max(...rig({ keyed: false, layers: [4] }))).toBeGreaterThan(170);
  });
  it('a clip that keys the foot draws the same with it on or off', () => {
    const on = rig({ keyed: true, layers: [4, 3] });
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.footUndo', 0);
    expect(rig({ keyed: true, layers: [4, 3] })).toEqual(on);
  });
  it('the posture layer alone on a foot is not undone; under a re-planting layer it is, last one first', () => {
    const run = (glide: boolean) => {
      const engine = new NullEngine(); const scene = new Scene(engine); new FreeCamera('c', Vector3.Zero(), scene);
      const foot = new TransformNode('foot', scene); foot.rotationQuaternion = rx(0); const starts: number[] = [];
      scene.onAfterAnimationsObservable.add(() => {
        starts.push(deg(foot.rotationQuaternion!, rx(0)));
        const raw = rx(0); foot.rotationQuaternion = rx(10); notePostureFoot(foot, raw);
        if (glide) { const was = foot.rotationQuaternion!; foot.rotationQuaternion = was.multiply(rx(5)); noteFootTurn(foot, was); }
      });
      for (let i = 0; i < 5; i++) scene.render();
      scene.dispose(); engine.dispose(); return starts;
    };
    expect(run(false).slice(1).every((d) => Math.abs(d - 10) < 0.1)).toBe(true);   // its own last write is what it finds, as before
    expect(run(true).slice(2).every((d) => d < 0.1)).toBe(true);
  });
  it('a foot something else has written since is left alone', () => {
    const d = rig({ keyed: false, layers: [4], after: (n, f) => { if (f === 30) n.rotationQuaternion = rx(50); } });
    expect(d[29]).toBeCloseTo(4, 1); expect(d[30]).toBeCloseTo(50, 1); expect(d[40]).toBeCloseTo(54, 1);
  });
});
