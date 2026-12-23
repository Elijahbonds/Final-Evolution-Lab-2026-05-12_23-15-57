// The cloth sway (art.clothSway; owner 2026-11-13, KIT-FIT-PLAN phase 4): the art plan's phase 2 bar, measured on the spring itself.
import { describe, expect, it } from 'vitest';
import { CLOTH_SWAY_MAX_M, CLOTH_SWAY_ON, ClothSwayPlugin, isSwayGarment, stepSway, swayMask, swayState } from './clothSway';
import { MeshBuilder, NullEngine, PBRMaterial, Scene, ShaderLanguage } from '@babylonjs/core';

const run = (s: ReturnType<typeof swayState>, vx: number, vz: number, seconds: number, dt = 1 / 60) => {
  let peak = 0; for (let t = 0; t < seconds; t += dt) { stepSway(s, vx, vz, dt); peak = Math.max(peak, Math.hypot(s.x, s.z)); } return peak;
};

describe('the lag spring', () => {
  it('a sprint (7 m/s) trails the cloth at least 2 cm, never past the cap', () => {
    const s = swayState(); run(s, 7, 0, 1.5);
    expect(Math.hypot(s.x, s.z)).toBeGreaterThanOrEqual(0.02);
    expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(CLOTH_SWAY_MAX_M + 1e-9);
    expect(Math.sign(s.x)).toBe(-1);   // it trails: opposite the motion
  });
  it('a cut (7 m/s one way to 7 m/s across) swings it at least 2 cm', () => {
    const s = swayState(); run(s, 7, 0, 1.5); const before = { x: s.x, z: s.z }; run(s, 0, 7, 0.3);
    expect(Math.hypot(s.x - before.x, s.z - before.z)).toBeGreaterThanOrEqual(0.02);
  });
  it('after a stop it settles (under 2 mm) within 0.6 s, at a 60 Hz and a 30 Hz frame', () => {
    for (const dt of [1 / 60, 1 / 30]) {
      const s = swayState(); run(s, 7, 0, 1.5, dt); run(s, 0, 0, 0.6, dt);
      expect(Math.hypot(s.x, s.z), `dt ${dt}`).toBeLessThan(0.002);
    }
  });
  it('a hitch (a 0.5 s frame) does not blow up', () => {
    const s = swayState(); stepSway(s, 9, 0, 0.5); expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(CLOTH_SWAY_MAX_M * 1.5 + 1e-9);
  });
});

describe('where the cloth may move', () => {
  it('the mask: nothing above the band, all of it at the hem', () => {
    expect(swayMask(1.0, 0, 1)).toBe(0);
    expect(swayMask(0.5, 0, 1)).toBe(0);
    expect(swayMask(0, 0, 1)).toBe(1);
    expect(swayMask(0.1, 0, 1)).toBeGreaterThan(0);
  });
  it('only the jersey and the shorts sway (the material contract), never the skin, hair or shoes', () => {
    for (const n of ['jersey.top_bonds', 'shorts.shorts_court', 'JERSEY.x']) expect(isSwayGarment(n)).toBe(true);
    for (const n of ['skin', 'hair.afro', 'shoes.shoes_evo', 'shoes.shoes_evo.sock_low', 'eyes']) expect(isSwayGarment(n)).toBe(false);
  });
  it('the shader pushes OUTWARD only (max(0, lag · n) along the horizontal normal), and adds nothing under WGSL', () => {
    const engine = new NullEngine(); const scene = new Scene(engine);
    const mat = new PBRMaterial('jersey.x', scene); const p = new ClothSwayPlugin(mat);
    const code = p.getCustomCode('vertex', ShaderLanguage.GLSL)!.CUSTOM_VERTEX_UPDATE_WORLDPOS;
    expect(code).toMatch(/max\(0\.0, dot\(felSwayLag, felH\)\)/);
    expect(code).toMatch(/worldPos\.xz \+=/);
    expect(code).not.toMatch(/worldPos\.y/);
    expect(p.getCustomCode('vertex', ShaderLanguage.WGSL)).toBeNull();
    expect(p.getCustomCode('fragment', ShaderLanguage.GLSL)).toBeNull();
    scene.dispose(); engine.dispose();
  });
  it('ships off: the owner sees it before it is on', () => { expect(CLOTH_SWAY_ON).toBe(0); });
  // models-p: with the knob on, 1v1 failed to load ("Cannot read properties of undefined (reading 'ClothSwayPlugin')") and the Dunk's
  // kit lost its identity: a garment material with the plugin was cloned, and Babylon rebuilds a clone's plugins by registered class name
  it('a garment material with the plugin clones (the identity pass and the Closet clone garment materials)', () => {
    const scene = new Scene(new NullEngine());
    const mat = new PBRMaterial('jersey.top_tee', scene); const pl = new ClothSwayPlugin(mat); pl.isEnabled = true;
    let copy: PBRMaterial | null = null;
    expect(() => { copy = mat.clone('jersey.top_tee_copy'); }).not.toThrow();
    expect(copy!.pluginManager?.getPlugin(pl.name)).toBeTruthy();
    scene.dispose();
  });
});
