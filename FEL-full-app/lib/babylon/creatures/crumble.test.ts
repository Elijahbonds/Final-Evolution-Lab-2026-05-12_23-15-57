import { describe, expect, it } from 'vitest';
import { NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { crumble, crumbleSec, pieceAt } from './crumble';

describe('a beaten monster comes apart', () => {
  it('a piece drops to the court, rolls aside, and is under it in time; nothing goes up', () => {
    const p = { x: 0, y: 2.4, z: 0, dx: 1, dz: 0, far: 1 }, o = { x: 0, y: 0, z: 0, roll: 0 }; let y = 9, x = -1;
    for (let t = 0; t < 1.6; t += 1 / 60) { pieceAt(p, t, 0, o); expect(o.y).toBeLessThanOrEqual(y + 1e-9); expect(o.x).toBeGreaterThanOrEqual(x); y = o.y; x = o.x; }
    pieceAt(p, 0, 0, o); expect(Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.roll)).toBe(0); pieceAt(p, 0.29, 0, o); expect(p.y + o.y).toBeCloseTo(0.16, 5);   // rubble on the court before the story's first words are read
    pieceAt(p, crumbleSec(0.6), 0, o); expect(p.y + o.y).toBeLessThan(-0.55); expect(crumbleSec(1)).toBeLessThan(0.55);
    const pole = { ...p, tall: true }; pieceAt(pole, 0.24, 0, o); expect(o.roll).toBeGreaterThan(1.25);   // what stands on it lies flat by then
  });
  it('starts where the body stands, every piece on its own path though one hangs on another, under a mirrored file', () => {
    const s = new Scene(new NullEngine()), root = new TransformNode('root', s), file = new TransformNode('file', s); root.position.set(3, 0, 1); root.rotation.y = 0.7; file.parent = root; file.scaling.z = -1;
    const mk = (n: string, up: TransformNode, y: number, x = 0) => { const t = new TransformNode(n, s); t.parent = up; t.position.set(x, y, 0); t.rotationQuaternion = Quaternion.RotationAxis(Vector3.Forward(), 0.3); return t; };
    const hips = mk('Hips', file, 1), chest = mk('Chest', hips, 0.5), pole = mk('Pole', chest, 0.6), fist = mk('Fist', pole, 0.4, 0.8), all = [hips, chest, pole, fist], place = () => all.map((n) => n.computeWorldMatrix(true).getTranslation().clone());
    const was = place(), go = crumble(all, new Set(['Hips', 'Chest', 'Fist']), root.position, { x: 1, z: 0 }, 0); go(0); place().forEach((p, i) => expect(Vector3.Distance(p, was[i])).toBeLessThan(1e-4));
    go(0.19); const now = place(); expect(Math.min(...[0, 1, 3].map((i) => now[i].y))).toBeGreaterThan(0.1); [0, 1, 3].forEach((i) => expect(now[i].y).toBeLessThan(was[i].y - 0.5)); expect(Math.abs(Vector3.Distance(now[2], now[1]) - Vector3.Distance(was[2], was[1]))).toBeLessThan(1e-3);   // the pole goes with the chest, whole
    go(crumbleSec(1)); expect(Math.max(...[0, 1, 3].map((i) => place()[i].y))).toBeLessThan(-0.9); s.dispose();
  });
});
