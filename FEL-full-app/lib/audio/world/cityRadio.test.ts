// quality pass 28 (audit Phase 16, world audio): the in-world radio, the model, and the one seam it has into the soundtrack.
// Pure and faked: nothing here is heard.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { stripComments } from '@/lib/testing/sourceScan';
import { DOORS_ALL, doorsOnList, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { cityStormDoors } from '@/lib/adventure/city/cityStormside';
import { cityArtsDoors, artsRoomDoors } from '@/lib/adventure/city/cityArts';
import { cityEdgesDoors, edgesRoomDoors } from '@/lib/adventure/city/cityEdges';
import { stormRoomDoors } from '@/lib/adventure/city/cityStormside';
import { cityErrands } from '@/lib/adventure/city/cityErrands';
import { SPOTS as VENICE_SPOTS } from '@/lib/adventure/venice/layout';
import { SoundtrackPlayer, WORLD_GAIN_MAX, type AudioLike } from '@/lib/soundtrack/player';
import { houseTracks } from '@/lib/soundtrack/house';
import { dbToGain, stageGain } from '@/lib/soundtrack/gain';
import {
  RADIO_DUCK_IN_PER_SEC, RADIO_DUCK_K, RADIO_DUCK_OUT_PER_SEC, RADIO_FALL_PER_SEC, RADIO_FAR_K, RADIO_RISE_PER_SEC, RADIO_SETS, RADIO_STATIONS,
  RadioLevel, planRadios, radioFalloff, radioTarget, stationById,
} from './cityRadio';
import { WORLD_VOLUME_MAX } from './worldSwitches';

const ON: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true };
type P = { id: string; ring: readonly [number, number] };
const CITY_SPOTS = [
  ...VENICE_SPOTS.map((s) => ({ id: s.id, at: s.at })),
  ...([...doorsOnList(ON), ...cityStormDoors(ON), ...cityArtsDoors(ON), ...cityEdgesDoors(ON)] as P[]).map((d) => ({ id: d.id, at: d.ring })),
  ...cityErrands(true, true).map((p) => ({ id: p.id, at: p.ring })),
];
const ROOM_IDS = new Set(([...artsRoomDoors(ON), ...edgesRoomDoors(ON), ...stormRoomDoors(ON)] as Array<{ id: string }>).map((d) => d.id));

describe('the stations and the sets (data)', () => {
  it('every station has a name, a level of at most 1, and a reach past its full distance (a room set has neither)', () => {
    expect(new Set(RADIO_STATIONS.map((s) => s.id)).size).toBe(RADIO_STATIONS.length);
    for (const s of RADIO_STATIONS) {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.level).toBeGreaterThan(0); expect(s.level).toBeLessThanOrEqual(1);
      expect(s.reachM).toBeGreaterThanOrEqual(s.fullM);
    }
  });

  it('every set names a station that exists and a place the city or Venice really has', () => {
    for (const set of RADIO_SETS) {
      expect(stationById(set.station), set.station).toBeDefined();
      if (set.where === 'room') expect(ROOM_IDS.has(set.place), `room ${set.place}`).toBe(true);
      else expect(CITY_SPOTS.some((s) => s.id === set.place), `spot ${set.place}`).toBe(true);
    }
    const plan = planRadios(CITY_SPOTS);
    expect(plan.placed).toHaveLength(RADIO_SETS.filter((s) => s.where === 'spot').length);
    expect(plan.rooms.size).toBe(RADIO_SETS.filter((s) => s.where === 'room').length);
    // courts, small places and rooms all have one
    expect(plan.placed.some((r) => r.station.id === 'courtside')).toBe(true);
    expect(plan.placed.some((r) => r.station.id === 'corner')).toBe(true);
  });

  it('a set stands only where its place is built: with Stormside off its sets are not there', () => {
    const fewer = planRadios(CITY_SPOTS.filter((s) => !s.id.startsWith('sts.')));
    expect(fewer.placed.some((r) => r.place.startsWith('sts.'))).toBe(false);
    expect(planRadios([]).placed).toEqual([]);
  });

  it('the file plays nothing itself: no audio element, no fetch, no stream, no URL', () => {
    const src = stripComments(readFileSync('lib/audio/world/cityRadio.ts', 'utf8')) + stripComments(readFileSync('lib/audio/world/worldAudio.ts', 'utf8'));
    for (const banned of ['new Audio', 'fetch(', 'http://', 'https://', '.mp3', '.ogg', 'MediaSource', 'createMediaElementSource', 'WebSocket', 'EventSource']) expect(src.includes(banned), banned).toBe(false);
  });
});

