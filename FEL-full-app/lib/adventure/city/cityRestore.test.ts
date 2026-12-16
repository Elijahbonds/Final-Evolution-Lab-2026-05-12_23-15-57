// lane/city-c7 (2026-12-16): Lanternside phase 7 — drained → restored (docs/WORLD-LOCATIONS-SPEC.md §2.6, §5.6, §6 phase 7). The story
// table in step with the spec's place list; each place's life by env-restore's own rule (never forked), relit by your play under
// city.restore only; the switches' 0 = the C2 and C4a rule exactly; the grey grade per place, lifted by core places; the fountain dry
// until Chapter 1 is done, then light; the relit marks the city's own device save, never the Adventure save or a server.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lifeFromFlags, type StoryProgressView } from '@/lib/worldLife/level';
import { CITY_DISTRICTS } from './cityLayout';
import { CITY_DOORS, DOORS_ALL, type DoorsOn } from './cityDoors';
import { ARTS_CARDS } from './cityArtsLinks';
import { cityDoorsLive } from './cityLife';
import { farGeometry } from './cityView';
import {
  CH01_DONE, CH02_DONE, CITY_RELIT_KEY, CITY_RESTORE, PLAY_RELIGHTS_LINE, STORMSIDE_IDS, STORY_PLACES, isStoryPlace, markRelit, readRelit,
  relightFromCityHref, relitChapterLine, relitFlag, type StoreLike,
} from './cityRestoreLinks';
import {
  CORE_CLEAR_M, CORE_FADE_M, DRAIN_FADE_M, cityDrainSources, cityLifeSpec, cityLifePreview, coreSpots, drainAt, fountainState, placeDrained,
  placeLife, restoreDrawn, restoreRule, type RestoreRule,
} from './cityRestore';
import { fountainLightGeometry } from './cityRestoreView';
import { cityStormDoors } from './cityStormside';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; district: string; unlock: string }>;
const memStore = (init: Record<string, string> = {}): StoreLike & { m: Record<string, string> } => {
  const m = { ...init };
  return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
};
const story = (flags: Record<string, unknown>, chapterId: string | null = 'ch01'): StoryProgressView => ({ chapterId, beatId: null, flags });
const rule = (o: Partial<RestoreRule>): RestoreRule => ({ restore: false, lifeOn: false, preview: null, story: null, relit: new Set(), ...o });
const MID_CH1 = story({});   // a story in Chapter 1, nothing finished

describe('the story table, in step with the spec (§2.6)', () => {
  it('every place of the city\'s districts with a story gate is in the table, relit by its own flag; nothing else is', () => {
    const city = new Set(CITY_DISTRICTS.map((d) => d.id));
    const gated = JSON_PLACES.filter((p) => p.unlock.startsWith('story:') && city.has(p.district));
    expect(Object.keys(STORY_PLACES).sort()).toEqual(gated.map((p) => p.id).sort());
    for (const p of gated) expect(STORY_PLACES[p.id].flags, p.id).toContain(p.unlock.slice('story:'.length));
    for (const id of STORMSIDE_IDS) expect(STORY_PLACES[id].flags, id).toContain(CH02_DONE);   // a finished chapter passed every beat
    expect(isStoryPlace('sts.home')).toBe(false);   // core
    expect(isStoryPlace('sts.gardengate')).toBe(false);   // core
  });

  it('the drained line is C2\'s and C4a\'s exactly ("Its lights come back with Chapter N")', () => {
    for (const d of CITY_DOORS.filter((q) => q.drained)) expect(relitChapterLine(d.id), d.id).toBe(d.drained);
    for (const c of ARTS_CARDS.filter((q) => q.drained)) expect(relitChapterLine(c.id), c.id).toBe(c.drained);
    expect(PLAY_RELIGHTS_LINE).not.toMatch(/[$€£]|\bad\b/);
  });
});

