// lane/hoop-freeze (2026-12-25): a made shot copies the hoop's materials inside the frame. The glass board's plugin could not be copied, the copy
// threw, and Babylon stops asking for frames after a throw: on desktop the game froze on the first basket. Two guards: the glass copies
// (glassBackboard.clone.test.ts), and here no material, whatever sits on it, can stop the beat.
import { MaterialPluginBase, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { Material } from '@babylonjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { glassCutOf } from './glassBackboard';
import { HoopJuice } from './HoopJuice';
import { SCAN_IRON } from '../anim/seenIron';

class NobodyRegisteredMe extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'NobodyRegisteredMe', 300, {}); this._enable(true); }
  getClassName(): string { return 'NobodyRegisteredMe'; }
}
function hoop(plug: (m: PBRMaterial) => unknown) {
  const scene = new Scene(new NullEngine()), rim = new Vector3(0, 3.05, 0);
  const mesh = MeshBuilder.CreateBox('meshy_hoop_0', { size: 1 }, scene); mesh.position.copyFrom(rim); mesh.computeWorldMatrix(true);
  const mat = new PBRMaterial('hoop', scene); mesh.material = mat; plug(mat);
  const juice = new HoopJuice(scene, rim);
  const step = (dt: number): void => { vi.spyOn(scene.getEngine(), 'getDeltaTime').mockReturnValue(dt * 1000); scene.onBeforeRenderObservable.notifyObservers(scene); };
  return { mesh, mat, juice, step, ring: () => scene.getMeshByName('juice_rim')! };
}
afterEach(() => { vi.restoreAllMocks(); });

describe('a made shot and the hoop', () => {
  // (lane/motion-dunks, 2026-12-25: the hoop's material was copied and lit up here, and the scan is ONE mesh, so the post and the board flashed white with
  // the ring. Nothing on the hoop is copied or lit any more, which is also the stronger form of the two guards: there is no copy left to throw.)
  it('leaves a glass hoop its own material, unlit, all through the make', () => {
    const h = hoop((m) => { glassCutOf(m).isEnabled = true; }), e = h.mat.emissiveColor.clone();
    expect(() => h.juice.punch()).not.toThrow();
    for (let i = 0; i < 40; i++) { h.step(1 / 60); expect(h.mesh.material).toBe(h.mat); expect(h.mat.emissiveColor.equals(e)).toBe(true); }
    expect(glassCutOf(h.mesh.material!).isEnabled).toBe(true); h.juice.dispose(); expect(h.mesh.material).toBe(h.mat);
  });
  it('a material that cannot be copied is not touched', () => {
    const h = hoop((m) => new NobodyRegisteredMe(m));
    expect(() => h.juice.punch()).not.toThrow(); h.step(1 / 60);
    expect(h.mesh.material).toBe(h.mat); h.juice.dispose();
  });
});

describe('the flash and the glow', () => {
  const bright = (h: ReturnType<typeof hoop>): number => { const c = h.ring().material as StandardMaterial; return c.emissiveColor.r + c.emissiveColor.g + c.emissiveColor.b; };
  it('the ring and the net go bright on the make, once: a hang that lets go does not flash again', () => {
    const h = hoop(() => undefined), rest = bright(h);
    h.juice.punch(); h.juice.hold(true); let top = 0; for (let i = 0; i < 30; i++) { h.step(1 / 60); top = Math.max(top, bright(h)); }
    expect(top).toBeGreaterThan(rest * 1.3); expect(bright(h)).toBeCloseTo(rest, 6);
    h.juice.hold(false); let after = 0; for (let i = 0; i < 60; i++) { h.step(1 / 60); after = Math.max(after, bright(h)); }
    expect(after).toBeCloseTo(rest, 6); h.juice.dispose();
  });
  it('the glow lies on the iron on the screen, through the spring and the hang', () => {
    const h = hoop(() => undefined), b = h.ring().getBoundingInfo().boundingBox; expect((b.maximum.x - 0.03)).toBeCloseTo(SCAN_IRON.r, 2);
    const off = (): number => Math.abs(h.ring().position.y - (3.05 + SCAN_IRON.y)); let far = 0;
    h.juice.punch(); for (let i = 0; i < 40; i++) { h.step(1 / 60); if (h.ring().isVisible) far = Math.max(far, off()); }
    h.juice.hold(true); for (let i = 0; i < 20; i++) { h.step(1 / 60); far = Math.max(far, off()); }
    expect(far).toBeGreaterThan(0.005); expect(far + SCAN_IRON.tube).toBeLessThanOrEqual(0.0301); h.juice.dispose();
  });
});
