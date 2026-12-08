// lane/hoops-online: the LOCAL LEAD prototype (net.predictLocal, off) — the drawing page's own player led by its stick.
import { describe, it, expect } from 'vitest';
import { LocalLead, LEAD_RUN_MPS, NET_PREDICT_LOCAL, netPredictLocal } from './localLead';

const F = { x: 0, z: -1 }, R = { x: 1, z: 0 };   // the hoops camera: forward = −z, right = +x
const settle = (l: LocalLead, stick: { moveX: number; moveY: number } | null, lag: number, max = 0.9) => { let o = { x: 0, z: 0 }; for (let i = 0; i < 120; i++) o = l.step(stick, F, R, lag, 1 / 60, max); return o; };

describe('local lead', () => {
  it('ships off: the knob reads 0, today exactly', () => { expect(NET_PREDICT_LOCAL).toBe(0); expect(netPredictLocal()).toBe(false); });
  it('up the stick leads toward the camera\'s forward by speed × lag', () => {
    const o = settle(new LocalLead(), { moveX: 0, moveY: 1 }, 0.15);
    expect(o.x).toBeCloseTo(0, 5); expect(o.z).toBeCloseTo(-LEAD_RUN_MPS * 0.15, 2);
  });
  it('capped, and right is right on screen', () => {
    const o = settle(new LocalLead(), { moveX: 1, moveY: 0 }, 1, 0.9);
    expect(o.x).toBeCloseTo(0.9, 2); expect(o.z).toBeCloseTo(0, 5);
  });
  it('eases in (no snap on the press) and back to nothing on the let-go', () => {
    const l = new LocalLead();
    const first = l.step({ moveX: 0, moveY: 1 }, F, R, 0.15, 1 / 60);
    expect(Math.abs(first.z)).toBeGreaterThan(0.05);                 // visible on the first frame (the point of it)
    expect(Math.abs(first.z)).toBeLessThan(LEAD_RUN_MPS * 0.15);     // but not the whole lead at once
    expect(settle(l, null, 0.15)).toEqual({ x: 0, z: 0 });
  });
  it('a stick inside the dead zone leads nowhere', () => { expect(settle(new LocalLead(), { moveX: 0.1, moveY: 0.05 }, 0.2)).toEqual({ x: 0, z: 0 }); });
});
