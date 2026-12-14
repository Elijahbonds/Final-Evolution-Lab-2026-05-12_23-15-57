// lane/sharp-edges: the "Render · edges" knobs — each at 0 is the frame before; the AA plan per tier; the high tier's backing
// budget; the hair coverage plugin's hook into Babylon's shipped PBR shader (an upgrade that moves the hook fails here, not on a screen).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NullEngine, PBRMaterial, Scene, ShaderLanguage } from '@babylonjs/core';
import {
  EDGES_AA, EDGES_GROUND_ANISO, EDGES_HAIR_COVERAGE, EDGES_HIGH_BACKING_MPX, EDGES_PHONE_SHARPEN, HAIR_COVERAGE_PER_MIP,
  backingBudget, edgeCoverageOf, edgeRig, isHairMaterialName, readEdgeKnobs, routeSamples,
} from './renderEdges';
import { MAX_BACKING_PIXELS, fitCanvas, applyCanvasFit, setCanvasBudget, canvasBudget } from '../core/canvasFit';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';

const DESKTOP = { msaaSamples: 4, fxaa: false, fxaaMaxDpr: Infinity, sharpen: true };
const PHONE = { msaaSamples: 1, fxaa: true, fxaaMaxDpr: Infinity, sharpen: false };

describe('render edges: the knobs', () => {
  it('ship as registered: the edges, the hair and the ground ON (measured); the phone sharpen 0.15 and the high tier\'s backing 3.7 ON (owner card v29)', () => {
    expect({ EDGES_AA, EDGES_HAIR_COVERAGE, EDGES_GROUND_ANISO, EDGES_HIGH_BACKING_MPX }).toEqual({ EDGES_AA: 1, EDGES_HAIR_COVERAGE: 1, EDGES_GROUND_ANISO: 1, EDGES_HIGH_BACKING_MPX: 3.7 });
    expect(EDGES_PHONE_SHARPEN).toBe(0.15);   // owner card v29 (2026-12-08): e-sharpen on at 0.15, e-retina on at 3.7
    for (const [id, def] of [['render.edgesAA', EDGES_AA], ['render.phoneSharpen', EDGES_PHONE_SHARPEN], ['render.hairCoverage', EDGES_HAIR_COVERAGE], ['render.groundAniso', EDGES_GROUND_ANISO], ['render.highBackingMpx', EDGES_HIGH_BACKING_MPX]] as const) {
      expect(FEEL_KNOB_BY_ID.get(id)?.def, id).toBe(def);
      expect(FEEL_KNOB_BY_ID.get(id)?.group, id).toBe('Render · edges');
    }
    expect(readEdgeKnobs()).toEqual({ aa: EDGES_AA, phoneSharpen: EDGES_PHONE_SHARPEN, hairCoverage: EDGES_HAIR_COVERAGE, groundAniso: EDGES_GROUND_ANISO, highBackingMpx: EDGES_HIGH_BACKING_MPX });
  });
});

describe('render edges: the AA plan (edgeRig)', () => {
  it('aa 0 leaves every tier exactly as the rig decided (the sharpen amount untouched)', () => {
    for (const [tier, base] of [['desktop', DESKTOP], ['high', DESKTOP], ['mobile', PHONE]] as const) {
      expect(edgeRig(tier, base, { aa: 0, phoneSharpen: 0.15, maxMSAA: 4 }), tier).toEqual({ ...base, sharpenEdge: null });
      expect(edgeRig(tier, base, { aa: 0, phoneSharpen: 0.15, maxMSAA: 1 }), tier).toEqual({ ...base, sharpenEdge: null });
    }
  });
  it('desktop and TV keep 4x MSAA where the GPU multisamples, and get FXAA (not nothing) where it cannot', () => {
    expect(edgeRig('desktop', DESKTOP, { aa: 1, phoneSharpen: 0.15, maxMSAA: 4 })).toEqual({ ...DESKTOP, sharpenEdge: null });
    expect(edgeRig('high', DESKTOP, { aa: 1, phoneSharpen: 0.15, maxMSAA: 8 })).toEqual({ ...DESKTOP, sharpenEdge: null });   // never more than the tier asks
    expect(edgeRig('desktop', DESKTOP, { aa: 1, phoneSharpen: 0.15, maxMSAA: 2 }).msaaSamples).toBe(2);
    const none = edgeRig('desktop', DESKTOP, { aa: 1, phoneSharpen: 0.15, maxMSAA: 1 });
    expect(none).toMatchObject({ msaaSamples: 1, fxaa: true, fxaaMaxDpr: Infinity, sharpen: true, sharpenEdge: null });
  });
  it('a phone keeps its FXAA and gains the light sharpen (0 = no sharpen pass)', () => {
    expect(edgeRig('mobile', PHONE, { aa: 1, phoneSharpen: 0.15, maxMSAA: 4 })).toEqual({ ...PHONE, sharpen: true, sharpenEdge: 0.15 });
    expect(edgeRig('mobile', PHONE, { aa: 1, phoneSharpen: 0, maxMSAA: 4 })).toEqual({ ...PHONE, sharpenEdge: null });
    // look.phoneAA 2 (2x MSAA, no FXAA) is the phone's base then: kept, plus the sharpen
    expect(edgeRig('mobile', { ...PHONE, fxaa: false, msaaSamples: 2 }, { aa: 1, phoneSharpen: 0.2, maxMSAA: 4 })).toEqual({ ...PHONE, fxaa: false, msaaSamples: 2, sharpen: true, sharpenEdge: 0.2 });
  });
});

