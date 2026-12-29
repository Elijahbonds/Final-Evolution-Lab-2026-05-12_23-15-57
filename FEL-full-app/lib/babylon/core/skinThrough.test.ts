// lane/owner-one: the light that comes through a finished body's skin takes the skin's own colour (skinThrough.ts).
import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { CHAR_RAMP_PLUGIN_NAME, FelCharRampPlugin } from '../scene/felCharRamp';
import { CYAN_RIM_PLUGIN_NAME, FelCyanRimPlugin } from '../scene/felCyanRim';
import { lightThroughSkin, rimOnSkin, RIM_FULL_AT, SKIN_THROUGH_PLUGIN, SkinThroughPlugin, throughPattern } from './skinThrough';
import { SkinEdgePlugin } from './skinEdge';

const engine = new NullEngine(), scene = new Scene(engine); afterAll(() => { scene.dispose(); engine.dispose(); });
const inc = (d: string, f: string): string => readFileSync(`node_modules/@babylonjs/core/${d}/ShadersInclude/${f}.js`, 'utf8');

describe('light through skin', () => {
  it('still finds the one line of the engine it follows, in both shader languages (an engine update that renames it fails here, not silently)', () => {
    for (const d of ['Shaders', 'ShadersWGSL']) { const s = inc(d, 'pbrBlockFinalUnlitComponents'); expect(s.match(throughPattern()), d).toHaveLength(1); expect(s.indexOf('surfaceAlbedo'), d).toBeLessThan(s.search(throughPattern())); }
  });
  it('is still needed: the engine leaves the colour out for lamps, and its own setting covers the sky only', () => {
    expect(inc('Shaders', 'pbrBlockFinalUnlitComponents')).not.toMatch(/diffuseTransmissionBase\*/);
    expect(inc('Shaders', 'pbrBlockSubSurface')).toMatch(/#ifdef SS_ALBEDOFORTRANSLUCENCYTINT\s+refractionIrradiance\.rgb\*=surfaceAlbedo\.rgb;/);
  });
  it('goes on once, and a copy of the material keeps it', () => {
    const m = new PBRMaterial('skin.face', scene); lightThroughSkin(m); lightThroughSkin(m); new SkinEdgePlugin(m);
    expect(m.subSurface.useAlbedoToTintTranslucency).toBe(true); expect(m.pluginManager!._plugins.filter((p) => p.name === SKIN_THROUGH_PLUGIN)).toHaveLength(1);
    const c = m.clone('copy') as PBRMaterial; expect(c.pluginManager!.getPlugin(SKIN_THROUGH_PLUGIN)).toBeInstanceOf(SkinThroughPlugin); expect(c.subSurface.useAlbedoToTintTranslucency).toBe(true);
    expect(c.pluginManager!.getPlugin('FELSkinEdge')).toBeInstanceOf(SkinEdgePlugin);
  });
  it('the ramp\'s cream edge takes the skin\'s colour: as it was on the skin every account starts with and lighter, faint on the deepest', () => {
    expect(rimOnSkin(RIM_FULL_AT)).toEqual([1, 1, 1]); expect(rimOnSkin([0.59, 0.4, 0.305])).toEqual([1, 1, 1]);
    const deep = rimOnSkin([0.07, 0.03, 0.016]); for (const v of deep) { expect(v).toBeGreaterThan(0.05); expect(v).toBeLessThan(0.2); }
  });
  it('comes after the ramp in the shader and uses the ramp\'s own names, whichever went on first', () => {
    const at = 'CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION', m = new PBRMaterial('skin', scene); lightThroughSkin(m); const ramp = new FelCharRampPlugin(m); ramp.isEnabled = true;
    const order = (m.pluginManager as unknown as { _activePlugins: { name: string }[] })._activePlugins.map((p) => p.name); expect(order.indexOf(CHAR_RAMP_PLUGIN_NAME)).toBeGreaterThanOrEqual(0); expect(order.indexOf(CHAR_RAMP_PLUGIN_NAME)).toBeLessThan(order.indexOf(SKIN_THROUGH_PLUGIN));
    const theirs = ramp.getCustomCode('fragment', 0)![at], mine = (m.pluginManager!.getPlugin(SKIN_THROUGH_PLUGIN) as SkinThroughPlugin).getCustomCode('fragment', 0)![at];
    for (const n of ['felRampRim', 'felRim']) { expect(theirs).toContain(n); expect(mine).toContain(n); } expect(theirs).toContain('finalDiffuse += felRampRim * felRim;'); expect(mine).toContain('finalDiffuse -= felRampRim * felRim *');
    const cool = new FelCyanRimPlugin(m); cool.isEnabled = true; const now = (m.pluginManager as unknown as { _activePlugins: { name: string }[] })._activePlugins.map((p) => p.name); expect(now.indexOf(CYAN_RIM_PLUGIN_NAME)).toBeLessThan(now.indexOf(SKIN_THROUGH_PLUGIN));
    expect(cool.getCustomCode('fragment', 0)![at]).toContain('finalDiffuse += felCyanRim * felCyW;'); expect(mine).toContain('finalDiffuse -= felCyanRim * felCyW *');
    expect((m.pluginManager!.getPlugin(SKIN_THROUGH_PLUGIN) as SkinThroughPlugin).getCustomCode('fragment', 1)![at]).toBeUndefined();
  });
  it('only finished bodies have it: the bodies players see today are as they were', () => {
    expect(readFileSync('lib/babylon/core/heroOne.ts', 'utf8')).toContain('lightThroughSkin(mat)');
    expect(readFileSync('lib/babylon/core/skinShading.ts', 'utf8')).not.toMatch(/lightThroughSkin|useAlbedoToTint/);
  });
});
