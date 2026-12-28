// quality pass 9 (plan Phase 2, heights; `chars.heightOneSource`). One drawn height: the playing height replaces the Closet
// height, the feet stay on the floor, and the recorded play scale is the one on the root. Off = the old call exactly.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { Skeleton } from '@babylonjs/core';
import { COSMETIC_CLAMP, playScales, rootMultiplier } from './playFrame';
import { playFramePoint } from './playFramePoint';
import { applyProportions } from './playerIdentity';
import { CHARS_HEIGHT_ONE_SOURCE, applyDrawnHeight, drawnHeightPlan, heightOneSourceOn, shouldDrawPlayingHeight } from './drawnHeight';

const NO_BONES = { bones: [] } as unknown as Skeleton;

/** The root scalings the cast's files arrive with: the kit bodies at 1, a file exported in centimetres, and the glTF
 *  root that mirrors x (the forge bodies), and a body a mode has already sized. */
const ROOTS: [string, Vector3][] = [
  ['unit', new Vector3(1, 1, 1)],
  ['centimetres', new Vector3(0.01, 0.01, 0.01)],
  ['mirrored', new Vector3(-1, 1, 1)],
  ['mode-sized', new Vector3(1.12, 1.12, 1.12)],
];
/** Rest heights read off the files (scripts/probes/_characters-measure.mts): head joint and foot joint, metres. */
const BODIES: [string, number, number][] = [
  ['kit-male', 1.512, 0.068], ['kit-female', 1.42, 0.068], ['scan', 1.512, 0.068], ['rival mako (tallest)', 1.785, 0.08], ['rival wisp (shortest)', 1.477, 0.072],
];

function spawn(scene: Scene, base: Vector3, headY: number, footY: number) {
  const root = new TransformNode('root', scene);
  root.scaling.copyFrom(base);
  root.position.set(3, 0, -2);   // standing on the floor somewhere on a court
  const head = new TransformNode('head', scene); head.parent = root; head.position.set(0, headY / Math.abs(base.y), 0);
  const foot = new TransformNode('foot', scene); foot.parent = root; foot.position.set(0.1 / Math.abs(base.x), footY / Math.abs(base.y), 0);
  const y = (n: TransformNode) => { n.computeWorldMatrix(true); return n.getAbsolutePosition().y; };
  return { me: { root, skeleton: NO_BONES }, head, foot, y };
}

