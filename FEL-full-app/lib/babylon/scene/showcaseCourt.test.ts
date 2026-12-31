// lane/rich-look: the showcase court stands in one mode at one place behind one switch, and its files, its light and its bake agree.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { inkStyleFor } from '../visual/AnimeInk';
import { DUNK_CONTESTS, isKeptMode, LOCKED_MODES } from './lookPolicy';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SHOWCASE_COURT, SHOWCASE_VENICE, SHOWCASE_VENICE_MODES, showcaseCourtOn, showcaseMode, showcaseNoInk, showcaseOf } from './showcaseHook';
import { threePointEvening } from '../court/mount/hoopsDusk';
import { fpsLevel, HEAVY_LEVELS, SLOW_MS, SLOW_S, startLevel, WAIT_S, type HeavyState } from './showcaseLevel';
import { dropCasters, SHOWCASE_LMAX, SHOWCASE_PHONE_N, SHOWCASE_PHONE_R, SHOWCASE_SKINS, SHOWCASE_SUN, showcaseFiles, showcaseMeshName } from './showcaseCourt';

const APP = path.resolve(__dirname, '../../..'), DIR = path.join(APP, 'public/art/showcase');
const bake = readFileSync(path.join(APP, 'scripts/art/showcase-court/build.py'), 'utf8');

describe('art.showcaseCourt', () => {
  it('ships on, and only 1v1 at Venice takes it', () => {
    expect(SHOWCASE_COURT).toBe(1); expect(FEEL_KNOB_BY_ID.get('art.showcaseCourt')!.def).toBe(1);   // the owner, 2026-12-30: "Yes, whole game"
    expect(showcaseCourtOn('onevone', 'venice', 1, false)).toBe(true); expect(showcaseCourtOn('onevone', undefined, 1, false)).toBe(true);
    expect(showcaseCourtOn('onevone', 'venice', 0, false)).toBe(false); expect(showcaseCourtOn('onevone', 'venice', 1, true)).toBe(false);
    expect(showcaseCourtOn('onevone', 'rooftop', 1, false)).toBe(false);
    for (const id of ['threevthree', 'threepoint', 'dunk', 'dunkduel', 'karate', 'karate-vs', 'physics_arena', 'physics_arena_duel', ...LOCKED_MODES, null, undefined]) expect(showcaseCourtOn(id, 'venice', 1, false), String(id)).toBe(false);
  });
  it('off, the outline and the rig are as before', () => {
    expect(inkStyleFor('onevone', '')).toBe('off');
    vi.stubGlobal('window', { location: { search: '', href: 'https://fel.test/play', pathname: '/play' }, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, addEventListener: () => {}, removeEventListener: () => {} });
    try { setFeelUser(true); setFeelSession(null); expect(setFeelOverride('art.showcaseCourt', 0)).toBe(0); expect(inkStyleFor('onevone', '')).toBe('distance'); expect(showcaseCourtOn('onevone', 'venice')).toBe(false); } finally { resetFeelForTests(); vi.unstubAllGlobals(); }
    expect(showcaseOf({ metadata: {} } as never)).toBeNull(); expect(showcaseOf({} as never)).toBeNull();
  });
});