describe('a place\'s life (env-restore\'s rule, never forked)', () => {
  it('city.restore ships as measured; with it off, a place\'s life is the C2 and C4a rule: world.lifeOn and its flag', () => {
    expect([0, 1]).toContain(CITY_RESTORE);
    const s = MID_CH1;
    for (const id of Object.keys(STORY_PLACES)) {
      expect(placeLife(id, rule({ lifeOn: false, story: s })), id).toBe(1);   // world.lifeOn off (shipped): today
      const want = Math.max(...STORY_PLACES[id].flags.map((f) => lifeFromFlags([f], s)));
      expect(placeLife(id, rule({ lifeOn: true, story: s })), id).toBe(want);
      // relit marks are ignored with the switch off
      expect(placeLife(id, rule({ lifeOn: true, story: s, relit: new Set([id]) })), id).toBe(want);
    }
    expect(placeLife('sts.firstcourt', rule({ lifeOn: true, story: s }))).toBe(0);   // CONTROL: drained mid Chapter 1
  });

  it('a story never started is today\'s look; a set flag relights; core places are never drained', () => {
    expect(placeLife('sts.firstcourt', rule({ lifeOn: true, restore: true, story: null }))).toBe(1);
    expect(placeLife('sr.studio', rule({ lifeOn: true, restore: true, story: story({ [CH01_DONE]: true }, 'ch02') }))).toBe(1);
    expect(placeLife('sts.firstcourt', rule({ lifeOn: true, restore: true, story: story({ 'ch02.b04': true }, 'ch02') }))).toBe(1);
    expect(placeLife('sts.stoop', rule({ lifeOn: true, restore: true, story: story({ 'ch02.b04': true }, 'ch02') }))).toBe(0);
    for (const id of ['sts.home', 'sts.busstop', 'sts.gardengate', 'xr.mapstone', 'ven.court1', 'nx.hall']) {
      expect(placeLife(id, rule({ lifeOn: true, restore: true, story: MID_CH1 })), id).toBe(1);
    }
  });

  it('city.restore on: a place your play relit is alive; the preview sets every story place, whatever the switches', () => {
    expect(placeLife('sts.firstcourt', rule({ lifeOn: true, restore: true, story: MID_CH1, relit: new Set(['sts.firstcourt']) }))).toBe(1);
    expect(placeDrained('sts.schoolyard', rule({ lifeOn: true, restore: true, story: MID_CH1, relit: new Set(['sts.firstcourt']) }))).toBe(true);
    expect(placeLife('sts.firstcourt', rule({ preview: 0.25 }))).toBe(0.25);
    expect(placeLife('sts.home', rule({ preview: 0 }))).toBe(1);   // core, even in the preview
  });

  it('drawn only with city.restore AND world.lifeOn, or the preview', () => {
    expect(restoreDrawn(rule({}))).toBe(false);
    expect(restoreDrawn(rule({ restore: true }))).toBe(false);
    expect(restoreDrawn(rule({ lifeOn: true }))).toBe(false);
    expect(restoreDrawn(rule({ restore: true, lifeOn: true }))).toBe(true);
    expect(restoreDrawn(rule({ preview: 1 }))).toBe(true);
    expect(cityLifePreview('?city.life=0')).toBe(0);
    expect(cityLifePreview('?city.life=7')).toBe(1);
    expect(cityLifePreview('?other=1')).toBeNull();
    // in node (no window, no storage) the device's rule is today's
    const r = restoreRule(null, '');
    expect([r.restore, r.lifeOn, r.preview, r.relit.size]).toEqual([CITY_RESTORE === 1, false, null, 0]);
  });

  it('cityDoorsLive with the switches off is the city before: nothing drained, no fountain field, stormside untouched', () => {
    const o: DoorsOn = { ...DOORS_ALL, services: true, arts: true };
    expect(cityDoorsLive(o)).toEqual({ ...o, drained: false, artsDrained: [] });
    expect(cityDoorsLive({ ...o, stormside: true })).toEqual({ ...o, stormside: true, drained: false, artsDrained: [], stormDrained: [] });
  });
});

