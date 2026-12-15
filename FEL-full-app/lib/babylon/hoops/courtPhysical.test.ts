// lane/hoops-anim: the moving net's cloth (pure) and its vertex pick.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MOVING_NET, NET_SEGS, NetCloth, movingNetOn, netVertexPicks } from './courtPhysical';

afterEach(() => { resetFeelOverride('hoops.movingNet'); setFeelUser(false); });

describe('the net cloth', () => {
  it('at rest with no ball: stays at rest (no upload), offsets zero', () => {
    const c = new NetCloth();
    for (let i = 0; i < 120; i++) expect(c.step(1 / 60, null)).toBe(false);
    const o = { x: 1, y: 1, z: 1 }; c.offsetAt(0.7, 1.1, o);
    expect(Math.hypot(o.x, o.y, o.z)).toBeLessThan(1e-6);
  });
  it('a ball dropping through the middle pushes the lower rings out and down, the iron never moves, and the net settles back', () => {
    const c = new NetCloth();
    let maxBottom = 0; let ringMoved = 0;
    for (let i = 0; i < 40; i++) {   // the ball falls 4 m/s straight through
      const y = 0.15 - i * (4 / 60);
      c.step(1 / 60, y > -0.8 ? { x: 0.02, y, z: 0 } : null);
      const o = { x: 0, y: 0, z: 0 }; c.offsetAt(1, 0, o); maxBottom = Math.max(maxBottom, Math.hypot(o.x, o.y, o.z));
      for (let s = 0; s < NET_SEGS * 3; s++) ringMoved = Math.max(ringMoved, Math.abs(c.p[s] - c.rest[s]));
    }
    expect(maxBottom).toBeGreaterThan(0.02);   // the bottom whipped
    expect(ringMoved).toBe(0);                 // the iron ring is pinned
    let moving = true; for (let i = 0; i < 600 && moving; i++) moving = c.step(1 / 60, null);
    expect(moving).toBe(false);                // it settles (inside 10 s)
  });
  it('the vertex pick takes the net under the rim and leaves the iron, the board and the floor', () => {
    const rim = { x: 0, y: 3.05, z: -0.6 };
    const pts = [[0.2, 3.0, -0.6], [0, 2.7, -0.45], [0.23, 3.05, -0.6], [0, 3.4, -1.15], [0, 0, 0], [0.6, 2.9, -0.6]];
    const picks = netVertexPicks(Float32Array.from(pts.flat()), rim).map((p) => p.idx);
    expect(picks).toEqual([0, 1]);
  });
  it('the knob: 1 = desktop and TV, 2 = phones too, 0 = the still net', () => {
    expect(MOVING_NET).toBe(1);
    expect(movingNetOn(false)).toBe(true); expect(movingNetOn(true)).toBe(false);
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('hoops.movingNet', 0); expect(movingNetOn(false)).toBe(false);
    setFeelOverride('hoops.movingNet', 2); expect(movingNetOn(true)).toBe(true);
  });
});
