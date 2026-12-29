import { afterEach, describe, expect, it } from 'vitest';
import { Bone, Matrix, NullEngine, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { rememberHips, standUp } from './hordeReuse';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

const engine = new NullEngine();
const rig = () => {
  const s = new Scene(engine), sk = new Skeleton('sk', 'sk', s), b = new Bone('Hips', sk, null, Matrix.Identity()), n = new TransformNode('Hips', s);
  n.position.y = 0.94; b.linkTransformNode(n); return { sk, n };
};
describe('a horde rig that comes back stands up', () => {
  afterEach(() => { resetFeelOverride('combat.hordeStandUp'); setFeelUser(false); });
  it('its hips return from where the knockdown left them to where they were at the load', () => {
    const { sk, n } = rig(); rememberHips(sk); n.position.y = 0.1; rememberHips(sk); standUp(sk);
    expect(n.position.y).toBeCloseTo(0.94, 6);
  });
  it('0 leaves them, as before; a rig never remembered is left alone', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('combat.hordeStandUp', 0);
    const { sk, n } = rig(); rememberHips(sk); n.position.y = 0.1; standUp(sk); expect(n.position.y).toBe(0.1);
    const o = rig(); o.n.position.y = 0.2; standUp(o.sk); expect(o.n.position.y).toBe(0.2);
  });
});
