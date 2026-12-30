// lane/motion-dunks: a body its mode has in the air stands nowhere. The slam's freeze stops the root in mid-air; read as a new floor, one shoe was locked
// there and dragged after him down the whole fall.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TransformNode } from '@babylonjs/core';
import { AirRise, setBodyFlown } from './footGlide';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const root = {} as TransformNode, DT = 1 / 60;
beforeEach(() => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.cleanClipsOn', 0); }); afterEach(() => resetFeelForTests());   // (with the cleaned clips, on since 2026-12-30, every body's air is measured, told or not)
describe('a body in the air by its mode', () => {
  it('has its floor where it left it, a second of standing still up there included', () => {
    const air = new AirRise(root); air.at(0, DT); setBodyFlown(root, true);
    for (let i = 0; i < 60; i++) expect(air.at(1.1, DT)).toBeCloseTo(1.1);
    expect(air.at(0.4, DT)).toBeCloseTo(0.4);
    setBodyFlown(root, false); expect(air.at(0.3, DT)).toBe(0);   // told nothing: the layer as it was
  });
  it('a body nobody told anything about is untouched', () => {
    const air = new AirRise(root), none = new AirRise(); for (const y of [0, 0.5, 1.1, 1.1, 0.2, 0]) { expect(air.at(y, DT)).toBe(0); expect(none.at(y, DT)).toBe(0); }
  });
});
