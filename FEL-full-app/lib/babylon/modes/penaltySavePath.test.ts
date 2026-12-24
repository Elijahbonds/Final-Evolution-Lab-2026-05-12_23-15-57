// THE KEEPER'S SAVE, ALONG THE BALL'S WHOLE PATH (lane/play-fixes-b, 2026-12-24; Feel panel `soccer.keeperFullPath`).
//
// The ball flies in 240ths of a second: 4 steps to a frame at 60 frames a second, 8 at 30. The save of the keeper off his line was asked once
// a frame, about the last step alone, so a ball that crossed him in any earlier step went through his hands. This drives the REAL PenaltyMode
// (the real ball, breakaway, keeper reads) through seeded breakaways, and counts from outside, off the ball's own steps: how many shots cross
// him inside his reach, and how many of those he stops. Only bodies, venue, sound and weather are stubbed (as in penaltyFlow.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { ModeContext } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';

/** Every clip a body was asked to play, by body. */
const plays: Record<string, string[]> = {};
/** IMPROVE (2026-10-06, Penalty #1): the weather's ticks (read lazily by the mocks below). */
const weatherTicks = { kit: 0, fx: 0 };

vi.mock('../visual/VenueKit', () => ({
  VenueKit: {
    paint: (scene: Scene, name: string) => new StandardMaterial(name, scene),
    buildField: () => undefined, buildCourt: () => undefined,
  },
}));
vi.mock('../core/CharacterLibrary', () => ({ CharacterLibrary: {} }));
vi.mock('../core/characterPipeline', () => ({ CharacterPipeline: {} }));
vi.mock('../anim/importSanitizer', () => ({ neverBindPose: () => undefined }));
vi.mock('../visual/meshyProps', () => ({ spawnMeshyProp: async () => null, dressBall: async () => undefined }));
vi.mock('../core/NexusVenue', () => ({ mountVenue: () => null }));
vi.mock('../nexus/placeLooks', () => ({ readPlaceLook: () => null }));
vi.mock('../visual/EffectsKit', () => ({ EffectsKit: { ambient: () => undefined, burst: () => undefined } }));
vi.mock('../visual/Onlookers', () => ({ Onlookers: class { update(): void {} cheer(): void {} dispose(): void {} } }));
vi.mock('../visual/AimArrow', () => ({ mountAimArrow: () => ({ dispose: () => undefined }) }));
vi.mock('../premium/WeatherFx', () => ({ mountWeatherFx: () => ({ update: () => { weatherTicks.fx++; }, dispose: () => undefined }) }));
vi.mock('../nexus/weather', () => ({ readWeather: () => null }));
vi.mock('../core/WeatherKit', async (orig) => ({
  ...(await orig<typeof import('../core/WeatherKit')>()),
  // a still night: no wind to bend the kicks this test reads
  WeatherKit: class { static fromPick() { return new this(); } flightWind() { return { x: 0, z: 0 }; } describe() { return 'CLEAR'; } update(): void { weatherTicks.kit++; } },
}));
vi.mock('../core/FrameGuard', () => ({ assertSpawned: () => undefined }));
vi.mock('../anim/PostureLayer', () => ({ mountPostureLayer: () => ({ dispose: () => undefined }) }));
vi.mock('../anim/mirrored-clips', () => ({ registerMirroredClips: () => undefined }));
vi.mock('../anim/clipRegistry', () => ({ installSafePlay: () => undefined, SPORT_CLIP: new Proxy({}, { get: (_t, k) => String(k) }) }));
vi.mock('../anim/beatOwner', () => ({
  BeatOwner: class {
    constructor(private animator: { who: string }) {}
    loop(clip: string): void { (plays[this.animator.who] ??= []).push(`loop:${clip}`); }
    beat(clip: string): void { (plays[this.animator.who] ??= []).push(clip); }
  },
}));
vi.mock('../audio/SoundKit', () => ({
  SoundKit: { play: () => undefined, unlock: () => undefined, startAmbient: () => undefined, stopAmbient: () => undefined },
}));
vi.mock('./aimSwingCore', async (orig) => {
  const real = await orig<typeof import('./aimSwingCore')>();
  const body = async (ctx: ModeContext, _url: string, pos: Vector3, yaw: number) => {
    const root = new TransformNode(`body_${pos.z}`, ctx.scene);
    root.position.copyFrom(pos); root.rotation.set(0, yaw, 0);
    const who = pos.z > 5 ? 'keeper' : 'me';
    return { root, animator: { who }, skeleton: {}, dispose: () => root.dispose() };
  };
  return { ...real, buildGoal: () => [], spawnAthlete: body, spawnFoe: body };
});

