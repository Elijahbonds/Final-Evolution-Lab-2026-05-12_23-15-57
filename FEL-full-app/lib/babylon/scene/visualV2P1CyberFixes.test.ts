import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import * as feelMod from '@/lib/feel-panel/feel';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  VISUAL_V2_P1_SWITCH_IDS,
  v2LightRigOn,
  v2SkyHazeOn,
  v2BoardwalkLookOn,
  v2ArenaLookOn,
  v2MenuGlassOn,
  v2ArenaHubGlassOn,
  v2UnifiedHudOn,
} from './visualV2Switches';
import { enforceSingleAcesGradeOwner, mountV2EnvironmentIBL, createV2ContactShadowRig } from './visualV2LightRig';
import { mountV2SkyHaze } from './visualV2SkyHaze';
import { applyV2VeniceAsphaltDetail } from '@/lib/adventure/venice/visualV2Boardwalk';
import { applyV2DojoFloorPbr, applyV2DojoWallPbr, mountV2DojoAtmosphere } from '@/lib/babylon/combat/visualV2DojoArena';
import { v2MenuGlassProps, v2ArenaHubGlassProps, v2HudTypeProps } from '@/lib/ui/visualV2Glass';

function allOn() {
  setFeelUser(true); setFeelSession(null);
  for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);
}
function allOff() {
  setFeelUser(true); setFeelSession(null);
  for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 0);
}
beforeEach(allOff);
afterEach(() => { allOff(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function withScene(modeId: string | null, fn: (scene: Scene) => void) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  if (modeId !== null) scene.metadata = { felModeId: modeId };
  try { fn(scene); } finally { scene.dispose(); engine.dispose(); }
}

describe('Visual V2 P1 — Cyber low fixes', () => {
  it('a switch turns on only when its value is exactly 1', () => {
    // The Feel panel snaps stored overrides to the 0/1 step, so feed raw values straight through feel().
    for (const v of [0.5, 0.75, 0.99, 1.5, 2]) {
      const spy = vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => ((VISUAL_V2_P1_SWITCH_IDS as readonly string[]).includes(id) ? v : def));
      expect(v2LightRigOn('venice_hub'), String(v)).toBe(false);
      expect(v2SkyHazeOn('coast'), String(v)).toBe(false);
      expect(v2BoardwalkLookOn('venice_hub'), String(v)).toBe(false);
      expect(v2ArenaLookOn('karate-vs'), String(v)).toBe(false);
      expect(v2MenuGlassOn('play', '/play'), String(v)).toBe(false);
      expect(v2ArenaHubGlassOn('arena', '/arena'), String(v)).toBe(false);
      expect(v2UnifiedHudOn('venice_hub'), String(v)).toBe(false);
      spy.mockRestore();
    }
    const on = vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => ((VISUAL_V2_P1_SWITCH_IDS as readonly string[]).includes(id) ? 1 : def));
    expect(v2LightRigOn('venice_hub')).toBe(true);
    on.mockRestore();
    allOn();
    expect(v2LightRigOn('venice_hub')).toBe(true);
    expect(v2MenuGlassOn('play', '/play')).toBe(true);
  });

  it('the URL override works only outside production builds', () => {
    vi.stubGlobal('window', { location: { search: '?look.v2LightRig=1&ui.v2MenuGlass=1&combat.v2ArenaLook=1', pathname: '/play/venice' } });
    vi.stubEnv('NODE_ENV', 'production');
    expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(false);
    expect(v2MenuGlassOn('play', '/play')).toBe(false);
    expect(v2ArenaLookOn('karate-vs')).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(true);
    expect(v2MenuGlassOn('play', '/play')).toBe(true);
    expect(v2ArenaLookOn('karate-vs')).toBe(true);
    // blocked modes stay blocked even with the URL override in development
    expect(v2LightRigOn('dunk', '/play/dunk')).toBe(false);
    expect(v2ArenaLookOn('karate')).toBe(false);
  });

  it('HUD and UI helpers need a mode id and run the guard on it', () => {
    allOn();
    for (const missing of [undefined, null, '']) {
      expect(v2MenuGlassProps(missing, '/play')).toEqual({});
      expect(v2ArenaHubGlassProps(missing, '/arena')).toEqual({});
      expect(v2HudTypeProps(missing, '/play/venice')).toEqual({});
    }
    for (const blocked of ['dunk', 'dunkduel', 'karate', 'karate-endless']) {
      expect(v2MenuGlassProps(blocked), blocked).toEqual({});
      expect(v2ArenaHubGlassProps(blocked), blocked).toEqual({});
      expect(v2HudTypeProps(blocked), blocked).toEqual({});
    }
    expect(v2MenuGlassProps('play', '/play/dunk')).toEqual({});
    expect(v2MenuGlassProps('play', '/play')).toEqual({ 'data-fel-v2-menu-glass': '1' });
    expect(v2ArenaHubGlassProps('arena', '/arena')).toEqual({ 'data-fel-v2-arena-glass': '1' });
    expect(v2HudTypeProps('karate-vs')).toEqual({ 'data-fel-v2-hud': '1' });
  });

  it('render helpers enforce the guard themselves: dunk, dunkduel and karate blocked; karate-vs and venice_hub allowed', () => {
    allOn();
    for (const blocked of ['dunk', 'dunkduel', 'karate', null]) {
      withScene(blocked, (scene) => {
        const label = String(blocked);
        const fogBefore = scene.fogMode;
        const grade = enforceSingleAcesGradeOwner(scene, null, 'goldenHour');
        expect(grade.owner, label).toBe('unchanged');
        expect((scene.metadata as { felV2SingleAces?: boolean } | null)?.felV2SingleAces, label).toBeUndefined();

        const envBefore = scene.environmentTexture;
        mountV2EnvironmentIBL(scene, 'goldenHour')();
        expect(scene.environmentTexture, label).toBe(envBefore);

        const sky = mountV2SkyHaze(scene, 'goldenHour');
        expect(sky.dome, label).toBeNull();
        expect(scene.fogMode, label).toBe(fogBefore);
        expect(scene.getMeshByName('fel_v2_sky_dome'), label).toBeNull();

        const rig = createV2ContactShadowRig(scene);
        expect(rig.attachProp(scene.activeCamera?.position ?? ({ x: 0, y: 0, z: 0 } as never)), label).toBeNull();

        const slab = new PBRMaterial('slab', scene);
        const a = applyV2VeniceAsphaltDetail(scene, slab, { widthM: 30, lengthM: 60, preservePaintedAlbedo: true });
        expect(a.applied, label).toBe(false);
        expect(slab.bumpTexture ?? null, label).toBeNull();

        const floor = new PBRMaterial('floor', scene);
        expect(applyV2DojoFloorPbr(scene, floor, 24, 24).applied, label).toBe(false);
        expect(floor.albedoTexture ?? null, label).toBeNull();
        const wall = new PBRMaterial('wall', scene);
        expect(applyV2DojoWallPbr(scene, wall, 10, 5).applied, label).toBe(false);
        mountV2DojoAtmosphere(scene)();
        expect(scene.getMeshByName('fel_v2_sky_dome'), label).toBeNull();
      });
    }

    withScene('venice_hub', (scene) => {
      expect(enforceSingleAcesGradeOwner(scene, null, 'goldenHour').owner).toBe('rig');
      const slab = new PBRMaterial('slab', scene);
      expect(applyV2VeniceAsphaltDetail(scene, slab, { widthM: 30, lengthM: 60, preservePaintedAlbedo: true }).applied).toBe(true);
    });
    withScene('karate-vs', (scene) => {
      const floor = new PBRMaterial('floor', scene);
      expect(applyV2DojoFloorPbr(scene, floor, 24, 24).applied).toBe(true);
      const wall = new PBRMaterial('wall', scene);
      expect(applyV2DojoWallPbr(scene, wall, 10, 5).applied).toBe(true);
    });
  });

  it('render helpers do nothing while their switch is off, even in an allowed mode', () => {
    allOff();
    withScene('karate-vs', (scene) => {
      const floor = new PBRMaterial('floor', scene);
      expect(applyV2DojoFloorPbr(scene, floor, 24, 24).applied).toBe(false);
      expect(enforceSingleAcesGradeOwner(scene, null, 'dojoWarm').owner).toBe('unchanged');
    });
    withScene('venice_hub', (scene) => {
      const slab = new PBRMaterial('slab', scene);
      expect(applyV2VeniceAsphaltDetail(scene, slab, { widthM: 30, lengthM: 60 }).applied).toBe(false);
      expect(mountV2SkyHaze(scene, 'goldenHour').dome).toBeNull();
    });
  });
});
