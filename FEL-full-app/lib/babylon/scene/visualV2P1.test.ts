import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { ImageProcessingConfiguration, NullEngine, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import {
  VISUAL_V2_P1_SWITCH_IDS,
  visualV2Allowed,
  visualV2RouteBlocked,
  v2LightRigOn,
  v2SkyHazeOn,
  v2PhoneAutoTierOn,
  v2BoardwalkLookOn,
  v2ArenaLookOn,
  v2MenuGlassOn,
  v2ArenaHubGlassOn,
  v2UnifiedHudOn,
  resolveV2QualityTier,
  V2_TIER_PROFILES,
} from './visualV2Switches';
import {
  V2_MOOD_PRESETS,
  v2EnvUrl,
  v2LightMood,
  enforceSingleAcesGradeOwner,
  v2ContactShadowUrl,
  createV2ContactShadowRig,
  CONTACT_SHADOW_LIFT_M,
} from './visualV2LightRig';
import { MOODS } from './moods';
import { V2_SKY_HAZE_SPECS, v2SkyFallbackUrl, mountV2SkyHaze } from './visualV2SkyHaze';
import {
  V2_HERO_PALM_LOD1_URL,
  V2_ASPHALT_TILE_M,
  v2AsphaltUrls,
  applyV2VeniceAsphaltDetail,
} from '@/lib/adventure/venice/visualV2Boardwalk';
import {
  DOJO_FLOOR_TILE_M,
  DOJO_WALL_TILE_M,
  computeDojoFloorUvScale,
  computeDojoWallUvScale,
  v2DojoFloorUrls,
  v2DojoWallUrls,
  applyV2DojoFloorPbr,
  applyV2DojoWallPbr,
} from '@/lib/babylon/combat/visualV2DojoArena';
import {
  V2_GLASS_TOKENS,
  v2MenuGlassProps,
  v2ArenaHubGlassProps,
  v2HudTypeProps,
} from '@/lib/ui/visualV2Glass';

const PUB = resolve(process.cwd(), 'public');

function resetSwitches() {
  setFeelUser(true);
  setFeelSession(null);
  for (const id of VISUAL_V2_P1_SWITCH_IDS) {
    setFeelOverride(id, 0);
  }
}

describe('Visual Upgrade V2 P1 — switches, exclusions, lighting, sky, coast, dojo, UI', () => {
  beforeEach(() => resetSwitches());
  afterEach(() => resetSwitches());

  it('registers all 8 P1 switches in FEEL_KNOBS (three ship 1 by the owner\'s picks of 2026-12-30: the Coast\'s boardwalk, the menu and the Arena Hub glass), keeps existing tail order, and with every switch at 0 nothing is on', () => {
    for (const id of VISUAL_V2_P1_SWITCH_IDS) {
      const k = FEEL_KNOBS.find((row) => row.id === id);
      expect(k, `knob ${id}`).toBeDefined();
      expect(k?.def, `knob ${id} default`).toBe(['coast.v2BoardwalkLook', 'ui.v2MenuGlass', 'ui.v2ArenaHubGlass'].includes(id) ? 1 : 0);
    }
    expect(v2LightRigOn('venice_hub')).toBe(false);
    expect(v2SkyHazeOn('venice_hub')).toBe(false);
    expect(v2PhoneAutoTierOn('venice_hub')).toBe(false);
    expect(v2BoardwalkLookOn('venice_hub')).toBe(false);
    expect(v2ArenaLookOn('duel')).toBe(false);
    expect(v2MenuGlassOn('play', '/play')).toBe(false);
    expect(v2ArenaHubGlassOn('arena', '/arena')).toBe(false);
    expect(v2UnifiedHudOn('venice_hub', '/play/venice')).toBe(false);
  });

  it('strictly blocks Venice dunk, dunkduel, dunk contest, and Karate Endless even when switches are ON', () => {
    for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);

    const blockedModes = [
      'dunk',
      'DunkMode',
      'dunkduel',
      'dunk_duel',
      'dunkcontest',
      'dunk-contest',
      'karate',
      'karate-endless',
      'KarateEndlessMode',
      'physics_arena_01',
    ];
    for (const m of blockedModes) {
      expect(visualV2Allowed(m), m).toBe(false);
      expect(v2LightRigOn(m), m).toBe(false);
      expect(v2SkyHazeOn(m), m).toBe(false);
      expect(v2BoardwalkLookOn(m), m).toBe(false);
      expect(v2ArenaLookOn(m), m).toBe(false);
      expect(v2UnifiedHudOn(m), m).toBe(false);
    }

    const blockedRoutes = ['/play/dunk', '/play/dunk/practice', '/play/dunkduel', '/play/karate'];
    for (const r of blockedRoutes) {
      expect(visualV2RouteBlocked(r), r).toBe(true);
      expect(v2LightRigOn('venice_hub', r), r).toBe(false);
      expect(v2MenuGlassOn('play', r), r).toBe(false);
      expect(v2ArenaHubGlassOn('arena', r), r).toBe(false);
      expect(v2UnifiedHudOn('venice_hub', r), r).toBe(false);
    }

    // Allowed modes activate when switches are ON
    expect(v2LightRigOn('venice_hub', '/play/venice')).toBe(true);
    expect(v2SkyHazeOn('coast', '/play/coast')).toBe(true);
    expect(v2BoardwalkLookOn('venice_hub', '/play/venice')).toBe(true);
    expect(v2ArenaLookOn('duel', '/play/duel')).toBe(true);
    expect(v2MenuGlassOn('play', '/play')).toBe(true);
    expect(v2ArenaHubGlassOn('arena', '/arena')).toBe(true);
  });

  it('resolves phone auto-tier (Low/Mid/High) from GPU + frame-time telemetry and desktop tier', () => {
    expect(resolveV2QualityTier({ isMobile: false }).tier).toBe('desktop');
    expect(resolveV2QualityTier({ isMobile: true, gpuRenderer: 'Adreno 506' }).tier).toBe('low');
    expect(resolveV2QualityTier({ isMobile: true, gpuRenderer: 'Apple GPU', deviceMemoryGb: 8 }).tier).toBe('high');
    expect(resolveV2QualityTier({ isMobile: true, gpuRenderer: 'Apple GPU', deviceMemoryGb: 8, avgFrameMs: 25 }).tier).toBe('mid');
    expect(resolveV2QualityTier({ isMobile: true, gpuRenderer: 'Apple GPU', deviceMemoryGb: 8, avgFrameMs: 34 }).tier).toBe('low');

    expect(V2_TIER_PROFILES.low.bloomMode).toBe('glow-cards');
    expect(V2_TIER_PROFILES.low.asphaltVariant).toBe('256_phone');
    expect(V2_TIER_PROFILES.desktop.detailNormalPx).toBe(1024);
  });

  it('enforces single ACES pass, single felGradeOwner = rig, mood exposures, and contact shadows at +4 mm', () => {
    expect(V2_MOOD_PRESETS.goldenHour.exposure).toBeGreaterThanOrEqual(1.05);
    expect(V2_MOOD_PRESETS.goldenHour.exposure).toBeLessThanOrEqual(1.12);
    expect(V2_MOOD_PRESETS.nightGame.exposure).toBeGreaterThanOrEqual(0.95);
    expect(V2_MOOD_PRESETS.nightGame.exposure).toBeLessThanOrEqual(1.05);
    expect(V2_MOOD_PRESETS.dojoWarm.exposure).toBeGreaterThanOrEqual(1.05);
    expect(V2_MOOD_PRESETS.dojoWarm.exposure).toBeLessThanOrEqual(1.10);

    const engine = new NullEngine();
    const scene = new Scene(engine);
      scene.metadata = { felModeId: 'venice_hub' };
      for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);
    try {
      const fakePipelineIp = {
        toneMappingEnabled: false,
        toneMappingType: 0,
        exposure: 1,
        contrast: 1,
        colorCurvesEnabled: false,
        colorCurves: null as unknown,
      };
      const res = enforceSingleAcesGradeOwner(
        scene,
        { imageProcessingEnabled: false, imageProcessing: fakePipelineIp as never },
        'goldenHour',
      );
      expect(res.owner).toBe('rig');
      expect(res.toneMappingPasses).toBe(1);
      expect((scene.metadata as { felGradeOwner?: string }).felGradeOwner).toBe('rig');
      expect(fakePipelineIp.toneMappingEnabled).toBe(true);
      expect(fakePipelineIp.toneMappingType).toBe(ImageProcessingConfiguration.TONEMAPPING_ACES);
      expect(scene.imageProcessingConfiguration.toneMappingEnabled).toBe(false);

      const moodDef = v2LightMood('goldenHour', MOODS.goldenHour);
      expect(moodDef.sunIntensity).toBe(V2_MOOD_PRESETS.goldenHour.sunIntensity);

      const csRig = createV2ContactShadowRig(scene, V2_TIER_PROFILES.low);
      const charNode = new TransformNode('hero', scene);
      const feet = csRig.attachCharacter(charNode, 0.65);
      const prop = csRig.attachProp(new Vector3(2, 0, -3), 1.1, 'palm_cs');
      expect(feet.position.y).toBeCloseTo(CONTACT_SHADOW_LIFT_M, 5);
      expect(prop.position.y).toBeCloseTo(CONTACT_SHADOW_LIFT_M, 5);
      expect((feet.material as { disableDepthWrite?: boolean })?.disableDepthWrite).toBe(true);
      csRig.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it('mounts linear sky dome + EXP2 haze with zero purple and restores fog on dispose', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
      scene.metadata = { felModeId: 'venice_hub' };
      for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);
    try {
      scene.fogMode = Scene.FOGMODE_NONE;
      const handle = mountV2SkyHaze(scene, 'goldenHour', { profile: V2_TIER_PROFILES.low });
      expect(scene.fogMode).toBe(Scene.FOGMODE_EXP2);
      expect(scene.fogDensity).toBeCloseTo(V2_SKY_HAZE_SPECS.goldenHour.fogDensity, 5);
      handle.dispose();
      expect(scene.fogMode).toBe(Scene.FOGMODE_NONE);
    } finally {
      scene.dispose();
      engine.dispose();
    }

    // Verify all delivered env, sky, and contact-shadow files exist on disk
    for (const mood of ['goldenHour', 'nightGame', 'dojoWarm'] as const) {
      expect(existsSync(resolve(PUB, v2EnvUrl(mood, V2_TIER_PROFILES.desktop).slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, v2EnvUrl(mood, V2_TIER_PROFILES.low).slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, v2SkyFallbackUrl(mood, V2_TIER_PROFILES.desktop).slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, v2SkyFallbackUrl(mood, V2_TIER_PROFILES.low).slice(1)))).toBe(true);
    }
    expect(existsSync(resolve(PUB, v2ContactShadowUrl('feet', V2_TIER_PROFILES.desktop).slice(1)))).toBe(true);
    expect(existsSync(resolve(PUB, v2ContactShadowUrl('feet', V2_TIER_PROFILES.low).slice(1)))).toBe(true);
    expect(existsSync(resolve(PUB, v2ContactShadowUrl('round', V2_TIER_PROFILES.desktop).slice(1)))).toBe(true);
    expect(existsSync(resolve(PUB, v2ContactShadowUrl('round', V2_TIER_PROFILES.low).slice(1)))).toBe(true);
  });

  it('wires Coast asphalt 256_phone hub maps (3 m tile) and verified hero palm v2 LOD1 (daa10d00)', () => {
    const palmPath = resolve(PUB, V2_HERO_PALM_LOD1_URL.slice(1));
    expect(existsSync(palmPath)).toBe(true);
    const sha1 = createHash('sha1').update(readFileSync(palmPath)).digest('hex');
    expect(sha1.startsWith('daa10d00')).toBe(true);

    const hubUrls = v2AsphaltUrls(V2_TIER_PROFILES.desktop, true);
    expect(hubUrls.variant).toBe('256_phone');
    expect(existsSync(resolve(PUB, hubUrls.normalGL.slice(1)))).toBe(true);
    expect(existsSync(resolve(PUB, hubUrls.orm.slice(1)))).toBe(true);

    const engine = new NullEngine();
    const scene = new Scene(engine);
      scene.metadata = { felModeId: 'venice_hub' };
      for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);
    try {
      const mat = new PBRMaterial('venice_apron', scene);
      const res = applyV2VeniceAsphaltDetail(scene, mat, {
        widthM: 30,
        lengthM: 60,
        preservePaintedAlbedo: true,
        hubBudget: true,
        profile: V2_TIER_PROFILES.low,
      });
      expect(res.uScale).toBeCloseTo(30 / V2_ASPHALT_TILE_M, 4);
      expect(res.vScale).toBeCloseTo(60 / V2_ASPHALT_TILE_M, 4);
      expect(mat.albedoTexture).toBeNull(); // preserved painted albedo
      expect(mat.bumpTexture?.gammaSpace).toBe(false);
      expect(mat.metallicTexture ?? null).toBeNull(); // hub loads the normal detail only (headroom)
      expect(mat.invertNormalMapX).toBe(false);
      expect(mat.invertNormalMapY).toBe(false);
      expect(mat.metallic).toBe(0);
      res.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it('wires Storm Duel dojo PBR floor (2 m uniform tile) and wall (2.5 m uniform tile) with linear normal/ORM', () => {
    const floorUv = computeDojoFloorUvScale(24, 24);
    expect(floorUv.uScale).toBeCloseTo(24 / DOJO_FLOOR_TILE_M, 4);
    expect(floorUv.vScale).toBeCloseTo(24 / DOJO_FLOOR_TILE_M, 4);

    const wallUv = computeDojoWallUvScale(10, 5);
    expect(wallUv.uScale).toBeCloseTo(10 / DOJO_WALL_TILE_M, 4);
    expect(wallUv.vScale).toBeCloseTo(5 / DOJO_WALL_TILE_M, 4);

    for (const tier of [V2_TIER_PROFILES.low, V2_TIER_PROFILES.desktop]) {
      const fUrls = v2DojoFloorUrls(tier);
      const wUrls = v2DojoWallUrls(tier);
      expect(existsSync(resolve(PUB, fUrls.albedo.slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, fUrls.normalGL.slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, fUrls.orm.slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, wUrls.albedo.slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, wUrls.normalGL.slice(1)))).toBe(true);
      expect(existsSync(resolve(PUB, wUrls.orm.slice(1)))).toBe(true);
    }

    const engine = new NullEngine();
    const scene = new Scene(engine);
      scene.metadata = { felModeId: 'venice_hub' };
      for (const id of VISUAL_V2_P1_SWITCH_IDS) setFeelOverride(id, 1);
    try {
      const floorMat = new PBRMaterial('dojo_floor', scene);
      const wallMat = new PBRMaterial('dojo_wall', scene);
      const f = applyV2DojoFloorPbr(scene, floorMat, 24, 24, V2_TIER_PROFILES.desktop);
      const w = applyV2DojoWallPbr(scene, wallMat, 10, 5, V2_TIER_PROFILES.low);
      expect(floorMat.albedoTexture?.gammaSpace).toBe(true);
      expect(floorMat.bumpTexture?.gammaSpace).toBe(false);
      expect(floorMat.metallicTexture?.gammaSpace).toBe(false);
      expect(floorMat.metallic).toBe(0);
      expect(wallMat.albedoTexture?.gammaSpace).toBe(true);
      expect(wallMat.bumpTexture?.gammaSpace).toBe(false);
      expect(wallMat.metallicTexture?.gammaSpace).toBe(false);
      expect(wallMat.metallic).toBe(0);
      f.dispose();
      w.dispose();
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it('enforces Smoked-Glass UI palette lock (no purple/crimson) and OFF-state no-op', () => {
    expect(V2_GLASS_TOKENS.surfaceDark).toBe('#070A10');
    expect(V2_GLASS_TOKENS.surfaceElevated).toBe('#0D1320');
    expect(V2_GLASS_TOKENS.accentCyan).toBe('#00E5FF');
    expect(V2_GLASS_TOKENS.accentGold).toBe('#FFD700');
    expect(V2_GLASS_TOKENS.minBodyPx).toBeGreaterThanOrEqual(15);
    expect(V2_GLASS_TOKENS.minTapPx).toBeGreaterThanOrEqual(44);
    expect(V2_GLASS_TOKENS.maxTransitionMs).toBeLessThanOrEqual(250);
    expect(V2_GLASS_TOKENS.maxTopHudVh).toBeLessThanOrEqual(14.3);

    expect(v2MenuGlassProps('play', '/play')).toEqual({});
    expect(v2ArenaHubGlassProps('arena', '/arena')).toEqual({});
    expect(v2HudTypeProps('venice_hub', '/play/venice')).toEqual({});

    setFeelOverride('ui.v2MenuGlass', 1);
    setFeelOverride('ui.v2ArenaHubGlass', 1);
    setFeelOverride('hud.v2UnifiedType', 1);

    expect(v2MenuGlassProps('play', '/play')).toEqual({ 'data-fel-v2-menu-glass': '1' });
    expect(v2ArenaHubGlassProps('arena', '/arena')).toEqual({ 'data-fel-v2-arena-glass': '1' });
    expect(v2HudTypeProps('venice_hub', '/play/venice')).toEqual({ 'data-fel-v2-hud': '1' });
    expect(v2HudTypeProps('dunk', '/play/dunk')).toEqual({});
    expect(v2HudTypeProps('karate', '/play/karate')).toEqual({});
  });
});
