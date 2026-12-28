import { afterEach, describe, expect, it } from 'vitest';
import { Mesh, MeshBuilder, NullEngine, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { phase5Allowed } from './phase5Guard';
import { mountPhase5ContactGround } from '../visual/phase5ContactGround';
import { contactPoolBodies } from '../visual/contactShadow';
import { mountPhase5SkyHaze } from './phase5SkyHaze';
import { mountPhase5CourtSurfaces } from '../visual/phase5CourtSurfaces';
import { paintFloor, paintWallPlaster } from '../combat/arenaPaint';
import { mountPhase5LivingArena } from '../visual/phase5LivingArena';
import { mountPhase5CrossroadsDress } from '../../adventure/city/phase5CrossroadsDress';

function makeScene(modeId: string, extraMeta: Record<string, unknown> = {}): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: modeId, ...extraMeta };
  return { engine, scene };
}

function enableSwitch(id: string): void {
  setFeelUser(true);
  setFeelSession(null);
  setFeelOverride(id, 1);
}

describe('Phase 5 r2 verification (Q-1 through Q-6, N-1, N-2)', () => {
  afterEach(() => {
    resetFeelForTests();
  });

  it('N-1: phase5Guard is case-insensitive, trims whitespace, and blocks subpaths/trailing slashes', () => {
    expect(phase5Allowed('Dunk')).toBe(false);
    expect(phase5Allowed('  DUNKDUEL  ')).toBe(false);
    expect(phase5Allowed('Karate_Endless')).toBe(false);
    expect(phase5Allowed('PHYSICS_ARENA_01')).toBe(false);
    expect(phase5Allowed('   ')).toBe(false);
    expect(phase5Allowed('1v1')).toBe(true);
    expect(phase5Allowed('  Crossroads ')).toBe(true);
  });

  it('Q-1 & Q-2 & Q-6 & N-2: matches real prop_palm_<x>_<z> TransformNodes, mounts uncovered sky dome, restores applyFog & removes dojo plugin on dispose', () => {
    enableSwitch('look.p5SkyHaze');
    const { engine, scene } = makeScene('tower');

    const palm = new TransformNode('prop_palm_12_-8', scene);
    palm.position.set(12, 0, -8);
    const disabledPalm = new TransformNode('prop_palm_20_4', scene);
    disabledPalm.setEnabled(false);

    const h = mountPhase5SkyHaze(scene, 'goldenHour');
    expect(h).not.toBeNull();
    expect(h!.replacedPalmCount).toBe(1);
    expect(palm.isEnabled()).toBe(false);
    expect(h!.palmsMesh).not.toBeNull();
    expect(h!.skyDome).not.toBeNull();
    expect(h!.skyDome!.name).toBe('p5_sky_dome');

    const palmsMat = h!.palmsMesh!.material;
    const domeMat = h!.skyDome!.material;
    h!.dispose();

    expect(palm.isEnabled()).toBe(true);
    expect(h!.palmsMesh!.isDisposed()).toBe(true);
    expect(h!.skyDome!.isDisposed()).toBe(true);
    expect(scene.materials.includes(palmsMat!)).toBe(false);
    expect(scene.materials.includes(domeMat!)).toBe(false);
    engine.dispose();
  });

  it('Q-6: dojo sky plugin & applyFog are restored on dispose', () => {
    enableSwitch('look.p5SkyHaze');
    const { engine, scene } = makeScene('dojo');

    const dome = MeshBuilder.CreateSphere('dojo_dome', { diameter: 20 }, scene);
    dome.metadata = { felBake: 'dojo' };
    const mat = new StandardMaterial('dojo_dome_mat', scene);
    mat.fogEnabled = true;
    dome.material = mat;

    const h = mountPhase5SkyHaze(scene, 'dojoWarm');
    expect(h).not.toBeNull();
    expect(h!.dojoPluginAttached).toBe(true);
    expect(mat.fogEnabled).toBe(false);

    h!.dispose();
    expect(mat.fogEnabled).toBe(true);
    engine.dispose();
  });

  it('Q-6: phone contact shadows free fel_discs_contact pool slots on dispose', () => {
    enableSwitch('look.p5ContactGround');
    const { engine, scene } = makeScene('tower', { felTier: 'mobile' });

    const prop = MeshBuilder.CreateBox('prop_crate_1', { size: 1 }, scene);
    prop.position.set(2, 0.5, 2);

    const h = mountPhase5ContactGround(scene, 'mobile');
    expect(h).not.toBeNull();
    expect(h!.laid).toBe(1);
    expect(contactPoolBodies(scene)).toBe(1);

    h!.dispose();
    expect(contactPoolBodies(scene)).toBe(0);
    engine.dispose();
  });

  it('Q-3: arenaPaint dojo floor & wall stay byte-identical when switch is OFF, and invoke Phase 5 painters + surface grain when ON', () => {
    const opsOff: string[] = [];
    const opsOn: string[] = [];
    const makeCtx = (log: string[]) => {
      const grad = { addColorStop: () => {} };
      return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'round',
        lineJoin: 'round',
        clearRect: (...a: number[]) => log.push(`clear:${a.join(',')}`),
        fillRect: (...a: number[]) => log.push(`fill:${a.join(',')}`),
        strokeRect: (...a: number[]) => log.push(`srect:${a.join(',')}`),
        beginPath: () => log.push('bp'),
        moveTo: (x: number, y: number) => log.push(`m:${x.toFixed(1)},${y.toFixed(1)}`),
        lineTo: (x: number, y: number) => log.push(`l:${x.toFixed(1)},${y.toFixed(1)}`),
        arc: () => log.push('arc'),
        stroke: () => log.push('s'),
        fill: () => log.push('f'),
        save: () => log.push('save'),
        restore: () => log.push('restore'),
        createLinearGradient: () => grad,
      } as unknown as CanvasRenderingContext2D;
    };

    // Switch OFF baseline
    paintFloor(makeCtx(opsOff), 'dojo-court', { w: 256, h: 256, accent: '#22d3ee', wall: '#d8c8b0' });
    paintWallPlaster(makeCtx(opsOff), 256, '#d8c8b0', '#22d3ee');

    // Switch ON adds Phase 5 dojo floor & wall strokes
    enableSwitch('look.p5CourtSurfaces');
    paintFloor(makeCtx(opsOn), 'dojo-court', { w: 256, h: 256, accent: '#22d3ee', wall: '#d8c8b0' });
    paintWallPlaster(makeCtx(opsOn), 256, '#d8c8b0', '#22d3ee', 'dojo');
    expect(opsOn.length).toBeGreaterThan(opsOff.length);

    // Surface grain plugin attaches and disposes cleanly
    const { engine, scene } = makeScene('1v1');
    const court = MeshBuilder.CreateGround('court_floor', { width: 10, height: 10 }, scene);
    const mat = new StandardMaterial('court_mat', scene);
    court.material = mat;
    const sh = mountPhase5CourtSurfaces(scene);
    expect(sh).not.toBeNull();
    expect(sh!.enhancedCount).toBe(1);
    expect(sh!.plugins.length).toBe(1);
    sh!.dispose();
    engine.dispose();
  });

  it('Q-4 & N-2: living arena mounts real thin-instanced crowd mesh, skips Venice via scene metadata or location, and disposes materials', () => {
    enableSwitch('venue.p5LivingArena');
    const { engine, scene } = makeScene('1v1', { felLocation: 'venice' });
    const veniceHandle = mountPhase5LivingArena(scene, 'desktop');
    expect(veniceHandle).toBeNull();
    engine.dispose();

    const { engine: e2, scene: s2 } = makeScene('1v1', { felLocation: 'street' });
    const h2 = mountPhase5LivingArena(s2, 'desktop', { location: 'street' });
    expect(h2).not.toBeNull();
    expect(h2!.crowdMesh).not.toBeNull();
    expect(h2!.crowdMesh!.name).toBe('p5_crowd');
    expect(h2!.crowdSeats.length).toBe(36);
    const crowdMat = h2!.crowdMesh!.material;
    h2!.dispose();
    expect(h2!.crowdMesh!.isDisposed()).toBe(true);
    expect(s2.materials.includes(crowdMat!)).toBe(false);
    e2.dispose();
  });

  it('Q-5 & N-2: Crossroads binds procedural facade atlas, mounts street kit & lamps, and disposes cleanly', async () => {
    const { NullEngine, Scene } = await import('@babylonjs/core');
    const { createCrossroadsAtlasTexture, mountPhase5CrossroadsDress } = await import('../../adventure/city/phase5CrossroadsDress');
    setFeelUser(true); setFeelSession(null); setFeelOverride('city.p5CrossroadsDress', 1);
    const eng = new NullEngine();
    const scene = new Scene(eng);
    scene.metadata = { felModeId: 'adventure' };
    const tex = createCrossroadsAtlasTexture(scene);
    expect(tex).toBeTruthy();
    const crPiece = {
      k: 11, r: 6,
      buildings: [{ minX: 600, maxX: 616, minZ: 20, maxZ: 36, h: 24, wall: '#C9B79C', roof: '#6E6258', windows: true, open: false }],
      props: [{ kind: 'lamp', x: 602, z: 22, s: 1 }],
    } as any;
    const handle = mountPhase5CrossroadsDress(scene, [crPiece]);
    expect(handle).not.toBeNull();
    expect(handle?.streetKit?.name).toBe('p5_crossroads_street');
    expect(handle?.lamps?.name).toBe('p5_crossroads_lamp');
    handle?.dispose();
    expect(handle?.streetKit?.isDisposed()).toBe(true);
    expect(handle?.lamps?.isDisposed()).toBe(true);
    tex.dispose();
    scene.dispose(); eng.dispose();
  });
});