describe('render edges: the samples follow the pass the scene is drawn into (routeSamples)', () => {
  it('the rig\'s measured chain: the SSAO\'s first pass gets the 4 samples, the depth of field\'s pass gives them back', () => {
    const chain = [{ name: 'SSAOOriginalSceneColor', samples: 1 }, { name: 'ssao', samples: 1 }, { name: 'ssaoCombine', samples: 1 }, { name: 'circleOfConfusion', samples: 4 }, { name: 'imageProcessing', samples: 1 }];
    expect(routeSamples(chain, 4)).toBe('SSAOOriginalSceneColor');
    expect(chain.map((p) => p.samples)).toEqual([4, 1, 1, 1, 1]);
  });
  it('the pipeline first (no replay): unchanged; holes and an empty camera are fine', () => {
    const chain = [null, { name: 'highlights', samples: 4 }, { name: 'imageProcessing', samples: 1 }];
    expect(routeSamples(chain, 4)).toBe('highlights');
    expect(chain.slice(1).map((p) => p!.samples)).toEqual([4, 1]);
    expect(routeSamples([], 4)).toBeNull();
  });
});

describe('render edges: the backing budget', () => {
  it('only the high tier is given more, never past 4K and never below the default', () => {
    expect(backingBudget('desktop', MAX_BACKING_PIXELS, 3.7)).toBe(MAX_BACKING_PIXELS);
    expect(backingBudget('mobile', MAX_BACKING_PIXELS, 3.7)).toBe(MAX_BACKING_PIXELS);
    expect(backingBudget('high', MAX_BACKING_PIXELS, 0)).toBe(MAX_BACKING_PIXELS);
    expect(backingBudget('high', MAX_BACKING_PIXELS, 3.7)).toBe(3_700_000);
    expect(backingBudget('high', MAX_BACKING_PIXELS, 20)).toBe(8_300_000);
    expect(backingBudget('high', MAX_BACKING_PIXELS, 1)).toBe(MAX_BACKING_PIXELS);
  });
  it('owner card v29 (e-retina on at 3.7): phones and TV unaffected — the mobile and desktop tiers, and any TV browser, keep the default', () => {
    expect(backingBudget('mobile', MAX_BACKING_PIXELS, EDGES_HIGH_BACKING_MPX, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(MAX_BACKING_PIXELS);
    expect(backingBudget('desktop', MAX_BACKING_PIXELS, EDGES_HIGH_BACKING_MPX, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(MAX_BACKING_PIXELS);
    for (const tv of ['Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36', 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36', 'Mozilla/5.0 (Linux; Android 12; BRAVIA 4K VH2) Android TV']) {
      expect(backingBudget('high', MAX_BACKING_PIXELS, EDGES_HIGH_BACKING_MPX, tv), tv).toBe(MAX_BACKING_PIXELS);   // even a TV put on Graphics: Quality
    }
    expect(backingBudget('high', MAX_BACKING_PIXELS, EDGES_HIGH_BACKING_MPX, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe(3_700_000);   // CONTROL: a desktop-class GPU takes it
  });
  it('a retina laptop (1512 x 982 at DPR 2) draws at DPR 1.18 under the default, 1.56 under 3.7 M (a 1:1 screen is never cut)', () => {
    const def = fitCanvas({ cssWidth: 1512, cssHeight: 982, dpr: 2 });
    expect(def.limitedBy).toBe('pixel-budget');
    expect(def.effectiveDpr).toBeCloseTo(1.19, 2);
    const hi = fitCanvas({ cssWidth: 1512, cssHeight: 982, dpr: 2, maxBackingPixels: 3_700_000 });
    expect(hi.limitedBy).toBe('pixel-budget');
    expect(hi.effectiveDpr).toBeCloseTo(1.58, 2);
    expect(hi.backingWidth * hi.backingHeight).toBeLessThanOrEqual(3_700_000 + 3000);
    // canvasFit's floor: never below one backing pixel per CSS pixel, whatever the budget
    expect(fitCanvas({ cssWidth: 2560, cssHeight: 1440, dpr: 1 })).toMatchObject({ backingWidth: 2560, backingHeight: 1440 });
  });
  it('the canvas keeps its budget through every later re-fit (a resize, a rotation)', () => {
    const canvas = { clientWidth: 1512, clientHeight: 982 };
    const levels: number[] = [];
    const engine = { setHardwareScalingLevel: (l: number) => { levels.push(l); } };
    expect(canvasBudget(canvas)).toBe(MAX_BACKING_PIXELS);
    const a = applyCanvasFit(engine, canvas, 2).effectiveDpr;
    setCanvasBudget(canvas, 3_700_000);
    expect(applyCanvasFit(engine, canvas, 2).effectiveDpr).toBeGreaterThan(a + 0.3);
    setCanvasBudget(canvas, null);
    expect(canvasBudget(canvas)).toBe(MAX_BACKING_PIXELS);
    expect(applyCanvasFit(engine, canvas, 2).effectiveDpr).toBe(a);
    expect(levels.length).toBe(3);
  });
});

describe('render edges: the hair coverage plugin', () => {
  it('finds the hair materials by name (glTF hair.<style>, the Creator\'s felHair), and nothing else', () => {
    for (const n of ['hair.afro', 'hair.buzz', 'hair.brows', 'felHair', 'Hair.Bun']) expect(isHairMaterialName(n), n).toBe(true);
    for (const n of ['skin', 'jersey.top_lab', 'chair', 'eyes', 'hairline_decal', '', null]) expect(isHairMaterialName(n as string), String(n)).toBe(false);
  });
  it('injects GLSL only (WebGPU keeps the hair as before) and grows the alpha per mip by the shipped amount', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const m = new PBRMaterial('hair.afro', scene);
    const p = edgeCoverageOf(m);
    expect(edgeCoverageOf(m)).toBe(p);   // one per material
    expect(p.getCustomCode('fragment', ShaderLanguage.WGSL)).toBeNull();
    expect(p.getCustomCode('vertex', ShaderLanguage.GLSL)).toBeNull();
    const code = p.getCustomCode('fragment', ShaderLanguage.GLSL)!;
    expect(Object.keys(code)).toEqual(['CUSTOM_FRAGMENT_DEFINITIONS', 'CUSTOM_FRAGMENT_MAIN_BEGIN', '!if \\(alpha<ALPHATESTVALUE\\)\\s*discard;', 'CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR']);
    expect(HAIR_COVERAGE_PER_MIP).toBe(0.25);
    // off until the mount turns it on (the knob's 0 never enables it; the dev build attaches it off for the probe's A/B)
    expect(p.isEnabled).toBe(false);
    scene.dispose(); engine.dispose();
  });
  it('Babylon\'s shipped PBR shader still has the cut the plugin replaces, and the names it reads (an upgrade breaks this test, not the hair)', () => {
    const block = readFileSync('node_modules/@babylonjs/core/Shaders/ShadersInclude/pbrBlockAlbedoOpacity.js', 'utf8');
    const rx = /if \(alpha<ALPHATESTVALUE\)\s*discard;/g;
    expect(block.match(rx)?.length).toBe(1);
    const frag = readFileSync('node_modules/@babylonjs/core/Shaders/pbr.fragment.js', 'utf8');
    expect(frag.indexOf('#define CUSTOM_FRAGMENT_DEFINITIONS')).toBeGreaterThan(-1);
    expect(frag.indexOf('#define CUSTOM_FRAGMENT_DEFINITIONS')).toBeLessThan(frag.indexOf('#include<pbrBlockAlbedoOpacity>'));
    expect(frag).toMatch(/vec4 albedoTexture=TEXRD\(albedoSampler,vAlbedoUV\+uvOffset\)/);
    expect(frag).toMatch(/#define CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR[\s\S]*gl_FragColor=finalColor;/);
    // the engine's alpha-to-coverage switch and the sample count of the target in flight (WebGL engine extension)
    const ext = readFileSync('node_modules/@babylonjs/core/Engines/Extensions/engine.alphaToCoverage.pure.js', 'utf8');
    expect(ext).toMatch(/setAlphaToCoverage = function/);
    expect(ext).toMatch(/"currentSampleCount"/);
  });
});
