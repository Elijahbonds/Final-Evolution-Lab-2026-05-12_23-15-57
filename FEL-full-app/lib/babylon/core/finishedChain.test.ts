import { describe, expect, it } from 'vitest';
import { CHAIN_OFF, CHAIN_SLACK, hang, lieOf, linksOf, type NeckFrame } from './finishedChain';

// a neck 6 cm round its middle that spreads into sloping shoulders, turned about the upright axis; joint 0 moves the neck, joint 1 the shoulders
const wide = (y: number): number => 0.06 + (y < 0 ? -y * 1.6 : 0), ys = [0.1, 0.05, 0, -0.03, -0.06, -0.1, -0.14, -0.18], A = 40;
const P: number[] = [], J: number[] = [], W: number[] = [], I: number[] = [];
ys.forEach((y, r) => { for (let i = 0; i < A; i++) { const a = (i / A) * Math.PI * 2; P.push(Math.sin(a) * wide(y), y + 1.4, Math.cos(a) * wide(y)); J.push(y >= 0 ? 0 : 1, 0, 0, 0); W.push(1, 0, 0, 0); if (r) { const b = r * A + i, c = r * A + ((i + 1) % A); I.push(b - A, b, c, b - A, c, c - A); } } });
const k: NeckFrame = { c: [0, 1.4, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], base: 0, r: 0.06, z: 0 };

describe('a chain that hangs', () => {
  const h = hang(lieOf([{ P, I, J, W }], k), k, 2);
  it('closes, is as long as it was cut, and lies on what is under it, never in it', () => {
    const n = h.P.length, len = h.P.reduce((s, p, i) => s + Math.hypot(...p.map((x, j) => x - h.P[(i + 1) % n][j])), 0); expect(len).toBeGreaterThan((Math.PI * 0.12 + CHAIN_SLACK) * 0.93); expect(len).toBeLessThan((Math.PI * 0.12 + CHAIN_SLACK) * 1.05);
    for (const [x, y, z] of h.P) expect((Math.hypot(x, z) - wide(y - 1.4)) / Math.hypot(1, 1.6)).toBeGreaterThan(CHAIN_OFF * 0.3);
  });
  it('its front hangs and its back stays at the nape', () => { const front = h.P[0], back = h.P[h.P.length / 2]; expect(front[2]).toBeGreaterThan(0); expect(back[2]).toBeLessThan(0); expect(back[1] - front[1]).toBeGreaterThan(0.05); expect(Math.abs(front[0])).toBeLessThan(0.01); });
  it('the same loop every time, and a garment whose triangles face the other way holds it too', () => {
    expect(hang(lieOf([{ P, I, J, W }], k), k, 2).P).toEqual(h.P); const turned = hang(lieOf([{ P, I: [...I].reverse(), J, W }], k), k, 2); turned.P.forEach((p, i) => p.forEach((x, j) => expect(Math.abs(x - h.P[i][j])).toBeLessThan(0.012)));
  });
  it('links: as many as asked, each moved by four joints that add up', () => { const l = linksOf(h, 96, 2); expect(l.P.length).toBe(96); for (let i = 0; i < 96; i++) expect(l.W[i * 4] + l.W[i * 4 + 1] + l.W[i * 4 + 2] + l.W[i * 4 + 3]).toBeCloseTo(1, 5); });
});