describe('the fountain (§2.6: it runs as light once Chapter 1 is done; the stone is core)', () => {
  it('today unless drawn; dry until Chapter 1 is done; then light', () => {
    expect(fountainState(rule({ story: MID_CH1 }))).toBe('today');
    expect(fountainState(rule({ restore: true, story: MID_CH1 }))).toBe('today');
    expect(fountainState(rule({ restore: true, lifeOn: true, story: MID_CH1 }))).toBe('dry');
    expect(fountainState(rule({ restore: true, lifeOn: true, story: story({ [CH01_DONE]: true }, 'ch02') }))).toBe('light');
    expect(fountainState(rule({ restore: true, lifeOn: true, story: null }))).toBe('light');   // never started: as alive as today
    expect(fountainState(rule({ preview: 0 }))).toBe('dry');
  });

  it('the far mesh: the same triangles in every state, only the water\'s colour changes; the light is a small mesh of its own', () => {
    const o: DoorsOn = { ...DOORS_ALL, services: true, arts: true };
    const today = farGeometry(o);
    for (const f of ['dry', 'light'] as const) {
      const g = farGeometry({ ...o, fountain: f });
      expect(g.idx.length, f).toBe(today.idx.length);
      expect(g.pos, f).toEqual(today.pos);
      expect(g.col, f).not.toEqual(today.col);
    }
    expect(farGeometry({ ...o, fountain: 'today' }).col).toEqual(today.col);
    expect(fountainLightGeometry().idx.length / 3).toBeLessThanOrEqual(64);
  });
});

describe('the grey grade per place', () => {
  const src = [{ id: 'a', x: 0, z: 0, r: 10, life: 0 }];
  it('full inside a drained place, fading to nothing DRAIN_FADE_M past it; nothing by a living one', () => {
    expect(drainAt(src, [], 0, 0)).toEqual({ level: 0, weight: 1, id: 'a' });
    expect(drainAt(src, [], 10 + DRAIN_FADE_M / 2, 0).weight).toBeCloseTo(0.5, 5);
    expect(drainAt(src, [], 10 + DRAIN_FADE_M + 1, 0)).toEqual({ level: 1, weight: 0, id: null });
    expect(drainAt([{ ...src[0], life: 1 }], [], 0, 0).weight).toBe(0);
  });
  it('lifted by a core place: none within CORE_CLEAR_M of its ring, all of it CORE_FADE_M further on', () => {
    expect(drainAt(src, [[0, 0]], 0, 0).weight).toBe(0);
    expect(drainAt(src, [[CORE_CLEAR_M + CORE_FADE_M / 2, 0]], 0, 0).weight).toBeCloseTo(0.5, 5);
    expect(drainAt(src, [[CORE_CLEAR_M + CORE_FADE_M + 1, 0]], 0, 0).weight).toBe(1);
  });
  it('the city\'s spec: Venice\'s level and weight away from drained places; none of Venice\'s people thinned unless coreByStory', () => {
    let at = { x: 0, z: 0 };
    const venice = { id: 'venice', level: () => 1, groups: [{ name: 'gulls', meshes: /gull/ }] as never, glows: /venice_lamp/ };
    const spec = cityLifeSpec(venice, { at: () => at, sources: src, cores: [] }, false);
    expect([spec.level(), spec.weight!()]).toEqual([0, 1]);
    at = { x: 500, z: 500 };
    expect([spec.level(), spec.weight!()]).toEqual([1, 1]);
    expect(spec.groups).toEqual([]);
    expect(cityLifeSpec(venice, { at: () => at, sources: src, cores: [] }, true).groups).toEqual(venice.groups);
  });
  it('the drained places: the gym door, the drained arts doors, Stormside\'s drained six; the core spots are no story place', () => {
    const o: DoorsOn = { ...DOORS_ALL, services: true, arts: true, stormside: true, drained: true, artsDrained: ['sr.studio'], stormDrained: ['sts.firstcourt', 'sts.fence'] };
    expect(cityDrainSources(o).map((s) => s.id).sort()).toEqual(['fh.lanterngym', 'sr.studio', 'sts.fence', 'sts.firstcourt']);
    expect(cityDrainSources({ ...o, drained: false, artsDrained: [], stormDrained: [] })).toEqual([]);
    const fc = cityDrainSources(o).find((s) => s.id === 'sts.firstcourt')!;
    expect(fc.r).toBeGreaterThan(8);   // the court's own ground
    const spots = [{ id: 'dark.sts.home', at: [1, 1] as const }, { id: 'sts.firstcourt', at: [2, 2] as const }, { id: 'dark.sr.radio', at: [3, 3] as const }];
    expect(coreSpots(spots)).toEqual([[1, 1]]);
    expect(cityStormDoors(o).filter((d) => d.isDrained).map((d) => d.id).sort()).toEqual(['sts.fence', 'sts.firstcourt']);
  });
});