// lane/rich-venice: the same court in 3v3 and 3-Point, behind its own switch
describe('art.showcaseVenice', () => {
  const src = (f: string): string => readFileSync(path.join(APP, 'lib/babylon', f), 'utf8');
  const KEPT = [...LOCKED_MODES, ...DUNK_CONTESTS, 'karate', 'dunk', 'dunkduel', 'physics_arena', 'physics_arena_3v3', 'physics_arena_3pt', 'physics_arena_soccer', 'physics_arena_soccer_3v3'];
  it('ships off, and at 0 only 1v1 has the court', () => {
    expect(SHOWCASE_VENICE).toBe(0); expect(FEEL_KNOB_BY_ID.get('art.showcaseVenice')!.def).toBe(0);
    for (const id of SHOWCASE_VENICE_MODES) { expect(showcaseCourtOn(id, 'venice', 1, false, 0)).toBe(false); expect(showcaseNoInk(id)).toBe(false); expect(inkStyleFor(id, '')).toBe('distance'); }
  });
  it('on, 3v3 and 3-Point take it at Venice alone; 1v1 does not notice; the court\'s own switch and the legacy look still rule', () => {
    expect([...SHOWCASE_VENICE_MODES].sort()).toEqual(['threepoint', 'threevthree']);
    for (const id of SHOWCASE_VENICE_MODES) {
      expect(showcaseCourtOn(id, 'venice', 1, false, 1)).toBe(true); expect(showcaseCourtOn(id, undefined, 1, false, 1)).toBe(true);
      expect(showcaseCourtOn(id, 'rooftop', 1, false, 1)).toBe(false); expect(showcaseCourtOn(id, 'venice', 0, false, 1)).toBe(false); expect(showcaseCourtOn(id, 'venice', 1, true, 1)).toBe(false);
    }
    for (const v of [0, 1]) for (const loc of ['venice', undefined, 'rooftop']) for (const on of [0, 1]) for (const old of [false, true]) expect(showcaseCourtOn('onevone', loc, on, old, v)).toBe(on === 1 && !old && loc !== 'rooftop');
  });
  it('the locked games never reach it, at any value of either switch', () => {
    for (const id of KEPT) { expect(isKeptMode(id), id).toBe(true); expect(SHOWCASE_VENICE_MODES.has(id), id).toBe(false); for (const v of [0, 0.5, 1, 9]) { expect(showcaseMode(id, v), id).toBe(false); for (const c of [0, 1, 9]) for (const loc of ['venice', undefined]) expect(showcaseCourtOn(id, loc, c, false, v), id).toBe(false); } }
    // and the venue asks only on the two specs the open games stand on: the dunk games' spec is not one of them, and neither locked mode's file knows the court
    expect(src('core/NexusVenue.ts')).toContain("const showcase = (modeId === 'basketball_h2h' || modeId === 'basketball_3v3') && !options.arena && !options.look && !location && showcaseWanted(ctx.scene, options.location);");
    for (const f of ['modes/DunkMode.ts', 'modes/DunkDuelMode.ts', 'modes/KarateEndlessMode.ts', 'modes/PhysicsArenaMode.ts', 'modes/PhysicsArena3v3Mode.ts', 'modes/PhysicsArena3ptMode.ts']) { expect(src(f), f).not.toMatch(/showcase|threePointEvening/i); expect(src(f), f).not.toMatch(/mountVenue\(ctx, 'basketball_(?:h2h|3v3)'/); }
  });
  it('its painted lines are today\'s: the key, the arc, the corners and the circles stand where the game\'s own painter puts them, round the same rim', () => {
    const paint = readFileSync(path.join(APP, 'scripts/art/showcase-court/textures.py'), 'utf8'), now = src('visual/CourtSurface.ts');
    expect(now).toContain('const KEY_W = 4.9, KEY_D = 5.8, RIM_FROM_BASE = 1.575'); expect(paint).toContain('KW, KD, RB = 4.9, 5.8, 1.575');
    expect(now).toContain('const R = 6.75, CORNER_X = HALF_W - 0.9;'); expect(paint).toContain('Rr, CX = 6.75, HW - .9;');
    // both on the same rectangle: x -8..8, z -2.1..23.9
    expect(bake).toContain("quad('court', (-8, .02, 23.9), (8, .02, 23.9), (8, .02, -2.1), (-8, .02, -2.1)"); const walk = src('nexus/veniceBoardwalk.ts');
    expect(walk).toContain('const SCAN_N = -2.1 + scanShiftZ, SCAN_S = 23.9 + scanShiftZ'); expect(walk).toContain('mountStreetCourt(scene, holder, [-COURT.hx, COURT.hx], [SCAN_N, SCAN_S], 0.02,');
    for (const f of ['modes/ThreeVThreeMode.ts', 'modes/ThreePointMode.ts']) expect(src(f), f).toContain('export const RIM = new Vector3(0, RIM_HEIGHT_M, -0.6);');
  });
  it('the evening of a 3-Point run only ever goes forward, and practice has none', () => {
    expect(threePointEvening('practice', 0.8, 0.2)).toBe(0); expect(threePointEvening('qualifying', 0, 1)).toBe(0); expect(threePointEvening('qualifying', 1, 0)).toBeCloseTo(0.6); expect(threePointEvening('final', 0, 1)).toBeCloseTo(0.6); expect(threePointEvening('final', 0.2, 0)).toBe(1);
  });
});

describe('the other Venice courts: what 1v1 never gets', () => {
  const src = readFileSync(path.join(__dirname, 'showcaseCourt.ts'), 'utf8');
  it('the clear water, the shorter rail and the deeper evening pink are asked for by game, so 1v1 keeps the court the owner approved', () => {
    expect(src).toMatch(/const ones = sceneModeId\(scene\) === SHOWCASE_MODE;/);
    expect(src.match(/SHOWCASE_OPEN_SEA/g)).toHaveLength(2); expect(src).toMatch(/if \(name === 'sea' && !ones\) \{[^}]*SHOWCASE_OPEN_SEA/);
    expect(src.match(/SHOWCASE_HIGH_DUSK/g)).toHaveLength(3); expect(src).toMatch(/const high = sceneModeId\(scene\) === 'threepoint', dim = high \? SHOWCASE_HIGH_DUSK\.sky : V\.duskSky/);
  });
  it('the sky never shares a shader with a hidden dome (3-Point on a phone drew none of it)', () => { expect(src).toMatch(/mat\.transparencyMode = Material\.MATERIAL_OPAQUE;/); });
});

describe('the set', () => {
  it('leaves every live shadow map it was put on under the file\'s own names', () => {
    const list = ['leaves', 'planks', 'hero'].map((name) => ({ name })), gen = { getShadowMap: () => ({ renderList: list }), removeShadowCaster: (m: { name: string }) => list.splice(list.indexOf(m), 1) };
    expect(dropCasters(list.slice(0, 2) as never, [{ getShadowGenerators: () => new Map([[null, gen]]) }, { getShadowGenerators: () => null }])).toBe(2); expect(list.map((m) => m.name)).toEqual(['hero']);
  });
  it('never casts a live shadow (the bake holds it), keeps the court\'s name, and keeps the moving net off the painted steel', () => {
    for (const n of Object.keys(SHOWCASE_SKINS)) expect(showcaseMeshName(n)).toMatch(/^vb_/);
    expect(showcaseMeshName('court')).toBe('vb_court_paint'); expect(showcaseMeshName('paint')).toMatch(/ring/); expect(showcaseMeshName('pane')).toMatch(/(?:^|[^a-z])ring(?:[^a-z]|$)/); expect(showcaseMeshName('net')).not.toMatch(/ball|shadow|ring/);
  });
  it('is lit by the sun it was baked under', () => {
    const m = /^SUN = np\.array\(\[([^\]]+)\]\)/m.exec(bake)!; expect(m[1].split(',').map(Number)).toEqual([...SHOWCASE_SUN]);
    expect(Number(/^LMAX = ([\d.]+)/m.exec(bake)![1])).toBe(SHOWCASE_LMAX);
  });
  for (const tier of ['desktop', 'mobile'] as const) it(`has every file it asks for, and no other (${tier})`, () => {
    const dir = path.join(DIR, tier === 'mobile' ? 'phone' : 'desk'), want = showcaseFiles(tier).sort();
    expect(readdirSync(dir).sort()).toEqual(want);
  });
  it('downloads at most 3 MB more on a phone and 12 MB more on a computer', () => {
    const sum = (d: string): number => readdirSync(path.join(DIR, d)).reduce((a, f) => a + statSync(path.join(DIR, d, f)).size, 0) / 1e6;
    expect(sum('phone')).toBeLessThan(5.5); expect(sum('desk')).toBeLessThan(15);   // before what it replaces is taken off (docs/RICH-LOOK.md has the net)
    expect(existsSync(path.join(DIR, 'CREDITS.md'))).toBe(true); expect(SHOWCASE_PHONE_N.size + SHOWCASE_PHONE_R.size).toBeGreaterThan(0);
  });
});

