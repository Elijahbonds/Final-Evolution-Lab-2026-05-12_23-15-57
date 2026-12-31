// lane/lock-swarm: the lock view (combat.lockCam, 0 by default) on a null engine.
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdventureActor, AdventureWorld } from '../contracts';
import { LOCK_CAM_ON, forceLockSwarmForTests } from '../combat/swarmTuning';
import { LOCK_CAM, LockCam } from './lockCam';

const DT = 1 / 60;
const body = (x: number, z: number, height = 1.8) => ({ pos: { x, y: 0, z }, height, radius: 0.4 } as unknown as AdventureActor);
const open = { clear: () => true, groundY: () => 0 } as unknown as AdventureWorld;
const cam = () => { const c = new FreeCamera('c', new Vector3(0, 3.2, -7.5), new Scene(new NullEngine())); c.fov = 0.8; c.setTarget(new Vector3(0, 1.2, 0)); return c; };
const ndc = (c: FreeCamera, a: AdventureActor, h: number, aspect: number) => { const v = Vector3.TransformCoordinates(new Vector3(a.pos.x, a.pos.y + h, a.pos.z), c.getViewMatrix(true)), k = 1 / Math.tan(c.fov / 2); return v.z > 0.1 ? Math.max(Math.abs((v.x * k) / aspect / v.z), Math.abs((v.y * k) / v.z)) : 9; };
const yawOf = (c: FreeCamera) => { const d = c.getDirection(new Vector3(0, 0, 1)); return Math.atan2(d.x, d.z); };
const REST = { x: 0, y: 0 };
afterEach(() => forceLockSwarmForTests(null));

describe('combat.lockCam', () => {
  it('ships on (owner, 2026-12-29), and off it never touches the camera', () => {
    expect(LOCK_CAM_ON).toBe(1); forceLockSwarmForTests({ lockCam: false });
    const c = cam(), l = new LockCam(), p = c.position.clone();
    for (let k = 0; k < 60; k++) { l.before(c); l.after(c, body(0, 0), body(3, 6), open, REST, 1.78, DT); }
    expect(c.position.equals(p)).toBe(true); expect(l.active).toBe(false);
  });
  it('keeps both in the picture on a wide and on an upright screen, near and far, big and small', () => {
    forceLockSwarmForTests({ lockCam: true });
    for (const aspect of [16 / 9, 9 / 19]) for (const d of [2, 6, 12, 22]) for (const h of [0.9, 2.6, 4]) {
      const c = cam(), l = new LockCam(), me = body(0, 0), t = body(0, d, h);
      for (let k = 0; k < 240; k++) { l.before(c); me.pos.x = Math.sin(k * 0.01) * 2; l.after(c, me, t, open, REST, aspect, DT); if (k > 90) { expect(ndc(c, me, 1, aspect), `me ${aspect} ${d} ${h}`).toBeLessThan(1); expect(ndc(c, t, Math.min(h * 0.55, 3), aspect), `foe ${aspect} ${d} ${h}`).toBeLessThan(1); } }
    }
  });
  it('a new target turns the view evenly; a flick alone does not turn it; a held stick does, and is never fought', () => {
    forceLockSwarmForTests({ lockCam: true });
    const c = cam(), l = new LockCam(), me = body(0, 0), a = body(0, 7), b = body(7, 0);
    const go = (t: AdventureActor, look: { x: number; y: number }, n: number) => { let top = 0, was = yawOf(c), against = 0; for (let k = 0; k < n; k++) { l.before(c); l.after(c, me, t, open, look, 1.78, DT); const y = yawOf(c), r = (y - was) / DT; was = y; top = Math.max(top, Math.abs(r)); if (look.x && r * look.x < -0.2) against++; } return { top, against }; };
    go(a, REST, 120); const y0 = yawOf(c);
    go(a, { x: 1, y: 0 }, 8); go(a, REST, 30); expect(Math.abs(yawOf(c) - y0)).toBeLessThan(0.05);
    expect(go(b, REST, 90).top).toBeLessThan(LOCK_CAM.turnMax * 1.35);
    go(b, { x: -1, y: 0 }, 14); expect(go(b, { x: -1, y: 0 }, 40).against).toBe(0);
  });
  it('a wall behind the player brings the eye in at once, and leaving the lock glides back to the director', () => {
    forceLockSwarmForTests({ lockCam: true });
    const wall = { clear: (_: unknown, p: { z: number }) => p.z > -2, groundY: () => 0 } as unknown as AdventureWorld;
    const c = cam(), l = new LockCam(), me = body(0, 0), t = body(0, 6);
    for (let k = 0; k < 60; k++) { l.before(c); l.after(c, me, t, wall, REST, 1.78, DT); }
    expect(c.position.z).toBeGreaterThan(-2);
    let step = 0, was = c.position.clone(); const home = new Vector3(0, 3.2, -7.5);
    for (let k = 0; k < 40; k++) { l.before(c); c.position.copyFrom(home); c.setTarget(new Vector3(0, 1.2, 0)); l.after(c, me, null, wall, REST, 1.78, DT); step = Math.max(step, Vector3.Distance(was, c.position)); was = c.position.clone(); }
    expect(Vector3.Distance(c.position, home)).toBeLessThan(0.01); expect(step).toBeLessThan(0.6);
  });
  it('pressed against a wall: the eye finds the open side, never sits in the wall or in the body, and the enemy stays in the picture', () => {
    forceLockSwarmForTests({ lockCam: true });
    // solid from z = 0 outward (z <= 0): the player's own centre is on its face, as when running along a wall
    const crosses = (a: { x: number; z: number }, b: { x: number; z: number }) => a.z <= 0 || b.z <= 0;
    const wall = { clear: (a: { x: number; z: number }, b: { x: number; z: number }) => !crosses(a, b), groundY: () => 0 } as unknown as AdventureWorld;
    for (const aspect of [16 / 9, 390 / 844]) for (const [tx, tz] of [[6, 1.5], [-6, 1.5], [6, 0.4], [0, 6]] as const) {
      const c = cam(), l = new LockCam(), me = body(0, 0), t = body(tx, tz, 2.6);
      for (let k = 0; k < 240; k++) { l.before(c); l.after(c, me, t, wall, REST, aspect, DT); }
      const id = `${aspect.toFixed(2)} ${tx},${tz}`, d = Math.hypot(c.position.x, c.position.y - 1.2, c.position.z);
      expect(c.position.z, id).toBeGreaterThan(0); expect(d, id).toBeGreaterThan(1.2); expect(ndc(c, t, 1.4, aspect), id).toBeLessThan(1);
      if (tz < 6) { expect(d, `${id} has room along the wall`).toBeGreaterThan(3); expect(ndc(c, me, 1.4, aspect), `me ${id}`).toBeLessThan(1); }
    }
  });
});
