// ANIM-WIRING (2026-12-28): THE RESULT REACHES THE BODY. A holed putt, a home run and a goal had a banner, a flash, a crowd and a
// sound, and the player who made them stood in his finish. The real golf, derby and penalty modes on a NullEngine; bodies, venue and
// sound are stubbed, and every clip a body is asked for is recorded. Red without the beats in precisionModes.
import { join } from 'node:path';
import { scopeAllows, scopeForMode } from '../anim/clipScope';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine, PBRMaterial, Scene, TargetCamera, TransformNode, Vector3 } from '@babylonjs/core';
import type { ModeContext, ModeDefinition } from '../core/ModeHarness';

const plays: Record<string, string[]> = {};
/** Where golf's stubbed ball comes to rest: metres short of the cup. */
const golfStop = { short: 0 };

vi.mock('../visual/VenueKit', () => ({ VenueKit: { paint: (scene: Scene, name: string) => new PBRMaterial(name, scene), buildField: () => undefined, buildCourt: () => undefined } }));
vi.mock('../core/CharacterLibrary', () => ({ CharacterLibrary: {} }));
vi.mock('../core/characterPipeline', () => ({ CharacterPipeline: {} }));
vi.mock('../anim/importSanitizer', () => ({ neverBindPose: () => undefined }));
vi.mock('../visual/meshyProps', () => ({ spawnMeshyProp: async () => null, dressBall: async () => undefined }));
vi.mock('../core/NexusVenue', () => ({ mountVenue: () => null }));
vi.mock('../nexus/placeLooks', () => ({ readPlaceLook: () => null }));
const NOTHING = vi.hoisted(() => { const n: unknown = new Proxy(() => undefined, { get: (_t, k) => (k === 'then' ? undefined : n), apply: () => n }); return n; });
vi.mock('../visual/EffectsKit', () => ({ EffectsKit: NOTHING }));
vi.mock('../visual/Onlookers', () => ({ Onlookers: class { update(): void {} cheer(): void {} dispose(): void {} } }));
vi.mock('../visual/crowd/modeCrowd', () => ({ mountModeCrowd: () => null }));
vi.mock('../visual/AimArrow', () => ({ mountAimArrow: () => null }));
vi.mock('../court/Jumbotron', () => ({ buildJumbotron: () => null, boardLine: () => '' }));
vi.mock('../court/Readout', () => ({ mountReadout: () => null }));
vi.mock('../court/decals', () => ({ stampDecal: () => undefined }));
vi.mock('./baseballBat', () => ({ dressBatGlb: () => null, placeTwoHandBat: () => null, BAT_LEN: 0.85, BAT_DIAM: { top: 0.07, bottom: 0.03 } }));
vi.mock('../premium/WeatherFx', () => ({ mountWeatherFx: () => ({ update: () => undefined, dispose: () => undefined }) }));
vi.mock('../nexus/weather', () => ({ readWeather: () => null }));
vi.mock('../core/FrameGuard', () => ({ assertSpawned: () => undefined }));
vi.mock('../anim/PostureLayer', () => ({ mountPostureLayer: () => ({ dispose: () => undefined }) }));
vi.mock('../anim/mirrored-clips', () => ({ registerMirroredClips: () => undefined }));
vi.mock('../anim/clipRegistry', () => ({ installSafePlay: () => undefined, SPORT_CLIP: new Proxy({}, { get: (_t, k) => String(k) }) }));
vi.mock('../anim/beatOwner', () => ({
  BeatOwner: class {
    current: string | null = null;
    constructor(private animator: { who: string }) {}
    get busy(): boolean { return false; }
    loop(clip: string): void { (plays[this.animator.who] ??= []).push(`loop:${clip}`); }
    beat(clip: string): void { this.current = clip; (plays[this.animator.who] ??= []).push(clip); }
    settle(): void { this.current = null; }
    reset(): void { this.current = null; }
  },
}));
vi.mock('../audio/SoundKit', () => ({ SoundKit: { play: () => undefined, unlock: () => undefined, startAmbient: () => undefined, stopAmbient: () => undefined } }));
vi.mock('../core/GolfBall', async (orig) => {
  const real = await orig<typeof import('../core/GolfBall')>();
  // the struck ball is down on its first frame, this far short of the cup: the scoring under test is the mode's, not the flight's
  return { ...real, GolfBallSim: class extends real.GolfBallSim {
    tryHole(x: number, z: number): boolean { this.ball.stop(); this.ball.pos.set(x, 0.05, z - golfStop.short); this.ball.mesh.position.copyFrom(this.ball.pos); return true; }
  } };
});
vi.mock('./aimSwingCore', async (orig) => {
  const real = await orig<typeof import('./aimSwingCore')>();
  let n = 0;
  const body = (first: string) => async (ctx: ModeContext, _url: string, pos: Vector3, yaw: number) => {
    const root = new TransformNode('body', ctx.scene); root.position.copyFrom(pos); root.rotation.set(0, yaw, 0);
    const who = first === 'me' ? 'me' : `foe${n++}`;
    return { root, animator: { who, setPlaybackScale: () => undefined }, skeleton: { bones: [] }, dispose: () => root.dispose() };
  };
  return { ...real, buildGoal: () => [], buildBallparkOutfield: () => [], spawnAthlete: body('me'), spawnFoe: body('foe') };
});