describe('the computer level', () => {
  const run = (ms: number, s: number, from = 2): number => { let st: HeavyState = { slow: 0, wait: WAIT_S }, l = from; for (let t = 0; t < s * 1000; t += ms) { const r = fpsLevel(st, l, ms); st = r.state; l = r.level; } return l; };
  it('stays up on a fast machine, and steps down one at a time on a slow one', () => {
    expect(run(16, 60)).toBe(2); expect(run(SLOW_MS + 10, WAIT_S + SLOW_S + 0.2)).toBe(1); expect(run(40, 60)).toBe(0); expect(run(40, 60, 0)).toBe(0);
    expect(HEAVY_LEVELS).toHaveLength(3);
  });
  it('only a strong graphics card starts with everything; a plain laptop starts, and stays, at the level that costs less than the court before', () => {
    expect(startLevel('high')).toBe(2); for (const t of ['desktop', 'mobile']) expect(startLevel(t)).toBe(0); expect(HEAVY_LEVELS[0]).toMatchObject({ shafts: false, mirror: false });
  });
  it('a few hitches do not take it down', () => { let st: HeavyState = { slow: 0, wait: 0 }, l = 2; for (let i = 0; i < 3000; i++) { const r = fpsLevel(st, l, i % 10 === 0 ? 40 : 16); st = r.state; l = r.level; } expect(l).toBe(2); });
});