describe('by distance', () => {
  const court = stationById('courtside')!;
  it('full at the set, smoothly less with distance, nothing past its reach; never rising as you walk away', () => {
    expect(radioFalloff(0, court)).toBe(1); expect(radioFalloff(court.fullM, court)).toBe(1);
    expect(radioFalloff(court.reachM, court)).toBe(0); expect(radioFalloff(court.reachM + 50, court)).toBe(0);
    let prev = 1;
    for (let d = 0; d <= court.reachM + 5; d += 0.1) {
      const v = radioFalloff(d, court);
      expect(v).toBeLessThanOrEqual(prev + 1e-12); expect(v).toBeGreaterThanOrEqual(0);
      expect(prev - v).toBeLessThan(0.01);   // no step: under 1 % per 10 cm
      prev = v;
    }
    expect(radioFalloff(1, { fullM: 0, reachM: 0 })).toBe(0);
  });

  it('outdoors it is the loudest set heard here; away from every set it is the far share (nothing)', () => {
    const plan = planRadios([{ id: 'com.courts', at: [0, 0] }, { id: 'sts.laundromat', at: [30, 0] }]);
    expect(radioTarget(plan, 0, 0, null)).toBe(1);
    expect(radioTarget(plan, 30, 0, null)).toBeCloseTo(Math.max(0.8, radioFalloff(30, court)), 12);
    expect(radioTarget(plan, 500, 500, null)).toBe(RADIO_FAR_K);
    expect(RADIO_FAR_K).toBe(0);
    for (let x = -60; x <= 90; x += 0.5) { const v = radioTarget(plan, x, 3, null); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });

  it('in a room it is that room\'s set, whatever is outside; a room with no set has none', () => {
    const plan = planRadios(CITY_SPOTS);
    expect(radioTarget(plan, 0, 0, 'sr.records')).toBe(stationById('backroom')!.level);
    expect(radioTarget(plan, plan.placed[0].x, plan.placed[0].z, 'sr.theatre')).toBe(0);
  });
});

describe('over time', () => {
  it('starts at nothing and never moves faster than its rates, through any walk and any talking', () => {
    let x = 77;
    const r = () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
    const L = new RadioLevel();
    expect(L.now()).toEqual({ level: 0, duck: 1 });
    let prev = L.now();
    for (let i = 0; i < 6000; i++) {
      const dt = 0.01 + r() * 0.15;
      const k = L.step(dt, r() < 0.05 ? (r() < 0.5 ? 0 : 1) : r(), r() < 0.3, 1);
      const now = L.now();
      expect(now.level - prev.level).toBeLessThanOrEqual(RADIO_RISE_PER_SEC * dt + 1e-12);
      expect(prev.level - now.level).toBeLessThanOrEqual(RADIO_FALL_PER_SEC * dt + 1e-12);
      expect(prev.duck - now.duck).toBeLessThanOrEqual(RADIO_DUCK_IN_PER_SEC * dt + 1e-12);
      expect(now.duck - prev.duck).toBeLessThanOrEqual(RADIO_DUCK_OUT_PER_SEC * dt + 1e-12);
      expect(now.duck).toBeGreaterThanOrEqual(RADIO_DUCK_K); expect(now.duck).toBeLessThanOrEqual(1);
      expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1);
      prev = now;
    }
  });

  it('a greeting line or a prompt dips it quickly and it comes back slowly', () => {
    const L = new RadioLevel();
    for (let i = 0; i < 50; i++) L.step(0.1, 1, false, 1);
    expect(L.step(0.1, 1, false, 1)).toBeCloseTo(1, 9);
    let down = 0; while (L.step(0.05, 1, true, 1) > RADIO_DUCK_K + 1e-9) down += 0.05;
    let up = 0; while (L.step(0.05, 1, false, 1) < 1 - 1e-9) up += 0.05;
    expect(down).toBeLessThan(0.3); expect(up).toBeGreaterThan(down * 3);
    expect(RADIO_DUCK_K).toBeLessThan(0.5);
  });

  it('the knob scales it, and at the knob\'s top it is the soundtrack seam\'s own ceiling', () => {
    const L = new RadioLevel();
    for (let i = 0; i < 50; i++) L.step(0.1, 1, false, WORLD_VOLUME_MAX);
    expect(L.step(0.1, 1, false, WORLD_VOLUME_MAX)).toBeCloseTo(WORLD_VOLUME_MAX, 9);
    expect(WORLD_VOLUME_MAX).toBe(WORLD_GAIN_MAX);
    expect(new RadioLevel().step(0.1, 1, false, NaN)).toBe(0);
  });
});