import { DerbyMode, GolfMode, PenaltyMode } from './precisionModes';

// the few canvas textures a mode paints itself (a sign, a flag number)
class Canvas2D { width = 1; height = 1; getContext(): unknown { return new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 1 }) : () => undefined), set: () => true }); } }
beforeAll(() => { vi.stubGlobal('OffscreenCanvas', Canvas2D); });
afterAll(() => { vi.unstubAllGlobals(); });

let engine: NullEngine; let scene: Scene; let mode: ModeDefinition;
const hud: Record<string, unknown>[] = [];
const banners = (): string => hud.map((h) => String(h.banner ?? '')).join(' | ');
function fakeCtx(): ModeContext {
  const cam = new Proxy({ mode: 'fixed', inIntro: false }, { get: (t, k) => (k in t ? (t as Record<string, unknown>)[String(k)] : () => undefined) });
  const juice = new Proxy({}, { get: () => () => undefined });
  return { scene, camera: new TargetCamera('cam', new Vector3(0, 3, -8), scene), setHud: (h: Record<string, unknown>) => { hud.push(h); }, end: () => undefined, heroRef: { current: null }, objectiveRef: { current: null }, lights: { tier: 'low' }, juice, camDirector: cam } as unknown as ModeContext;
}
function frames(ctx: ModeContext, sec: number, until?: () => boolean): void {
  for (let i = 0; i < Math.round(sec * 60); i++) { mode.update!(ctx, 1 / 60); vi.advanceTimersByTime(1000 / 60); if (until?.()) return; }
}
const press = (ctx: ModeContext, btn: 'A' | 'B'): void => { mode.onInput!(ctx, { t: 'button', btn, pressed: true }); };