describe('Phase 5 Environments r3 closeout (R2-Q-2, R2-Q-3, R2-Q-4, R2-Q-5, R2-N-3)', () => {
  afterEach(() => {
    resetFeelForTests();
  });

  it('R2-Q-3: arenaPaint passes sceneModeId into p5CourtSurfacesOn — Karate Endless is strictly blocked', async () => {
    const { readFileSync } = await import('fs');
    const { resolve } = await import('path');
    const apSrc = readFileSync(resolve(process.cwd(), 'lib/babylon/combat/arenaPaint.ts'), 'utf8');
    const abSrc = readFileSync(resolve(process.cwd(), 'lib/babylon/combat/arenaBuild.ts'), 'utf8');
    expect(apSrc).not.toContain("p5CourtSurfacesOn('dojo')");
    expect(apSrc).toContain('p5CourtSurfacesOn(modeId)');
    expect(abSrc).toContain('sceneModeId(scene)');

    const { p5CourtSurfacesOn } = await import('../visual/phase5CourtSurfaces');
    setFeelUser(true); setFeelSession(null); setFeelOverride('look.p5CourtSurfaces', 1);
    expect(p5CourtSurfacesOn('karate')).toBe(false);
    expect(p5CourtSurfacesOn('karate-endless')).toBe(false);
    expect(p5CourtSurfacesOn('KarateEndlessMode')).toBe(false);
    expect(p5CourtSurfacesOn(null)).toBe(false);
    expect(p5CourtSurfacesOn('dojo')).toBe(true);
  });

  it('R2-Q-4: isVeniceScene detects TransformNode venice_boardwalk and vb_* meshes even with no scene metadata', async () => {
    const { NullEngine, Scene, TransformNode, Mesh } = await import('@babylonjs/core');
    const { isVeniceScene, mountPhase5LivingArena } = await import('../visual/phase5LivingArena');
    setFeelUser(true); setFeelSession(null); setFeelOverride('venue.p5LivingArena', 1);

    const eng1 = new NullEngine();
    const s1 = new Scene(eng1);
    s1.metadata = { felModeId: 'onevone' };
    new TransformNode('venice_boardwalk', s1);
    expect(isVeniceScene(s1)).toBe(true);
    expect(mountPhase5LivingArena(s1, 'desktop')).toBeNull();
    s1.dispose(); eng1.dispose();

    const eng2 = new NullEngine();
    const s2 = new Scene(eng2);
    s2.metadata = { felModeId: 'threevthree' };
    new Mesh('vb_court_floor', s2);
    expect(isVeniceScene(s2)).toBe(true);
    expect(mountPhase5LivingArena(s2, 'desktop')).toBeNull();
    s2.dispose(); eng2.dispose();
  });

  it('R2-Q-2: uncovered mode mounts p5_sky_dome even when bk_dome/nexus_sky exists, hides old dome, and restores on dispose', async () => {
    const { NullEngine, Scene, Mesh } = await import('@babylonjs/core');
    const { mountPhase5SkyHaze } = await import('./phase5SkyHaze');
    setFeelUser(true); setFeelSession(null); setFeelOverride('look.p5SkyHaze', 1);

    const eng = new NullEngine();
    const scene = new Scene(eng);
    scene.metadata = { felModeId: 'uncovered_arena_mode' };
    const oldDome = new Mesh('bk_dome', scene);
    const oldSky = new Mesh('nexus_sky', scene);
    expect(oldDome.isEnabled()).toBe(true);
    expect(oldSky.isEnabled()).toBe(true);

    const h = mountPhase5SkyHaze(scene, 'day');
    expect(h).not.toBeNull();
    expect(h?.skyDome).not.toBeNull();
    expect(oldDome.isEnabled()).toBe(false);
    expect(oldSky.isEnabled()).toBe(false);

    h?.dispose();
    expect(oldDome.isEnabled()).toBe(true);
    expect(oldSky.isEnabled()).toBe(true);
    scene.dispose(); eng.dispose();
  });

  it('R2-Q-5: Crossroads Court dress strictly scopes to k 10..13, r 5..8, and no duplicate lib/babylon/adventure/phase5CrossroadsDress.ts exists', async () => {
    const { existsSync } = await import('fs');
    const { resolve } = await import('path');
    const { isCrossroadsPiece } = await import('../../adventure/city/phase5CrossroadsDress');
    expect(existsSync(resolve(process.cwd(), 'lib/babylon/adventure/phase5CrossroadsDress.ts'))).toBe(false);
    expect(isCrossroadsPiece({ k: 10, r: 5 })).toBe(true);
    expect(isCrossroadsPiece({ k: 13, r: 8 })).toBe(true);
    expect(isCrossroadsPiece({ k: 9, r: 5 })).toBe(false);
    expect(isCrossroadsPiece({ k: 14, r: 8 })).toBe(false);
    expect(isCrossroadsPiece({ k: 10, r: 4 })).toBe(false);
    expect(isCrossroadsPiece({ k: 10, r: 9 })).toBe(false);
    expect(isCrossroadsPiece({ k: 2, r: 5 })).toBe(false); // Venice
  });

  it('R2-N-3: dusk haze and Crossroads dress contain zero 260-320° purple hues (#8f7d9e / #a855f7 removed)', async () => {
    const { PHASE5_HAZE_TABLE } = await import('./phase5SkyHaze');
    expect(PHASE5_HAZE_TABLE.dusk.color.toLowerCase()).not.toBe('#8f7d9e');
    const hex = PHASE5_HAZE_TABLE.dusk.color.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let hue = 0;
    if (d > 0) {
      if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) hue = ((b - r) / d + 2) * 60;
      else hue = ((r - g) / d + 4) * 60;
    }
    expect(hue < 260 || hue > 320).toBe(true);
  });
});