import { KEEPER_FULL_PATH, PenaltyMode } from './precisionModes';
import { SoccerBall } from '../core/SoccerBall';
import { GOAL } from '../core/PenaltyKick';
import { KEEPER, reachFor, type ShotKind } from '../core/Breakaway';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

type Hud = Record<string, unknown>;
const press = (btn: 'A'): FelInput => ({ t: 'button', btn, pressed: true });

let engine: NullEngine;
let scene: Scene;
const hud: Hud[] = [];
const callouts: string[] = [];
let ended: unknown[] | null = null;

function fakeCtx(): ModeContext {
  return {
    scene,
    setHud: (h: Hud) => { hud.push(h); },
    end: (...a: unknown[]) => { ended = a; },
    heroRef: { current: null }, objectiveRef: { current: null },
    lights: { tier: 'low' },
    juice: {
      hitStop: () => undefined, shake: () => undefined, flash: () => undefined, scorePop: () => undefined,
      callout: (text: string) => { callouts.push(text); },
    },
    camDirector: { setPreset: () => undefined, snapTo: () => undefined, update: () => undefined, setFixedBehind: () => undefined },
  } as unknown as ModeContext;
}

beforeEach(async () => {
  vi.useFakeTimers();
  engine = new NullEngine();
  scene = new Scene(engine);
  hud.length = 0; callouts.length = 0; ended = null; weatherTicks.kit = 0; weatherTicks.fx = 0;
  for (const k of Object.keys(plays)) delete plays[k];
});
afterEach(() => {
  PenaltyMode.dispose?.();
  scene.dispose(); engine.dispose();
  vi.useRealTimers(); vi.restoreAllMocks(); setFeelUser(false);
});

