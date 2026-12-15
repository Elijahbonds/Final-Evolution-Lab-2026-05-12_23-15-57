// finish-p9 (docs/NEXUS-STUDIO.md §15): EDIT WHILE PLAYING, headless. The live tiebreak (TennisMode.ts TennisTiebreakMode — the mode
// /play/tennis?variant=tiebreak plays) runs on a NullEngine from the Studio's IN-MEMORY venue (runtime.ts setStudioLiveVenue), and
// 20 edits swap into the running round: the lamp's new colour is on its head the very next frame, the rally is bit-identical to a
// round nobody edited (every HUD line, every frame's ball and hero position), and the scene ends with exactly the objects it would
// have had without the edits. Mocks as publishedFairnessNet.test.ts (bodies, sound, the venue mesh, the mode's own weather); the
// Studio layers run for real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Color3, FreeCamera, NullEngine, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { ModeContext } from '../babylon/core/ModeHarness';

vi.mock('./published/index', () => ({ PUBLISHED_VENUE_FILES: [] }));
vi.mock('../babylon/visual/VenueKit', () => ({ VenueKit: { paint: (scene: Scene, name: string) => new StandardMaterial(name, scene) } }));
vi.mock('../babylon/core/CharacterLibrary', () => ({
  CharacterLibrary: {
    spawn: async (scene: Scene, _url: string, o: { position: Vector3; yawRad?: number }) => {
      const root = new TransformNode('body', scene);
      root.position.copyFrom(o.position); root.rotation.set(0, o.yawRad ?? 0, 0);
      return { root, animator: {}, skeleton: {}, dispose: () => root.dispose() };
    },
  },
}));
vi.mock('../babylon/anim/importSanitizer', async (orig) => ({ ...(await orig<typeof import('../babylon/anim/importSanitizer')>()), neverBindPose: () => undefined }));
vi.mock('../babylon/anim/clipRegistry', async (orig) => ({ ...(await orig<typeof import('../babylon/anim/clipRegistry')>()), installSafePlay: () => undefined }));
vi.mock('../babylon/anim/netTree', async (orig) => ({
  ...(await orig<typeof import('../babylon/anim/netTree')>()),
  NetAnimTree: class { onSettle: unknown = null; update(): void {} clearBeat(): void {} },
}));
vi.mock('../babylon/visual/meshyProps', () => ({ ballKindFor: () => null, dressBall: async () => undefined, spawnMeshyProp: async () => null }));
vi.mock('../babylon/core/NexusVenue', () => ({ mountVenue: () => null }));
vi.mock('../babylon/visual/EffectsKit', () => ({ EffectsKit: { ballTrail: () => ({ start: () => undefined, stop: () => undefined, isStarted: () => false, dispose: () => undefined }), burst: () => undefined } }));
vi.mock('../babylon/visual/Onlookers', () => ({ Onlookers: class { update(): void {} cheer(): void {} dispose(): void {} } }));
vi.mock('../babylon/visual/AimArrow', () => ({ mountRing: () => ({ show: () => undefined, set: () => undefined, dispose: () => undefined }) }));
vi.mock('../babylon/premium/WeatherFx', () => ({ mountWeatherFx: () => ({ update: () => undefined, dispose: () => undefined }) }));
vi.mock('../babylon/nexus/weather', () => ({ readWeather: () => null }));
vi.mock('../babylon/core/WeatherKit', async (orig) => ({
  ...(await orig<typeof import('../babylon/core/WeatherKit')>()),
  WeatherKit: class {
    static fromPick() { return new this(); }
    update(): void {} describe() { return 'CLEAR'; } flightWind() { return { x: 0, z: 0 }; } drift() { return { x: 0, z: 0 }; }
  },
}));
vi.mock('../babylon/core/FrameGuard', () => ({ assertSpawned: () => undefined }));
vi.mock('../babylon/anim/PostureLayer', () => ({ mountPostureLayer: () => ({ dispose: () => undefined }) }));
vi.mock('../babylon/audio/SoundKit', () => ({ SoundKit: { play: () => undefined, unlock: () => undefined, startAmbient: () => undefined, stopAmbient: () => undefined } }));
vi.mock('../babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { TennisTiebreakMode } from '../babylon/modes/TennisMode';
import { exportVenue, type StudioVenueExport } from './exportVenue';
import { resetStudioVenueCache, setStudioLiveVenue, studioLiveVenue, studioPickFor, swapStudioLive, fixtureHeadName } from './runtime';
import { livePlan } from './playHere';
import { StudioPlaySession } from './playSession';
import { pointWonGraph } from './scripts';
import { everyKindVenue, placed } from '@/tests/helpers/nexusStudio';
import { installOffscreenShim } from '@/tests/helpers/canvasShim';

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** The venue the Studio has open: the every-kind venue (floods, a lamp, a stand, a mark, a scan, rain) with a point-won script. */
function openVenue(): StudioVenueExport {
  const v = everyKindVenue();
  v.objects.push(placed('decal:foot', [-3, 0, 8]));
  return exportVenue(v, null, [{ id: 'sc1', name: 'Cheer', enabled: true, ...pointWonGraph() } as never]);
}
/** The 20 edits, in turn: the lamp's colour (red, green, …) on every other one, and between them each other layer in turn. Even
 *  count: the venue ends as it began. */
function editsFrom(start: StudioVenueExport): StudioVenueExport[] {
  const out: StudioVenueExport[] = [];
  let cur = start;
  const lampIdx = start.fixtures.findIndex((f) => f.role === 'lamp');
  const layerEdits: Array<(e: StudioVenueExport) => void> = [
    (e) => { e.decals = e.decals.slice(0, 1); }, (e) => { e.decals = start.decals.map((d) => ({ ...d })); },
    (e) => { e.weather = 'natural'; }, (e) => { e.weather = start.weather; },
    (e) => { e.crowd = null; }, (e) => { e.crowd = structuredClone(start.crowd); },
    (e) => { e.scripts = []; }, (e) => { e.scripts = structuredClone(start.scripts); },
    (e) => { e.meshy = []; }, (e) => { e.meshy = structuredClone(start.meshy); },
  ];
  for (let i = 0; i < 20; i++) {
    const n = structuredClone(cur);
    if (i % 2 === 0) n.fixtures[lampIdx].color = i % 4 === 0 ? '#ff2020' : '#20ff40';
    else { n.fixtures[lampIdx].color = start.fixtures[lampIdx].color; layerEdits[(i - 1) / 2](n); }
    out.push(n); cur = n;
  }
  return out;
}

interface Trace { hud: string[]; frames: number[][]; counts: { before: Record<string, number>; after: Record<string, number>; studioBefore: Record<string, number>; studioAfter: Record<string, number> } | null; lampSeen: Array<{ want: string; got: string }>; swaps: number }

const tally = (scene: Scene, only?: RegExp): Record<string, number> => {
  const n = (xs: Array<{ name: string }>) => (only ? xs.filter((x) => only.test(x.name)).length : xs.length);
  return { meshes: n(scene.meshes), materials: n(scene.materials), textures: n(scene.textures), transformNodes: n(scene.transformNodes), lights: n(scene.lights), particleSystems: n(scene.particleSystems as unknown as Array<{ name: string }>) };
};

async function round(o: { edit: boolean }): Promise<Trace> {
  vi.stubGlobal('window', { location: { search: '', pathname: '/studio' }, addEventListener: () => undefined, removeEventListener: () => undefined, localStorage: { getItem: () => null, setItem: () => undefined }, matchMedia: () => ({ matches: false }) });
  resetStudioVenueCache();
  const modeRnd = seeded(20261215), otherRnd = seeded(7);
  vi.spyOn(Math, 'random').mockImplementation(() => ((new Error().stack ?? '').includes('/lib/babylon/modes/') ? modeRnd() : otherRnd()));
  const open = openVenue();
  expect(setStudioLiveVenue(open, '/studio')).toBe(true);
  expect(studioPickFor('tiebreak')).toMatchObject({ source: 'studio', competitive: false });
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: 'tiebreak', felTier: 'low' };
  const camera = new FreeCamera('play_cam', new Vector3(0, 4, 16), scene);
  const hud: string[] = [];
  let modeHud: Record<string, unknown> = {};
  let end: unknown[] | null = null;
  const ctx = {
    scene, camera,
    setHud: (h: Record<string, unknown>) => {
      const rest = Object.fromEntries(Object.entries(h).filter(([k]) => !k.startsWith('studio')));
      if (Object.keys(rest).length) { hud.push(JSON.stringify(rest)); modeHud = { ...modeHud, ...rest }; }
    },
    end: (...a: unknown[]) => { end = a; },
    heroRef: { current: null }, objectiveRef: { current: null },
    lights: { tier: 'low' },
    feel: { impact: () => undefined },
    momentum: { report: () => undefined },
    juice: { hitStop: () => undefined, shake: () => undefined, flash: () => undefined, scorePop: () => undefined, callout: () => undefined, impact: () => undefined },
    camDirector: { snapTo: () => undefined, update: () => undefined, rightFlat: () => new Vector3(1, 0, 0), inIntro: false },
  } as unknown as ModeContext;
  const M = TennisTiebreakMode;
  await M.load(ctx);
  const edits = editsFrom(open);
  const lampId = open.fixtures.find((f) => f.role === 'lamp')!.id;
  const lampHead = () => scene.getMeshByName(fixtureHeadName('lamp', lampId));
  expect(lampHead()).toBeTruthy();
  const frames: number[][] = [];
  const ball = () => scene.getMeshByName('ball');
  const FIRST = 600, EVERY = 60, FRAMES = FIRST + EVERY * 21;
  let counts: Trace['counts'] = null;
  let before: Record<string, number> = {}, studioBefore: Record<string, number> = {};
  const lampSeen: Trace['lampSeen'] = [];
  let swaps = 0;
  let prev = open;
  for (let f = 0; f < FRAMES && !end; f++) {
    if (f % 90 === 0) M.onInput?.(ctx, { t: 'stick', side: 'L', x: Math.sin(f / 300), y: 0 } as never);
    if (f % 37 === 0) M.onInput?.(ctx, { t: 'trigger', side: 'R', value: 1 } as never);
    if (f % 37 === 3) M.onInput?.(ctx, { t: 'trigger', side: 'R', value: 0 } as never);
    if (f === FIRST) { before = tally(scene); studioBefore = tally(scene, /^studio_/); }
    const k = (f - FIRST) / EVERY;
    if (o.edit && f >= FIRST && Number.isInteger(k) && k < edits.length) {
      const next = edits[k];
      const plan = livePlan(prev, next);
      expect(plan.restart, `edit ${k}`).toBeNull();
      expect(swapStudioLive(next, plan.swap), `edit ${k}`).toBe(true);
      swaps++;
      prev = next;
    }
    M.update(ctx, 1 / 60);
    scene.render();
    if (o.edit && f >= FIRST && Number.isInteger(k) && k < edits.length) {
      // the frame after the release: the lamp's head shows the venue's colour now
      const want = edits[k].fixtures.find((x) => x.id === lampId)!.color;
      const m = lampHead()?.material as StandardMaterial | null;
      lampSeen.push({ want: Color3.FromHexString(want).toHexString(), got: m ? m.emissiveColor.toHexString() : 'none' });
    }
    const b = ball(), h = ctx.heroRef.current as TransformNode | null;
    frames.push([b?.position.x ?? NaN, b?.position.y ?? NaN, b?.position.z ?? NaN, h?.position.x ?? NaN, h?.position.z ?? NaN, Number(modeHud.score ?? -1), Number(modeHud.foeScore ?? -1)]);
  }
  counts = { before, after: tally(scene), studioBefore, studioAfter: tally(scene, /^studio_/) };
  M.dispose?.();
  scene.dispose(); engine.dispose();
  setStudioLiveVenue(null);
  return { hud, frames, counts, lampSeen, swaps };
}

