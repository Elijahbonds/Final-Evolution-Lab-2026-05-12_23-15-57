// A wrist's flex counts once under a crouch (anim.wristOnceOn): it was added again each time a crouch began or ended, and stayed.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { noteTurn } from './footUndo';
import { WristLayer, WRIST_ONCE_ON } from './WristLayer';

afterEach(() => resetFeelForTests());
const about = (axis: Vector3, d: number) => Quaternion.RotationAxis(axis, d * Math.PI / 180);
const deg = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;
const FLEX = 20;

/** `crouch(f)`: the turn (degrees, about another axis) a crouch gives the hand on frame f before the wrist layer runs, null = none. */
function hand(o: { crouch: (f: number) => number | null; frames?: number; keyed?: boolean; mode?: string; want?: (f: number) => number }): Quaternion[] {
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', Vector3.Zero(), scene);
  if (o.mode) scene.metadata = { felModeId: o.mode };
  const n = new TransformNode('LeftHand', scene); n.rotationQuaternion = Quaternion.Identity();
  const w = new WristLayer(); w.add('Left', n, Vector3.Right()); let f = 0; const drawn: Quaternion[] = [];
  scene.onAfterAnimationsObservable.add(() => {
    if (o.keyed) n.rotationQuaternion!.copyFrom(about(Vector3.Forward(), f));
    const t = o.crouch(f);
    if (t !== null) { const was = n.rotationQuaternion!.clone(); n.rotationQuaternion = was.multiply(about(Vector3.Right(), t)); noteTurn(n, was); }
    w.apply(1 / 60, { Left: o.want ? o.want(f) : FLEX }, 1);
  });
  for (; f < (o.frames ?? 240); f++) { scene.render(); drawn.push(n.rotationQuaternion!.clone()); }
  scene.dispose(); engine.dispose();
  return drawn;
}
const off = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.wristOnceOn', 0); };
const inAndOut = (f: number) => (f % 40 >= 20 && f < 200 ? 2 : null);   // five crouches, over by frame 200

describe('the flex counts once', () => {
  it('ships on', () => expect(WRIST_ONCE_ON).toBe(1));
  it('five crouches in and out: the hand ends with one flex; off, it ends turned over', () => {
    const on = hand({ crouch: inAndOut });
    for (const q of on.slice(60)) expect(deg(q, about(Vector3.Right(), FLEX))).toBeLessThan(2.5);
    expect(deg(on[on.length - 1], about(Vector3.Right(), FLEX))).toBeLessThan(0.5);
    off();
    const was = hand({ crouch: inAndOut });
    expect(deg(was[was.length - 1], about(Vector3.Right(), FLEX))).toBeGreaterThan(60);
  });
  it('under a crouch that turns the hand: that turn and one flex; gone the frame it stops', () => {
    const d = hand({ crouch: (f) => (f >= 60 && f < 120 ? 30 : null) });
    for (const q of d.slice(62, 119)) expect(deg(q, about(Vector3.Right(), 30 + FLEX))).toBeLessThan(0.5);
    for (const q of d.slice(121)) expect(deg(q, about(Vector3.Right(), FLEX))).toBeLessThan(0.5);
  });
  it('a flex that changes while he crouches is the flex he stands up with', () => {
    const d = hand({ crouch: (f) => (f >= 60 && f < 120 ? 10 : null), want: (f) => (f < 90 ? 40 : -10) });
    expect(deg(d[d.length - 1], about(Vector3.Right(), -10))).toBeLessThan(0.5);
  });
  it('no crouch, or a clip that keys the hand: drawn as before', () => {
    const cases = [{ crouch: () => null }, { crouch: () => null, keyed: true }] as const;
    const on = cases.map((c) => hand(c)); off();
    cases.forEach((c, i) => hand(c).forEach((q, f) => expect(deg(q, on[i][f])).toBeLessThan(0.1)));
  });
  it('the Physics Arena keeps the picture it has', () => {
    const on = hand({ crouch: inAndOut, mode: 'physics_arena_duel' }); off();
    hand({ crouch: inAndOut, mode: 'physics_arena_duel' }).forEach((q, f) => expect(q.asArray()).toEqual(on[f].asArray()));
  });
});
