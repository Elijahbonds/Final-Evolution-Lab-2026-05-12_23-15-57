// QUALITY WAVE 17: the grapple's line. One thin mesh from the chest to the lip, only for the pull; nothing registered with the
// switch off. Headless (NullEngine): where the mesh is and when it is on. Nothing here says how the line LOOKS.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { newGrappleState, type GrappleState } from './traverseGrapple';
import { GRAPPLE_LINE, closeGrappleLine, grappleLineEnds, grappleLineFrame, grappleLinesMounted, mountGrappleLine } from './traverseGrappleView';

const pulling = (o: Partial<GrappleState> = {}): GrappleState => ({ ...newGrappleState(), on: true, t: 0.1, pullSec: 0.6, dur: 0.82, lipX: 0, lipY: 6, lipZ: 9.95, ...o });

describe('where the line runs', () => {
  it('from the chest to the lip, for the pull only', () => {
    const feet = { x: 0, y: 1, z: 2 };
    const e = grappleLineEnds(pulling(), feet)!;
    expect(e.from).toEqual([0, 1 + GRAPPLE_LINE.chestM, 2]);
    expect(e.to).toEqual([0, 6, 9.95]);
    expect(e.length).toBeCloseTo(Math.hypot(6 - 1 - GRAPPLE_LINE.chestM, 9.95 - 2), 9);
    expect(grappleLineEnds(newGrappleState(), feet)).toBeNull();                       // not on a grapple
    expect(grappleLineEnds(pulling({ t: 0.7 }), feet)).toBeNull();                     // stepping over the edge: the line is gone
    expect(grappleLineEnds(null, feet)).toBeNull();
    expect(grappleLineEnds(pulling(), { x: 0, y: 6 - GRAPPLE_LINE.chestM, z: 9.95 })).toBeNull();   // no length left to draw
  });
});

describe('the mesh', () => {
  it('switch off: nothing is registered, no mesh, no material', () => {
    const scene = new Scene(new NullEngine());
    const key = {}, before = [scene.meshes.length, scene.materials.length];
    mountGrappleLine(key, scene, { grapple: () => pulling(), feet: () => ({ x: 0, y: 0, z: 0 }) }, false);
    grappleLineFrame(key);
    expect(grappleLinesMounted()).toBe(0);
    expect([scene.meshes.length, scene.materials.length]).toEqual(before);
    closeGrappleLine(key);
    scene.dispose();
  });

  it('on: no mesh until a grapple pulls; then ONE box spanning the two ends; hidden after; gone on close', () => {
    const scene = new Scene(new NullEngine());
    const key = {}, feet = { x: 1, y: 0, z: 0 };
    let s: GrappleState | null = newGrappleState();
    mountGrappleLine(key, scene, { grapple: () => s, feet: () => feet }, true);
    mountGrappleLine(key, scene, { grapple: () => s, feet: () => feet }, true);        // twice: still one
    expect(grappleLinesMounted()).toBe(1);
    const m0 = scene.meshes.length;
    grappleLineFrame(key);
    expect(scene.meshes.length).toBe(m0);                                               // nothing to draw yet: nothing built
    s = pulling({ lipX: 1, lipY: 6, lipZ: 8 });
    grappleLineFrame(key);
    expect(scene.meshes.length).toBe(m0 + 1);
    const line = scene.getMeshByName('traverse_grapple_line')!;
    expect(line.isEnabled()).toBe(true);
    expect(line.getTotalIndices() / 3).toBe(12);
    const e = grappleLineEnds(s, feet)!;
    expect(line.position.asArray()).toEqual([(e.from[0] + e.to[0]) / 2, (e.from[1] + e.to[1]) / 2, (e.from[2] + e.to[2]) / 2]);
    expect(line.scaling.asArray()).toEqual([GRAPPLE_LINE.thicknessM, GRAPPLE_LINE.thicknessM, e.length]);
    // its long axis points from the chest at the lip: the box's two ends are the line's two ends
    line.computeWorldMatrix(true);
    const end = Vector3.TransformCoordinates(new Vector3(0, 0, 0.5), line.getWorldMatrix()), start = Vector3.TransformCoordinates(new Vector3(0, 0, -0.5), line.getWorldMatrix());
    for (const [got, want] of [[end, e.to], [start, e.from]] as const) { expect(got.x).toBeCloseTo(want[0], 5); expect(got.y).toBeCloseTo(want[1], 5); expect(got.z).toBeCloseTo(want[2], 5); }
    expect(line.isPickable).toBe(false);
    // the pull moves on: the same mesh follows; the step over the edge hides it
    feet.z = 4; feet.y = 3;
    grappleLineFrame(key);
    expect(scene.meshes.length).toBe(m0 + 1);
    expect(line.scaling.z).toBeCloseTo(grappleLineEnds(s, feet)!.length, 9);
    s = pulling({ t: 0.7 });
    grappleLineFrame(key);
    expect(line.isEnabled()).toBe(false);
    s = newGrappleState();
    grappleLineFrame(key);
    expect(line.isEnabled()).toBe(false);
    closeGrappleLine(key);
    expect(scene.getMeshByName('traverse_grapple_line')).toBeNull();
    expect(scene.getMaterialByName('traverse_grapple_line_mat')).toBeNull();
    expect(grappleLinesMounted()).toBe(0);
    grappleLineFrame(key); closeGrappleLine(key);                                        // after close: nothing, no throw
    scene.dispose();
  });
});

describe('in the hub', () => {
  it('the mode registers it only with the switch on and a kit mounted, frames it after the kit\'s own frame, and closes it with the kit', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../babylon/modes/VeniceHubMode.ts'), 'utf8');
    expect(src).toContain('mountGrappleLine(host, scene, { grapple: () => traverseOf(host)?.kit.grapple, feet: () => host.player.pos }, grappleOn() && !!traverseOf(host));');
    expect(src.indexOf('grappleLineFrame(h);')).toBeGreaterThan(src.indexOf('traverseOf(h)?.frame(dt);'));
    expect(src.indexOf('closeGrappleLine(S.host);')).toBeLessThan(src.indexOf('unmountTraverse(S.host);'));
    expect(src.indexOf('closeGrappleLine(S.host);')).toBeGreaterThan(-1);
  });
});
