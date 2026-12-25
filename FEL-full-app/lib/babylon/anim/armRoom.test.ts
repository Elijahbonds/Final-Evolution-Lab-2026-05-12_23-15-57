import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { heldAtTheIron } from '../core/DunkContact';
import { ARM_ROOM, ArmRoom, givenBack, roomFor } from './armRoom';

describe('armRoom', () => {
  it('asks for no room when the arm is long already, or the ring is out of its reach', () => {
    expect(roomFor({ x: 0, y: 2.6, z: 0 }, { x: 0, y: 3.2, z: 0 }, 0.55)).toBe(0);
    expect(roomFor({ x: 0, y: 3.0, z: 0 }, { x: 0, y: 3.2, z: 2 }, 0.55)).toBe(0);
  });
  it('asks for what a folded arm lacks, never more than the cap', () => {
    const d = roomFor({ x: 0, y: 2.85, z: 0 }, { x: 0, y: 3.2, z: 0 }, 0.55); expect(d).toBeCloseTo(0.55 * ARM_ROOM.reach - 0.35, 5);
    expect(roomFor({ x: 0, y: 3.2, z: 0 }, { x: 0, y: 3.2, z: 0 }, 0.55)).toBe(ARM_ROOM.maxM);
  });
  it('is given back with the fall: the drawn body only goes down, and nothing is left at the floor', () => {
    let last = Infinity; for (let y = 1.5; y >= 0; y -= 0.05) { const body = y - givenBack(0.4, 1.5, y); expect(body).toBeLessThan(last); last = body; }
    expect(givenBack(0.4, 1.5, 0)).toBe(0); expect(givenBack(0.4, 1.5, 1.6)).toBe(0.4); expect(givenBack(0.4, 0, 0)).toBe(0);
  });
  it('lowers the hips in the world, does not add up on a held pose, and gives the clip its own value back', () => {
    const scene = new Scene(new NullEngine()), root = new TransformNode('root', scene), arm = new TransformNode('arm', scene), hips = new TransformNode('Hips', scene);
    arm.parent = root; arm.rotation.x = -Math.PI / 2; arm.scaling.setAll(0.01); hips.parent = arm; hips.position = new Vector3(0, 0, 96); root.position.y = 1.7;
    const y = () => { hips.computeWorldMatrix(true); return hips.getAbsolutePosition().y; }, y0 = y(), room = new ArmRoom();
    let most = 0, last = 0; for (let f = 0; f < 60; f++) { room.lift(hips); expect(y()).toBeCloseTo(y0, 6); room.step(hips, 0.2, 1 / 60); const d = y0 - y(); most = Math.max(most, d - last); last = d; }
    expect(last).toBeCloseTo(0.2, 2); expect(most).toBeLessThan(0.02);   // never a jump: under 2 cm in one frame
    for (let f = 0; f < 120; f++) room.step(hips, 0, 1 / 60);
    expect(hips.position.z).toBeCloseTo(96, 6);
  });
});

describe('a ball held at the iron (core/DunkContact)', () => {
  const rim = { x: 0, y: 3.05, z: 0 };
  it('has arrived when it stays near the ring, and has not when the body never got there or the press is fresh', () => {
    expect(heldAtTheIron({ x: -0.2, y: 3.2, z: 0.15 }, rim, 0.35)).toBe(true);
    expect(heldAtTheIron({ x: -0.2, y: 3.2, z: 0.15 }, rim, 0.2)).toBe(false);
    expect(heldAtTheIron({ x: 0, y: 2.6, z: 0.6 }, rim, 0.6)).toBe(false);
  });
});
