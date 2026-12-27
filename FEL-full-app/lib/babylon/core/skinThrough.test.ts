// lane/owner-one: the light that comes through a finished body's skin takes the skin's own colour (skinThrough.ts).
import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { lightThroughSkin, SKIN_THROUGH_PLUGIN, SkinThroughPlugin, throughPattern } from './skinThrough';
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
  it('only finished bodies have it: the bodies players see today are as they were', () => {
    expect(readFileSync('lib/babylon/core/heroOne.ts', 'utf8')).toContain('lightThroughSkin(mat)');
    expect(readFileSync('lib/babylon/core/skinShading.ts', 'utf8')).not.toMatch(/lightThroughSkin|useAlbedoToTint/);
  });
});
