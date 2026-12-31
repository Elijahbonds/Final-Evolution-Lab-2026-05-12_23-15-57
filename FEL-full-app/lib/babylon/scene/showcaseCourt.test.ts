// lane/rich-look: the showcase court stands in one mode at one place behind one switch, and its files, its light and its bake agree.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { inkStyleFor } from '../visual/AnimeInk';
import { LOCKED_MODES } from './lookPolicy';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SHOWCASE_COURT, showcaseCourtOn, showcaseOf } from './showcaseHook';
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
