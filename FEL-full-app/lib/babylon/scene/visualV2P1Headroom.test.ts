import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import {
  applyV2VeniceAsphaltDetail,
  V2_HUB_LOADS_HERO_PALM,
  V2_HUB_ASPHALT_ROUGHNESS,
} from '@/lib/adventure/venice/visualV2Boardwalk';
import { v2BoardwalkLookOn, v2LightRigOn, v2MenuGlassOn, VISUAL_V2_P1_SWITCH_IDS } from './visualV2Switches';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { PLACE_TEX_MB, placeTexMb } from '../../../scripts/venice-hub-budget-tests';

const APP = process.cwd();

function withSearch(search: string, fn: () => void) {
  const g = globalThis as unknown as { window?: unknown };
  const prev = g.window;
  g.window = { location: { search, pathname: '/play/venice' } };
  try { fn(); } finally { g.window = prev; }
}

afterEach(() => {
  setFeelUser(true); setFeelSession(null);
  for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 0);
});

describe('Visual V2 P1 — hub headroom and one-load URL switches', () => {
  it('the Venice hub loads only the asphalt normal detail (no ORM map) and keeps matte constant roughness', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.metadata = { felModeId: 'venice_hub' };
    setFeelUser(true); setFeelSession(null); setFeelOverride('coast.v2BoardwalkLook', 1);
    try {
      const mat = new PBRMaterial('hub_slab', scene);
      const res = applyV2VeniceAsphaltDetail(scene, mat, { widthM: 30, lengthM: 60, preservePaintedAlbedo: true, hubBudget: true });
      expect(mat.bumpTexture).toBeTruthy();
      expect(mat.metallicTexture ?? null).toBeNull();
      expect(mat.roughness).toBeCloseTo(V2_HUB_ASPHALT_ROUGHNESS, 5);
      expect(mat.metallic).toBe(0);
      expect(mat.albedoTexture ?? null).toBeNull();
      res.dispose();

      const outside = new PBRMaterial('coast_slab', scene);
      const res2 = applyV2VeniceAsphaltDetail(scene, outside, { widthM: 30, lengthM: 60, preservePaintedAlbedo: true, hubBudget: false });
      expect(outside.metallicTexture).toBeTruthy();
      res2.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it('the Venice hub never loads the hero palm v2 file', () => {
    expect(V2_HUB_LOADS_HERO_PALM).toBe(false);
    for (const f of ['lib/adventure/venice/courtsView.ts', 'lib/babylon/modes/VeniceHubMode.ts']) {
      expect(readFileSync(resolve(APP, f), 'utf8'), f).not.toContain('fel-palm-hero-v2');
    }
  });

  it('hub ON total leaves at least 0.5 MB under the 53 MB cap', () => {
    const MB = 1024 * 1024;
    const tex = (w: number, h: number, faces = 1) => (w * h * 4 * 1.33 * faces) / MB;
    const on = placeTexMb(1).total + tex(64, 64, 6) + 2 * tex(128, 128) + tex(256, 256) + tex(256, 128);
    expect(on).toBeLessThanOrEqual(PLACE_TEX_MB - 0.5);
  });

  it('?<switch>=1 turns a switch on for one load, ?<switch>=0 keeps it off, and no query keeps the default 0', () => {
    expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(false);
    withSearch('?look.v2LightRig=1&coast.v2BoardwalkLook=1&ui.v2MenuGlass=1', () => {
      expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(true);
      expect(v2BoardwalkLookOn('venice_hub', '/play/venice')).toBe(true);
      expect(v2MenuGlassOn('play', '/play')).toBe(true);
      // exclusions still win
      expect(v2LightRigOn('dunk', '/play/dunk')).toBe(false);
      expect(v2BoardwalkLookOn('dunk', '/play/venice')).toBe(false);
      expect(v2MenuGlassOn('play', '/play/karate')).toBe(false);
    });
    withSearch('?look.v2LightRig=0', () => {
      expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(false);
    });
  });
});
