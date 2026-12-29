/** lane/travel: your partner comes through the cloud with you, and the browser's Back stays in the running world only for the world's own pages. */
import { describe, expect, it } from 'vitest';
import { Wing } from '@/lib/adventure/travel/wing';
import { isWorldPath } from './stage';

describe('together', () => {
  it('moved with you, at your side or under you, exactly as it was', () => {
    const w = new Wing(() => 0), me = { pos: { x: 0, y: 40, z: 0 }, vel: { x: 0, y: 0, z: -30 }, facingYaw: Math.PI, state: 'flight', grounded: false } as never as Parameters<Wing['step']>[0];
    w.whistle(me); for (let i = 0; i < 400; i++) w.step(me, 1 / 60);
    const gap = [w.pos.x - me.pos.x, w.pos.y - me.pos.y, w.pos.z - me.pos.z], d = { x: 250, y: -6, z: 74 }, mode = w.mode;
    me.pos.x += d.x; me.pos.y += d.y; me.pos.z += d.z; w.shift(d);
    [w.pos.x - me.pos.x, w.pos.y - me.pos.y, w.pos.z - me.pos.z].forEach((v, i) => expect(v).toBeCloseTo(gap[i], 9)); expect(w.mode).toBe(mode);
  });
});
describe('Back', () => {
  it('the world\'s own pages, and no other', () => {
    for (const p of ['/play/city', '/play/coast', '/play/sanctuary', '/play/city/']) expect(isWorldPath(p), p).toBe(true);
    for (const p of ['/play', '/play/adventure', '/play/venice', '/', '/play/city/other', '/play/arena']) expect(isWorldPath(p), p).toBe(false);
    expect(isWorldPath('/play/city', 'city')).toBe(false);   // the address has not moved yet: you may be going anywhere, so nothing is kept up
  });
});
