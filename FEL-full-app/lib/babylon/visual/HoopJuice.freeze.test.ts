// lane/hoop-freeze (2026-12-25): a made shot copies the hoop's materials inside the frame. The glass board's plugin could not be copied, the copy
// threw, and Babylon stops asking for frames after a throw: on desktop the game froze on the first basket. Two guards: the glass copies
// (glassBackboard.clone.test.ts), and here no material, whatever sits on it, can stop the beat.
import { MaterialPluginBase, MeshBuilder, NullEngine, PBRMaterial, Scene, Vector3 } from '@babylonjs/core';
import type { Material } from '@babylonjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { glassCutOf } from './glassBackboard';
import { HoopJuice } from './HoopJuice';

class NobodyRegisteredMe extends MaterialPluginBase {
  constructor(m: Material) { super(m, 'NobodyRegisteredMe', 300, {}); this._enable(true); }
  getClassName(): string { return 'NobodyRegisteredMe'; }
}
function hoop(plug: (m: PBRMaterial) => unknown) {
  const scene = new Scene(new NullEngine()), rim = new Vector3(0, 3.05, 0);
  const mesh = MeshBuilder.CreateBox('meshy_hoop_0', { size: 1 }, scene); mesh.position.copyFrom(rim); mesh.computeWorldMatrix(true);
  const mat = new PBRMaterial('hoop', scene); mesh.material = mat; plug(mat);
  return { mesh, mat, juice: new HoopJuice(scene, rim) };
}
afterEach(() => { vi.restoreAllMocks(); });

describe('a made shot and the hoop', () => {
  it('flashes a glass hoop, and gives it its own material back', () => {
    const h = hoop((m) => { glassCutOf(m).isEnabled = true; });
    expect(() => h.juice.punch()).not.toThrow();
    expect(h.mesh.material!.name).toBe('hoop_juice'); expect(glassCutOf(h.mesh.material!).isEnabled).toBe(true);
    h.juice.dispose(); expect(h.mesh.material).toBe(h.mat);
  });
  it('a material that cannot be copied loses its flash, never the game', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const h = hoop((m) => new NobodyRegisteredMe(m));
    expect(() => h.juice.punch()).not.toThrow();
    expect(h.mesh.material).toBe(h.mat); expect(warn).toHaveBeenCalled(); h.juice.dispose();
  });
});