describe('relit by play: the city\'s own device save', () => {
  it('a game\'s end screen relights the story place it was opened from, under city.restore only', () => {
    const s = memStore();
    expect(relightFromCityHref('/play/city?spot=sts.firstcourt', 5, s, false)).toBe(false);
    expect(s.m[CITY_RELIT_KEY]).toBeUndefined();
    expect(relightFromCityHref('/play/city?spot=sts.firstcourt', 5, s, true)).toBe(true);
    expect(JSON.parse(s.m[CITY_RELIT_KEY])).toEqual({ [relitFlag('sts.firstcourt')]: 5 });
    expect(relitFlag('sts.firstcourt')).toBe('city.r.sts.firstcourt');   // §5.6's name
    expect(relightFromCityHref('/play/city?spot=sts.firstcourt', 9, s, true)).toBe(false);   // once
    expect(relightFromCityHref('/play/city?spot=ven.court1', 9, s, true)).toBe(false);   // not a story place
    expect(relightFromCityHref('/play/city?spot=sts.home', 9, s, true)).toBe(false);   // core
    expect(relightFromCityHref(null, 9, s, true)).toBe(false);
    expect([...readRelit(s)]).toEqual(['sts.firstcourt']);
  });
  it('a broken or foreign mark relights nothing and is never thrown on', () => {
    expect(readRelit(memStore({ [CITY_RELIT_KEY]: '{not json' })).size).toBe(0);
    expect(readRelit(memStore({ [CITY_RELIT_KEY]: '[1]' })).size).toBe(0);
    expect([...readRelit(memStore({ [CITY_RELIT_KEY]: JSON.stringify({ 'city.r.nope': 1, 'city.r.sr.studio': 2, x: 3 }) }))]).toEqual(['sr.studio']);
    expect(readRelit(null).size).toBe(0);
    const s = memStore({ [CITY_RELIT_KEY]: '{bad' });
    expect(markRelit('sts.fence', 3, s, true)).toBe(true);
    expect(JSON.parse(s.m[CITY_RELIT_KEY])).toEqual({ 'city.r.sts.fence': 3 });
  });
  it('the end screen calls it; nothing here writes the Adventure save, a server or a table', () => {
    const ret = readFileSync('lib/adventure/city/cityReturn.ts', 'utf8');
    expect(ret).toMatch(/if \(href\) \{ clearCityReturn\(store\); relightFromCityHref\(href, now\); \}/);
    expect(readFileSync('components/games/end-screen/end-screen.tsx', 'utf8')).toMatch(/consumeCityReturnHref/);
    const links = readFileSync('lib/adventure/city/cityRestoreLinks.ts', 'utf8');
    expect(links).not.toMatch(/fetch\(|ADVENTURE_SAVE_KEY|writeAdventureSave|prisma|\/api\//);
    expect(links.match(/^import .*$/gm)).toEqual(["import { feel } from '@/lib/feel-panel/feel';"]);   // lean: the end screen's bundle
  });
});
