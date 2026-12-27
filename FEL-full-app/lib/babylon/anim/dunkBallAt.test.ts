import { describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { dunkBallAt, palmOffsetOf } from './ballRig';

describe('where a dunk lets the ball go (dunkBallAt)', () => {
  const set = (fingers: boolean, side: 'LeftHand' | 'RightHand') => {
    const scene = new Scene(new NullEngine()), hand = new TransformNode(side, scene), ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, scene); (ball.metadata ??= {}).felPalmMirrorLeft = true;
    hand.position.set(0.3, 2.8, -0.2); hand.rotation.set(0.4, 1.1, -0.3); if (fingers) hand.metadata = { felPalm: new Vector3(0.05, -0.02, -0.18) };
    ball.parent = hand; ball.position.copyFrom(palmOffsetOf(ball, side, hand)); ball.computeWorldMatrix(true); return { ball, hand };
  };
  for (const side of ['LeftHand', 'RightHand'] as const) {
    it(`${side}: a body without fingers, the ball where it is`, () => { const { ball } = set(false, side); for (const own of [true, false]) expect(Vector3.Distance(dunkBallAt(ball, own), ball.getAbsolutePosition())).toBe(0); });
    it(`${side}: a body with fingers, no hang: the same place as every other body`, () => { const a = set(true, side), b = set(false, side); expect(Vector3.Distance(a.ball.getAbsolutePosition(), b.ball.getAbsolutePosition())).toBeGreaterThan(0.05); expect(Vector3.Distance(dunkBallAt(a.ball, false), b.ball.getAbsolutePosition())).toBeLessThan(1e-5); });
    it(`${side}: a body with fingers that may hang: its own palm`, () => { const { ball } = set(true, side); expect(Vector3.Distance(dunkBallAt(ball, true), ball.getAbsolutePosition())).toBe(0); });
  }
  it('a ball still on its way into the hand stays as far behind as it is', () => {
    const a = set(true, 'LeftHand'), b = set(false, 'LeftHand'), lag = new Vector3(0.2, -0.1, 0.3); for (const q of [a, b]) { q.ball.position.addInPlace(lag); q.ball.computeWorldMatrix(true); }
    expect(Vector3.Distance(dunkBallAt(a.ball, false), b.ball.getAbsolutePosition())).toBeLessThan(1e-5);
  });
  it('a ball no hand holds: where it is', () => { const { ball } = set(true, 'LeftHand'); ball.parent = null; expect(Vector3.Distance(dunkBallAt(ball, false), ball.getAbsolutePosition())).toBe(0); });
});
