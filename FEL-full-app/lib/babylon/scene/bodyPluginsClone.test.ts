// models-q (2026-12-23): the plugins the light rig puts on a body's materials survive Material.clone. A body spawned a second time in one
// scene clones materials that carry them (the identity's hair tint, a mirror's own copies); Babylon rebuilds a clone's plugins by class
// name and threw on one it did not know ("Cannot read properties of undefined (reading 'EdgeCoveragePlugin')", measured on the phone rig).
import { afterEach, describe, expect, it } from 'vitest';
import { DirectionalLight, NullEngine, PBRMaterial, Scene, Skeleton, Vector3, MeshBuilder } from '@babylonjs/core';
import { EdgeCoveragePlugin, edgeCoverageOf } from './renderEdges';
import { CHAR_RAMP_PLUGIN_NAME, mountFelCharRamp } from './felCharRamp';
import { CYAN_RIM_PLUGIN_NAME, mountFelCyanRim } from './felCyanRim';
import { DrainedLookPlugin, isDrained } from '../core/mirrorLook';

let engine: NullEngine | null = null;
const stage = (): Scene => { engine = new NullEngine(); return new Scene(engine); };
afterEach(() => { engine?.dispose(); engine = null; });
const names = (m: PBRMaterial): string[] => ((m.pluginManager as unknown as { _plugins: { name: string }[] } | null)?._plugins ?? []).map((p) => p.name).filter((n) => n.startsWith('FEL')).sort();   // ours, not Babylon's own (DetailMap …)

describe('a body material with its plugins, cloned', () => {
  it('the hair coverage: the clone carries it once, and its unbind (the coverage must go off after the draw)', () => {
    const scene = stage(); const hair = new PBRMaterial('hair', scene);
    edgeCoverageOf(hair).isEnabled = true;
    const c = hair.clone('hair_style'); const plain = c.unbind;
    const p = edgeCoverageOf(c); p.isEnabled = true;
    expect(p).toBeInstanceOf(EdgeCoveragePlugin);
    expect(p).not.toBe(edgeCoverageOf(hair));
    expect(names(c)).toEqual(names(hair));
    expect(c.unbind).not.toBe(plain);
  });
  it('the ramp and the rim: a clone on a new body is taken up by the mounts, with one plugin of each', () => {
    const scene = stage(); const key = new DirectionalLight('fel_sun', new Vector3(0, -1, 0), scene);
    const body = MeshBuilder.CreateBox('a', {}, scene); body.skeleton = new Skeleton('s', 's', scene); body.material = new PBRMaterial('jersey', scene);
    const ramp = mountFelCharRamp(scene, key), rim = mountFelCyanRim(scene, key, 'golden');
    const c = (body.material as PBRMaterial).clone('jersey');
    expect(names(c)).toEqual([CHAR_RAMP_PLUGIN_NAME, CYAN_RIM_PLUGIN_NAME].sort());
    const two = MeshBuilder.CreateBox('b', {}, scene); two.skeleton = body.skeleton; two.material = c;
    const again = [mountFelCharRamp(scene, key), mountFelCyanRim(scene, key, 'golden')];
    expect(names(c)).toEqual([CHAR_RAMP_PLUGIN_NAME, CYAN_RIM_PLUGIN_NAME].sort());
    for (const h of again) for (const p of h.plugins) expect((p as unknown as { isEnabled: boolean }).isEnabled).toBe(true);
    ramp.dispose(); rim.dispose();
  });
  it('the drained look: a clone carries the plugin, off until it is drained itself', () => {
    const scene = stage(); const m = new PBRMaterial('eyes', scene); new DrainedLookPlugin(m).isEnabled = true;
    expect(isDrained(m)).toBe(true);
    expect(() => m.clone('eyes_2')).not.toThrow();
  });
});