beforeEach(() => {
  vi.useFakeTimers(); vi.stubEnv('NODE_ENV', 'development');
  vi.spyOn(Math, 'random').mockReturnValue(0.99); vi.spyOn(console, 'info').mockImplementation(() => undefined);
  engine = new NullEngine(); scene = new Scene(engine); hud.length = 0;
  for (const k of Object.keys(plays)) delete plays[k];
});
afterEach(() => { mode.dispose?.(); scene.dispose(); engine.dispose(); vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** One full swing: wait out the hole preview, power, accuracy, and let the ball come down. */
function swing(ctx: ModeContext): void {
  press(ctx, 'A'); press(ctx, 'A'); frames(ctx, 0.2); press(ctx, 'A'); frames(ctx, 0.2); press(ctx, 'A'); frames(ctx, 1.2);
}

describe('golf: the golfer answers the hole', () => {
  it('a hole-in-one throws the arms up; the finish hold is not the last word', async () => {
    mode = GolfMode; golfStop.short = 0; const ctx = fakeCtx(); await mode.load(ctx);
    swing(ctx);
    expect(plays.me).toContain('golfSwing');
    expect(plays.me, banners()).toContain('dunk_celebrate_big');
  });
  it('three times par is a dropped head, and a lay-up is neither', async () => {
    mode = GolfMode; golfStop.short = 9; const ctx = fakeCtx(); await mode.load(ctx);
    swing(ctx);
    expect(plays.me).toContain('golfSwing');
    expect(plays.me).not.toContain('party_slump');
    for (let i = 0; i < 20 && !banners().includes('PICKED UP'); i++) { frames(ctx, 1.4); swing(ctx); }
    expect(banners()).toContain('PICKED UP');
    expect(plays.me).toContain('party_slump');
    expect(plays.me).not.toContain('dunk_celebrate_big');
  });
});

describe('derby: the batter answers the wall', () => {
  it('a home run is celebrated by the man who hit it', async () => {
    mode = DerbyMode; const ctx = fakeCtx(); await mode.load(ctx);
    (scene.metadata as { felCourt: { fakeHomer(): void } }).felCourt.fakeHomer();
    frames(ctx, 6, () => (plays.me ?? []).some((c) => c === 'dunk_celebrate_big' || c === 'party_yes'));
    expect(plays.me).toContain('dunk_celebrate_big');
  });
});

describe('penalty: the scorer and the keeper answer the kick', () => {
  it('a goal is celebrated, and their kicker answers his own', async () => {
    mode = PenaltyMode; const ctx = fakeCtx(); await mode.load(ctx);
    press(ctx, 'A');
    frames(ctx, 5, () => (plays.me ?? []).includes('dunk_celebrate_big'));
    expect(plays.me).toContain('dunk_celebrate_big');
    const foe = Object.keys(plays).find((k) => k.startsWith('foe'))!;
    frames(ctx, 5, () => plays[foe].some((c) => c === 'party_yes' || c === 'party_slump'));
    expect(plays[foe].some((c) => c === 'party_yes' || c === 'party_slump')).toBe(true);
  });
  it('the slide is a slide, not the keeper\'s dive', async () => {
    mode = PenaltyMode; const ctx = fakeCtx(); await mode.load(ctx);
    mode.onInput!(ctx, { t: 'stick', side: 'L', x: 0, y: -1 }); frames(ctx, 0.4);
    mode.onInput!(ctx, { t: 'trigger', side: 'L', value: 1 }); frames(ctx, 0.1);
    expect(plays.me).toContain('loop:freerun_slide');
    expect(plays.me.some((c) => c.startsWith('keeperDive'))).toBe(false);
  });
});

describe('the carnival and the tiebreak answer a result (read from the source; their own suites drive the modes)', () => {
  const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  it('a lost event is a slump, a shot is answered, a point moves both bodies, and each clip is in the mode\'s scope', () => {
    const court = src('CourtCarnivalMode.ts');
    expect(court.match(/Body\?\.beat\('party_slump'/g)).toHaveLength(2);
    expect(court).not.toMatch(/Body\?\.beat\(SPORT_CLIP\.karateHitReact/);
    expect(src('carnivalEvents.ts')).toMatch(/body\.beat\(onTarget && !saved \? 'party_yes' : 'party_slump'/);
    const tb = src('TiebreakMode.ts');
    expect(tb.match(/reactToPoint\(\);/g)).toHaveLength(2);   // each new point, and the one that ends the match
    expect(tb).toMatch(/if \(mine === his\) return;/);          // a warm-up ball is no point
    for (const m of ['carnival', 'tiebreak']) for (const c of ['party_yes', 'party_slump']) expect(scopeAllows(scopeForMode(m), c), `${m} ${c}`).toBe(true);
  });
});
