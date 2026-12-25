// lane/motion-dunks: an off-glass lob thrown on the run goes over the front of the iron, not up through it (knob dunk.glassClearOn, ships 1).
import { describe, expect, it } from 'vitest';
import { GLASS_CLEAR_M, GLASS_CLEAR_ON, glassCatchBeat, glassLobIronGap, glassLobVelocity, type V3 } from './DunkLob';
import { SCAN_IRON } from '../anim/seenIron';

const rim = { x: 0, y: 3.048, z: -10.28 }, board = rim.z - 0.381, onBoard = (h: V3) => Math.abs(h.x) <= 0.9 && h.y <= 4.03 && h.y >= 2.9;
// where the hand is on the way up (the game's own logged catch point at 0.62 s, and its rise after it)
const to = (c: number): V3 => ({ x: -0.18, y: 3.46 + (c - 0.62) * 0.6, z: -8.41 - (c - 0.62) * 1.3 }), from = (z: number, y = 2.2): V3 => ({ x: -0.27, y, z });
const gap = (f: V3, c: number) => glassLobIronGap(f, glassLobVelocity(f, to(c), board, c - 0.03)!, c - 0.03, rim, SCAN_IRON.r);
describe('the off-glass lob on the run', () => {
  it('ships on: a lob thrown right that hit the iron 7 times in 8 was a fault', () => expect(GLASS_CLEAR_ON).toBe(1));
  it('from the last metre of the run, met at 0.62 s, it touches the iron: that is the clank', () => { for (const z of [-7.7, -8, -8.25, -8.4]) expect(gap(from(z), 0.62), `${z}`).toBeLessThan(0.12 + SCAN_IRON.tube); });
  it('met a little later it clears the iron with room, on the first beat that does, and never past the hang beat', () => {
    for (const z of [-7.45, -7.7, -8, -8.25, -8.4]) { const c = glassCatchBeat(from(z), to, board, onBoard, rim, SCAN_IRON.r, 0.62, 0.8, 0.03)!; expect(c, `${z}`).not.toBeNull(); expect(c).toBeGreaterThan(0.62); expect(c).toBeLessThanOrEqual(0.8);
      expect(gap(from(z), c)).toBeGreaterThanOrEqual(GLASS_CLEAR_M); expect(gap(from(z), c - 0.02)).toBeLessThan(GLASS_CLEAR_M); }
  });
  it('a throw that clears it keeps its beat; one that no beat can save is left as it was', () => {
    expect(glassCatchBeat(from(-6.5, 2.6), to, board, onBoard, rim, SCAN_IRON.r, 0.62, 0.8, 0.03)).toBe(0.62);
    expect(glassCatchBeat(from(-9.9, 2.2), to, board, onBoard, rim, SCAN_IRON.r, 0.62, 0.8, 0.03)).toBeNull();
  });
});
