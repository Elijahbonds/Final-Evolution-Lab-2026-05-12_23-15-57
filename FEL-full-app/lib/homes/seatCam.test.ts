import { describe, expect, it } from 'vitest';
import { FREE, SEAT_CAM, frameAll, onPicture, seatView, seatedPoints } from './seatCam';

describe('the camera while you sit or lie', () => {
  it('has head and feet in the free part of the picture, in every seat, from every side, on a phone both ways and on a computer', () => {
    for (const aspect of [390 / 844, 844 / 390, 16 / 9]) for (const pose of ['sit', 'lie'] as const) for (const seat of [0, 1.57, 4]) for (let k = 0; k < 8; k++) {
      const s = { x: 330, y: pose === 'lie' ? 0.63 : 0.5, z: 287, yaw: seat, pose }, v = seatView(pose, seat, aspect < 1, () => 0), pts = seatedPoints(s), c = frameAll(pts, v.yaw + (k * Math.PI) / 4, v.pitch, 0.9, aspect), F = aspect < 1 ? FREE.tall : FREE.wide;
      for (const p of pts) { const [x, y] = onPicture(c, p, 0.9, aspect); expect(x).toBeGreaterThan(F.x0 - 0.01); expect(x).toBeLessThan(F.x1 + 0.01); expect(y).toBeGreaterThan(F.y0 - 0.01); expect(y).toBeLessThan(F.y1 + 0.01); }
      expect(Math.hypot(c.pos[0] - 330, c.pos[2] - 287)).toBeLessThan(SEAT_CAM.far); expect(c.pos[1]).toBeGreaterThan(0.2);
    }
  });
  it('begins in front of you, where least is in the way, and does not wander for nothing', () => {
    const f = seatView('sit', 0, true, () => 0), b = seatView('sit', 0, true, (y) => (Math.sin(y) < -0.1 ? 2 : 0)); expect(Math.cos(f.yaw)).toBeLessThan(-0.7); expect(f.pitch).toBe(SEAT_CAM.sit.pitch); expect(Math.sin(b.yaw)).toBeGreaterThan(-0.1); expect(Math.cos(b.yaw)).toBeLessThan(0);
    expect(seatView('sit', 0, true, (_, p) => (p < 0.3 ? 3 : 1)).pitch).toBeGreaterThan(0.3);   // a table before you: from a little higher
  });
});