beforeEach(() => {
  installOffscreenShim();
  vi.useFakeTimers();
  vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 15, 12));
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); resetStudioVenueCache(); setStudioLiveVenue(null); });

describe('the in-memory source', () => {
  it('only /studio can set it; a competitive page never reads it; null takes it back', () => {
    vi.stubGlobal('window', { location: { search: '', pathname: '/play/tennis' }, localStorage: { getItem: () => null, setItem: () => undefined } });
    const exp = openVenue();
    expect(setStudioLiveVenue(exp, '/play/tennis')).toBe(false);
    expect(setStudioLiveVenue(exp)).toBe(false);   // the page's own path
    expect(studioLiveVenue()).toBeNull();
    expect(setStudioLiveVenue(exp, '/studio')).toBe(true);
    expect(studioPickFor('tiebreak', { search: '' })).toMatchObject({ source: 'studio' });
    expect(studioPickFor('tiebreak', { search: '?arena=m1' })?.source).not.toBe('studio');
    expect(studioPickFor('tiebreak', { competitive: true, search: '' })?.source).not.toBe('studio');
    expect(studioPickFor('football', { search: '' })?.source).not.toBe('studio');   // made for Tiebreak
    expect(swapStudioLive(exp, ['fixtures'])).toBe(false);   // no round is running it
    expect(setStudioLiveVenue(null, '/play/tennis')).toBe(true);
    expect(studioLiveVenue()).toBeNull();
  });
});