const seeded = (s: number) => { let t = s >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
interface Tally { shots: number; crossed: number; inReach: number; stopped: number; through: number; thenGoal: number; savedOutOfReach: number; goals: number }

/** One breakaway a seed: he runs at the keeper for a while, points the stick somewhere and strikes (or flicks, when he is close). */
async function breakaways(knob: 0 | 1, fps: number, seeds: number): Promise<Tally> {
  setFeelUser(true); setFeelSession(null); setFeelOverride('soccer.keeperFullPath', knob);
  const out: Tally = { shots: 0, crossed: 0, inReach: 0, stopped: 0, through: 0, thenGoal: 0, savedOutOfReach: 0, goals: 0 };
  const steps: { z0: number; x: number; y: number; z: number }[] = [];
  const real = SoccerBall.prototype.step;
  const step = vi.spyOn(SoccerBall.prototype, 'step').mockImplementation(function (this: SoccerBall, dt: number, g?: number) {
    const z0 = this.pos.z; real.call(this, dt, g); steps.push({ z0, x: this.pos.x, y: this.pos.y, z: this.pos.z });
  });
  const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  for (let seed = 1; seed <= seeds; seed++) {
    const rnd = seeded(seed * 7919);
    const rand = vi.spyOn(Math, 'random').mockImplementation(rnd);
    const ctx = fakeCtx();
    await PenaltyMode.load(ctx);
    const bodies = scene.transformNodes.filter((t) => t.name.startsWith('body_') && !t.isDisposed());
    const keeper = bodies.find((t) => t.name === 'body_10.4')!;
    const pick = seeded(seed * 104729);
    const wait = 0.3 + pick() * 2.2, aimX = [-0.9, 0, 0.9][Math.floor(pick() * 3)], aimY = pick() < 0.4 ? -1 : 0;
    PenaltyMode.onInput!(ctx, { t: 'stick', side: 'L', x: (pick() - 0.5) * 0.6, y: -1 });
    info.mockClear();
    let shot: ShotKind | null = null, high = false, met = false, wentThrough = false;
    for (let f = 0; f < fps * 8; f++) {
      if (!shot && f === Math.round(wait * fps)) { PenaltyMode.onInput!(ctx, { t: 'stick', side: 'L', x: aimX, y: aimY }); PenaltyMode.onInput!(ctx, press('A')); }
      if (!shot) {
        const l = info.mock.calls.map((c) => /^\[BREAK\] (strike|rainbow|curler|overdrive) power/.exec(String(c[0]))?.[1]).find(Boolean);
        if (l) { shot = l as ShotKind; high = aimY < -0.5 || shot === 'rainbow'; out.shots++; }
      }
      const kx0 = keeper.position.x; steps.length = 0;
      const said = info.mock.calls.length;
      PenaltyMode.update!(ctx, 1 / fps); vi.advanceTimersByTime(1000 / fps);
      const lines = info.mock.calls.slice(said).map((c) => String(c[0]));
      const kz = keeper.position.z, kx1 = keeper.position.x, n = 240 / fps;
      const at = shot && !met && kz < 10.1 ? steps.findIndex((s) => s.z0 < kz && s.z >= kz) : -1;
      const stopped = lines.some((l) => l.startsWith('[BREAK] parry-kick') || l.startsWith('[BREAK] judge saved'));
      if (at >= 0) {
        met = true; out.crossed++;
        // where his dive has him as the ball crosses: a frame cut short by the save already ends there
        const kx = steps.length < n ? kx1 : kx0 + (kx1 - kx0) * ((at + 1) / n);
        const nearPost = Math.abs(Math.abs(kx) - GOAL.halfW) <= KEEPER.vaultNearPost;
        const inReach = Math.abs(steps[at].x - kx) <= reachFor(0.9 + 0.35, { high, kind: shot! }, nearPost) && steps[at].y <= (high && nearPost ? 2.6 : 2.0);
        if (inReach) { out.inReach++; if (stopped) out.stopped++; else { out.through++; wentThrough = true; } } else if (stopped) out.savedOutOfReach++;
        if (stopped) break;
      }
      const judged = lines.find((l) => l.startsWith('[BREAK] judge'));
      if (judged) { if (/judge goal/.test(judged)) { out.goals++; if (wentThrough) out.thenGoal++; } break; }
      if (lines.some((l) => /slide-tackled|rebound live/.test(l))) break;
    }
    PenaltyMode.dispose?.(); rand.mockRestore();
    for (const b of bodies) b.dispose();
  }
  step.mockRestore(); info.mockRestore();
  return out;
}

describe('penalty: the keeper off his line saves what crosses his hands', () => {
  const N = Number(process.env.KEEPER_SEEDS ?? 240);
  for (const fps of [60, 30]) it(`at ${fps} frames a second every shot that crosses him inside his reach is stopped, and none outside it`, async () => {
    const was = await breakaways(0, fps, N), now = await breakaways(1, fps, N);
    if (process.env.KEEPER_SEEDS) process.stdout.write(`KEEPER ${fps} fps ${JSON.stringify({ was, now })}\n`);
    expect(now.inReach).toBeGreaterThan(N / 6);
    expect([now.through, now.savedOutOfReach]).toEqual([0, 0]);
    expect(now.stopped).toBe(now.inReach);
    // the old way, kept behind the knob at 0: most of them went through him
    expect(was.shots).toBe(now.shots);
    expect(was.through).toBeGreaterThan(was.stopped);
  }, 120000);
  it('is behind its knob, beside its constant', () => {
    expect([0, 1]).toContain(KEEPER_FULL_PATH);
  });
});