describe('one drawn height', () => {
  it('the switch ships off', () => {
    expect(CHARS_HEIGHT_ONE_SOURCE).toBe(0);
    expect(heightOneSourceOn()).toBe(false);
  });

  it('off: the plan is the old call (height k, build 1, no base), and a standard playing height is not applied', () => {
    expect(drawnHeightPlan({ x: 1.1, y: 1.04, z: 1.1 }, { heightScale: 1.04, buildScale: 1.06 }, 1.03, false)).toEqual({ scales: { heightScale: 1.03, buildScale: 1 }, base: null });
    expect(shouldDrawPlayingHeight(1, true, false)).toBe(false);
    expect(shouldDrawPlayingHeight(1.02, true, false)).toBe(true);
    expect(shouldDrawPlayingHeight(1.02, false, false)).toBe(true);   // as the old `k !== 1`
    const apply = vi.fn();
    const scene = new Scene(new NullEngine());
    const { me } = spawn(scene, new Vector3(1, 1, 1), 1.5, 0.07);
    applyDrawnHeight(me, 1.03, apply, false);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]).toEqual([me, { heightScale: 1.03, buildScale: 1 }]);   // two arguments: no base, as before
    scene.dispose();
  });

  it('off, measured: the two heights multiply past the cosmetic range (the fault this fixes)', () => {
    const scene = new Scene(new NullEngine());
    const { me, head, y } = spawn(scene, new Vector3(1, 1, 1), 1.512, 0.068);
    applyProportions(me, playScales({ heightScale: 1.04, buildScale: 1.08 }));
    applyDrawnHeight(me, 1.04, applyProportions, false);
    expect(y(head) / 1.512).toBeCloseTo(1.04 * 1.04, 5);
    expect(y(head) / 1.512).toBeGreaterThan(COSMETIC_CLAMP.height[1]);
    scene.dispose();
  });

  for (const [rootName, base] of ROOTS) for (const [bodyName, headY, footY] of BODIES) {
    it(`on, ${bodyName} on a ${rootName} root: drawn at the playing height alone, feet where they were, build kept`, () => {
      const scene = new Scene(new NullEngine());
      const { me, head, foot, y } = spawn(scene, base, headY, footY);
      const floor = me.root.position.clone();
      for (const closet of [{ heightScale: 0.96, buildScale: 0.94 }, { heightScale: 1.04, buildScale: 1.08 }, { heightScale: 1, buildScale: 1 }]) {
        for (const k of [0.96, 1, 1.02, 1.04]) {
          me.root.scaling.copyFrom(base); me.root.metadata = null;
          applyProportions(me, playScales(closet));   // the identity's own apply at the spawn
          applyDrawnHeight(me, k, applyProportions, true);
          // the height on screen is the playing height, inside the owner's range, whatever the Closet said
          expect(y(head) / headY).toBeCloseTo(k, 5);
          expect(y(head) / headY).toBeGreaterThanOrEqual(COSMETIC_CLAMP.height[0] - 1e-6);
          expect(y(head) / headY).toBeLessThanOrEqual(COSMETIC_CLAMP.height[1] + 1e-6);
          // the root is the floor point: it has not moved, and nothing went under it
          expect(me.root.position.equalsWithEpsilon(floor, 1e-9)).toBe(true);
          expect(y(foot)).toBeCloseTo(footY * k, 5);
          expect(y(foot)).toBeGreaterThan(0);
          // the Closet's build is still on the body, and the recorded scale is the one on the root
          const m = rootMultiplier({ heightScale: k, buildScale: closet.buildScale });
          expect(me.root.scaling.x).toBeCloseTo(base.x * m.x, 6);
          expect(me.root.scaling.y).toBeCloseTo(base.y * m.y, 6);
          expect((me.root.metadata as { felPlayScale: unknown }).felPlayScale).toEqual({ heightScale: k, buildScale: closet.buildScale });
          // so the play frame maps the drawn head back to the standard body's head
          head.computeWorldMatrix(true);
          expect(playFramePoint(me.root, head.getAbsolutePosition()).y).toBeCloseTo(headY, 5);
          // applying it again changes nothing (no drift on a second answer)
          applyDrawnHeight(me, k, applyProportions, true);
          expect(y(head) / headY).toBeCloseTo(k, 5);
        }
      }
      scene.dispose();
    });
  }

  it('on: a playing height outside the range is clamped, and a rated run draws a standard playing height too', () => {
    const p = drawnHeightPlan({ x: 1, y: 1, z: 1 }, null, 1.2, true);
    expect(p.scales).toEqual({ heightScale: COSMETIC_CLAMP.height[1], buildScale: 1 });
    expect(p.base).toEqual({ x: 1, y: 1, z: 1 });
    expect(shouldDrawPlayingHeight(1, true, true)).toBe(true);
    expect(shouldDrawPlayingHeight(1, false, true)).toBe(false);   // not rated: the Closet height stays
  });

  it('Venice calls it; the hoops courts are untouched (they spawn on the standard frame)', () => {
    const venice = readFileSync('lib/babylon/modes/VeniceHubMode.ts', 'utf8');
    expect(venice).toContain("if (shouldDrawPlayingHeight(k, r.why === 'rated') && !scene.isDisposed) applyDrawnHeight(me, k, applyProportions);");
    for (const f of ['OneVOneMode', 'ThreeVThreeMode']) {
      expect(readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8')).not.toContain('drawnHeight');
    }
  });

  // quality wave 6 (pass 9 left it): the Coast had the same two multiplying lines as Venice and now makes the same call
  it('the Coast calls it exactly as Venice does, and its old multiplying call is gone', () => {
    const call = "if (shouldDrawPlayingHeight(k, r.why === 'rated') && !scene.isDisposed) applyDrawnHeight(me, k, applyProportions);";
    const coast = readFileSync('lib/babylon/modes/CoastZoneMode.ts', 'utf8');
    expect(coast.split(call).length - 1).toBe(1);
    expect(coast).toContain("import { applyDrawnHeight, shouldDrawPlayingHeight } from '../core/drawnHeight';");
    expect(coast).not.toContain('applyProportions(me, { heightScale: k, buildScale: 1 })');
    expect(coast.split('applyProportions').length - 1).toBe(2);   // its import, and the one hand-off to applyDrawnHeight
  });

  it('the Coast, switch off: the call it makes is the old one, value for value (`k !== 1`, then height k, build 1, no base)', () => {
    const scene = new Scene(new NullEngine());
    for (const rated of [true, false]) for (const k of [0.96, 1, 1.02, 1.04]) {
      const old = vi.fn(), now = vi.fn();
      const { me } = spawn(scene, new Vector3(1, 1, 1), 1.512, 0.068);
      applyProportions(me, playScales({ heightScale: 1.04, buildScale: 1.08 }));   // the Closet's look, as at the spawn
      if (k !== 1) old(me, { heightScale: k, buildScale: 1 });                     // the Coast's line before this change
      if (shouldDrawPlayingHeight(k, rated, false)) applyDrawnHeight(me, k, now, false);
      expect(now.mock.calls, `k ${k} rated ${rated}`).toEqual(old.mock.calls);
    }
    scene.dispose();
  });
});