describe('edit while playing: the live tiebreak takes 20 edits and plays on', () => {
  it('the lamp shows its new colour on the next frame, the rally is the unedited rally, and nothing leaks', async () => {
    const control = await round({ edit: false });
    const edited = await round({ edit: true });
    expect(edited.swaps).toBe(20);
    // 1. the next frame after each lamp edit draws the lamp's new colour
    expect(edited.lampSeen.length).toBe(20);
    for (const s of edited.lampSeen) expect(s.got).toBe(s.want);
    expect(new Set(edited.lampSeen.map((s) => s.got)).size).toBeGreaterThanOrEqual(3);
    // 2. the rally goes on: the same match, frame for frame (ball, hero, score) and HUD line for HUD line
    expect(control.frames.length).toBeGreaterThan(1800);
    expect(edited.frames.length).toBe(control.frames.length);
    expect(edited.hud).toEqual(control.hud);
    for (let f = 0; f < control.frames.length; f++) {
      for (let k = 0; k < control.frames[f].length; k++) if (!Object.is(control.frames[f][k], edited.frames[f][k])) expect.fail(`frame ${f} value ${k}: ${control.frames[f][k]} vs ${edited.frames[f][k]}`);
    }
    // the ball crossed the net during the edits (a rally, not a dead ball): count crossings inside the edit window
    let crossings = 0;
    for (let f = 601; f < edited.frames.length; f++) if (Math.sign(edited.frames[f][2]) !== Math.sign(edited.frames[f - 1][2]) && edited.frames[f][2] !== 0) crossings++;
    expect(crossings).toBeGreaterThan(4);
    process.stdout.write(`[finish-p9] frames ${edited.frames.length}, swaps ${edited.swaps}, net crossings in the edit window ${crossings}, lamp colours seen ${new Set(edited.lampSeen.map((s) => s.got)).size}, counts ${JSON.stringify(edited.counts)}\n`);
    // 3. no leak: the Studio's own objects come back to their count, and the whole scene matches the round nobody edited
    expect(edited.counts!.studioAfter).toEqual(edited.counts!.studioBefore);
    expect(edited.counts!.after).toEqual(control.counts!.after);
  }, 240_000);
});