// ── the seam: SoundtrackPlayer.setWorldGain (lib/soundtrack/player.ts, additive) ─────────────────────────────────────────
class FakeAudio implements AudioLike {
  src = ''; currentTime = 0; duration = NaN; paused = true; volume = 1; crossOrigin: string | null = null; preload = 'auto';
  private fns = new Map<string, (() => void)[]>();
  play() { this.paused = false; for (const f of this.fns.get('playing') ?? []) f(); return Promise.resolve(); }
  pause() { this.paused = true; }
  addEventListener(t: string, fn: () => void) { this.fns.set(t, [...(this.fns.get(t) ?? []), fn]); }
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the soundtrack seam', () => {
  let decks: FakeAudio[] = [];
  beforeEach(() => { decks = []; });
  const bed = async () => {
    const p = new SoundtrackPlayer({ createAudio: () => { const a = new FakeAudio(); decks.push(a); return a; }, graph: async () => null, now: () => 0, rng: () => 0.42 });
    p.setCatalogue(houseTracks());
    p.unlock();
    await flush(); await flush();
    p.setPathname('/play/city');
    await flush(); await flush();
    expect(p.snapshot().stage).toBe('bed');
    const deck = () => decks.find((d) => d.src === p.snapshot().track!.url)!;
    return { p, deck };
  };

  it('untouched it is exactly 1: the in-game level is the one it had before this pass', async () => {
    const { p, deck } = await bed();
    expect(p.worldGain).toBe(1);
    const before = deck().volume;
    expect(before).toBeCloseTo(dbToGain(p.snapshot().track!.gainDb) * stageGain('bed', 0.5), 9);
    p.setWorldGain(null);
    expect(p.worldGain).toBe(1); expect(deck().volume).toBe(before);
  });

  it('a world gain scales the level, is bounded, and null hands it back', async () => {
    const { p, deck } = await bed();
    const full = deck().volume;
    p.setWorldGain(0.5);
    expect(deck().volume).toBeCloseTo(full * 0.5, 9);
    p.setWorldGain(0);
    expect(deck().volume).toBe(0);
    p.setWorldGain(99);
    expect(p.worldGain).toBe(WORLD_GAIN_MAX);
    p.setWorldGain(-3);
    expect(p.worldGain).toBe(0);
    p.setWorldGain(NaN);
    expect(p.worldGain).toBe(1);
    p.setWorldGain(0.25); p.setWorldGain(null);
    expect(deck().volume).toBeCloseTo(full, 9);
  });

  it('it is not a setting: nothing is saved, and the player\'s own level and song are untouched', async () => {
    let saves = 0;
    const p = new SoundtrackPlayer({ createAudio: () => { const a = new FakeAudio(); decks.push(a); return a; }, graph: async () => null, now: () => 0, rng: () => 0.42, savePrefs: () => { saves++; } });
    p.setCatalogue(houseTracks());
    p.unlock();
    await flush(); await flush();
    const track = p.snapshot().track!.id, level = p.snapshot().level;
    saves = 0;
    p.setWorldGain(0.3); p.setWorldGain(0); p.setWorldGain(null);
    expect(saves).toBe(0);
    expect(p.snapshot().track!.id).toBe(track); expect(p.snapshot().level).toBe(level);
  });
});