describe('the play session: a restart says why; a swap does not restart', () => {
  it('a mood change stops the round and asks for a new one, with the line the Studio shows', () => {
    const said: string[] = [];
    let stopped = 0;
    const s = new StudioPlaySession({ onRestart: (why, text) => said.push(`${why}: ${text}`) });
    const open = openVenue();
    Object.assign(s as unknown as Record<string, unknown>, { exp: open, stopRun: () => { stopped++; } });
    const rt = { swapStudioLive: vi.fn(() => true), setStudioLiveVenue: vi.fn(() => true) };
    const lamp = structuredClone(open); lamp.fixtures[1].color = '#123456';
    expect(s.editNow(lamp, rt)).toMatchObject({ swap: ['fixtures'], restart: null });
    expect(rt.swapStudioLive).toHaveBeenCalledWith(lamp, ['fixtures']);
    expect(stopped).toBe(0);
    const mood = structuredClone(lamp); mood.mood = mood.mood === 'nightGame' ? 'goldenHour' : 'nightGame';
    expect(s.editNow(mood, rt)).toMatchObject({ restart: 'mood' });
    expect(stopped).toBe(1);
    expect(rt.setStudioLiveVenue).toHaveBeenCalledWith(mood);
    expect(said).toEqual(['mood: New mood: the round restarted, because the light is built when a round starts.']);
    expect(s.stats).toMatchObject({ swaps: 1, restarts: 1, phase: 'stopped' });
  });
});
