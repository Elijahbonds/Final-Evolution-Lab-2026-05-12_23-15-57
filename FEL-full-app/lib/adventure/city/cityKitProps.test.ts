/**
 * WAVE 8 (docs/PASS-LEDGER.md, loose ends of pass 15): the World Events' props and the hype dressing, drawn with pass 10's kit.
 * Headless: NOTHING HERE WAS SEEN. These hold the rules: off = nothing at all; the props follow the steps; near only; at most
 * two meshes for both layers; inside the kit's triangle cap; nothing stands in a solid, a ring, a doorway, a stop or a street.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { hypeFor, HYPE_EVENTS, HYPE_LEAD_DAYS } from '@/lib/hype/hype';
import { hypeOn } from '@/lib/hype';
import { DOORS_ALL, DOORS_OFF, type DoorsOn } from './cityDoors';
import {
  DRESS_PIECE_KINDS, FLAT_Y, KIT_ADDS, KIT_MAX_TRIS, dressKeepOut, dressKitDistricts, mountDressKit, partBlocked, roadsNear, solidsNear, type DressPart,
} from './cityDressKit';
import { ALL_DRESS_SPECS } from './cityDressSpecs';
import {
  CITY_WORLD_EVENTS, EVENT_START_DWELL_S, WORLD_EVENTS, emptyEvents, offerFor, worldEventById, type EventsStore, type WorldEventDef,
} from './cityEvents';
import { EVENT_PROPS, EVENT_PROP_PALETTE, NO_EVENT_PROPS, eventPropKey, eventPropLayer, eventPropRules, eventPropState, type EventPropStage } from './cityEventProps';
import { mountCityEvents, type CityEventsMount } from './cityEventsView';
import {
  HYPE_DRESS_PALETTE, HYPE_LAMPS_MAX, HYPE_READ_EVERY_S, hypeDressKey, hypeDressLayer, hypeDressMounted, hypeDressRules, hypeVenueRules, mountHypeDress, venueAnchor,
  type HypeDressFlag,
} from './cityHypeDress';
import { kitHostNow, kitRiders, kitTrisLive, offerKitHost, rideKitHost } from './cityKitHost';
import {
  KIT_PROPS_ADDS, KIT_PROPS_MAX_TRIS, PROP_LAYERS, acquireKitProps, fitProps, propGeometry, propRoom, propTris, type PropLayer, type PropRule,
} from './cityKitProps';
import { cityDistrictAt, cityTiersAround, cellKey, pieceAt, ringsFor } from './cityLayout';
import type { DayPart } from './cityLifePeople';
import { connectCityLivingWorld } from './cityRepLink';
import { REP_HYPE } from '@/lib/hype/switches';

/** These ship on since 2026-12-30 (the owner's pick); each test here says which it wants, so it starts from all of them off. */
const allOff = (): void => { setFeelUser(true); setFeelSession(null); for (const id of ['city.dressKit', 'city.dressAll', 'city.districtDressed', 'city.dressCrossroads', 'city.dressRooms', 'city.worldEvents', 'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines']) setFeelOverride(id, 0); };
beforeEach(allOff);
afterEach(() => resetFeelForTests());
const on = (...ids: string[]): void => { setFeelUser(true); setFeelSession(null); for (const id of ids) expect(setFeelOverride(id, 1), id).not.toBeNull(); };

const EVERY: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true };
const MIXES: ReadonlyArray<[string, DoorsOn]> = [['no doors', DOORS_OFF], ['C2 doors', DOORS_ALL], ['every door', EVERY], ['every door, Stormside built', { ...EVERY, stormside: true }]];
const VENUES = HYPE_EVENTS.map((e) => e.place);
const scene = (): Scene => { const s = new Scene(new NullEngine()); void s.defaultMaterial; return s; };
const counts = (s: Scene) => ({ meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length, observers: s.onBeforeRenderObservable.observers.filter((o) => !(o as unknown as { _willBeUnregistered?: boolean })._willBeUnregistered).length });
class Store implements EventsStore { data = new Map<string, string>(); getItem(k: string): string | null { return this.data.get(k) ?? null; } setItem(k: string, v: string): void { this.data.set(k, v); } }

/** Every stage an event can be in, with a name. */
const stagesOf = (e: WorldEventDef): Array<[string, EventPropStage]> => [
  ['offer', { phase: 'offer', complete: 0 }], ...e.steps.map((_, i): [string, EventPropStage] => [`active, ${i} done`, { phase: 'active', complete: i }]), ['done', { phase: 'done', complete: e.steps.length }],
];
const flag = (place: string, f: Partial<HypeDressFlag>): HypeDressFlag => ({ place, stage: 'high', poster: true, countdown: null, banner: false, ...f });
/** The flags of each stage a venue passes through, as lib/hype makes them. */
const HYPE_SHAPES: ReadonlyArray<[string, Partial<HypeDressFlag>]> = [
  ['posted', { stage: 'posted', poster: true, countdown: null, banner: false }],
  ['building, ten days', { stage: 'building', poster: true, countdown: HYPE_LAMPS_MAX, banner: false }],
  ['high, three days', { stage: 'high', poster: true, countdown: 3, banner: true }],
  ['high, ten days', { stage: 'high', poster: true, countdown: HYPE_LAMPS_MAX, banner: true }],
  ['today', { stage: 'today', poster: true, countdown: 0, banner: true }],
  ['after', { stage: 'after', poster: false, countdown: null, banner: true }],
];

/** Why a drawn part may not be where it is (null: it may). A district's own walk lines are not asked: an event's step is a place
 *  you are sent to walk to. Everything else the kit keeps clear is asked: solids, streets, rings, doors, stops, racks, people. */
function blocked(parts: readonly DressPart[], rule: PropRule, doors: DoorsOn): string[] {
  const c = pieceAt(rule.at[0], rule.at[1])!, d = cityDistrictAt(rule.at[0], rule.at[1])!;
  const spec = ALL_DRESS_SPECS.find((s) => s.district === d.id)!;
  const keep = dressKeepOut(spec, doors), circles = keep.circles.filter((q) => q.why !== 'walk line');
  const solids = solidsNear(c[0], c[1], doors), roads = roadsNear(c[0], c[1]), out: string[] = [];
  for (const p of parts) { if (p.y1 <= FLAT_Y) continue; const why = partBlocked(p, { circles }, solids, roads); if (why) out.push(`${p.kind} at ${rule.at.join(',')} (${p.minX.toFixed(1)}..${p.maxX.toFixed(1)}, ${p.minZ.toFixed(1)}..${p.maxZ.toFixed(1)}): ${why}`); }
  return out;
}

describe('wave 8: switched off, nothing of this exists', () => {
  it('city.worldEvents (ships 1) at 0 and rep.hype (ships 0): no props view, no rider, no mesh, no material, no observer, and the kit is told nothing', () => {
    expect(CITY_WORLD_EVENTS).toBe(1); expect(REP_HYPE).toBe(0);
    const s = scene(), before = counts(s);
    expect(mountCityEvents(s, null, { tier: 'desktop', player: { pos: { x: 316, z: 46 } } })).toBeNull();
    const undo = connectCityLivingWorld();
    expect(kitRiders()).toBe(0); expect(hypeDressMounted()).toBe(0); expect(kitHostNow()).toBeNull(); expect(kitTrisLive()).toBe(0);
    undo();
    expect(counts(s)).toEqual(before);
    expect(dressKitDistricts()).toEqual([]);   // CityMode mounts the kit only when this is not empty
  });

  it('the kit mounted with nothing riding it draws exactly what it drew: three meshes, three materials, the same triangles, and one host that goes with it', () => {
    on('city.dressCrossroads');
    const s = scene(), before = counts(s), here = { x: 608, z: 8 };
    const v = mountDressKit(s, null, { tier: 'mobile', streamOn: true, at: () => here });
    expect(counts(s).meshes - before.meshes).toBe(KIT_ADDS.meshes);
    expect(counts(s).materials - before.materials).toBe(KIT_ADDS.materials);
    expect(counts(s).observers - before.observers).toBe(1);   // the kit's own follow, as before
    expect(kitHostNow()?.tier).toBe('mobile');
    expect(kitTrisLive()).toBe(v.stats().tris);
    expect(v.stats().tris).toBeGreaterThan(0);
    // rep.hype off: connecting the living world leaves no rider on the kit
    const undo = connectCityLivingWorld();
    expect(kitRiders()).toBe(0); expect(hypeOn()).toBe(false);
    undo();
    v.dispose();
    expect(kitHostNow()).toBeNull(); expect(counts(s)).toEqual(before);
  });
});

describe('wave 8: the World Events\' props as data', () => {
  it('every event has its props, made only of the kit\'s piece kinds, with a palette colour for every key and no foot (a foot is a third mesh)', () => {
    expect(Object.keys(EVENT_PROPS).sort()).toEqual(WORLD_EVENTS.map((e) => e.id).sort());
    for (const e of WORLD_EVENTS) for (const [name, st] of stagesOf(e)) for (const lite of [false, true]) {
      const rules = EVENT_PROPS[e.id](st);
      for (const r of rules) expect(DRESS_PIECE_KINDS, `${e.id} ${name}`).toContain(r.piece.kind);
      const g = propGeometry({ palette: EVENT_PROP_PALETTE, rules }, rules, lite);
      expect(g.feet, `${e.id} ${name}`).toEqual([]);
      expect(g.dropped, `${e.id} ${name}`).toEqual([]);
      // no vertex is the kit's "missing colour" magenta
      for (const geo of [g.near, g.glow]) for (let i = 0; i < geo.col.length; i += 4) expect([geo.col[i], geo.col[i + 1], geo.col[i + 2]], `${e.id} ${name}`).not.toEqual([1, 0, 1]);
    }
  });

  it('things appear as steps are done: cones at each end, lanterns that light one at a time, the ball gone while it is carried', () => {
    const lit = (st: EventPropStage): number => { const r = EVENT_PROPS.lanterns(st); return r.filter((x) => x.piece.kind === 'lantern' && x.piece.cols.lamp === 'lamp').length; };
    expect(EVENT_PROPS.lanterns({ phase: 'offer', complete: 0 })).toHaveLength(3);   // the posts stand dark before you start
    expect([lit({ phase: 'offer', complete: 0 }), lit({ phase: 'active', complete: 0 }), lit({ phase: 'active', complete: 1 }), lit({ phase: 'active', complete: 2 }), lit({ phase: 'done', complete: 3 })]).toEqual([0, 0, 1, 2, 3]);
    // a lit lamp is drawn in the glow mesh in the lamp colour; a dark one in a dark colour (more glow brightness when lit)
    const bright = (st: EventPropStage): number => { const g = propGeometry({ palette: EVENT_PROP_PALETTE, rules: EVENT_PROPS.lanterns(st) }); let sum = 0; for (let i = 0; i < g.glow.col.length; i += 4) sum += g.glow.col[i]; return sum; };
    expect(bright({ phase: 'active', complete: 1 })).toBeGreaterThan(bright({ phase: 'offer', complete: 0 }));
    expect(bright({ phase: 'done', complete: 3 })).toBeGreaterThan(bright({ phase: 'active', complete: 2 }));

    const n = (id: string, st: EventPropStage, kind: string): number => propGeometry({ palette: EVENT_PROP_PALETTE, rules: EVENT_PROPS[id](st) }).parts.filter((p) => p.kind === kind).length;
    const T = 'tourney-setup';
    expect(n(T, { phase: 'offer', complete: 0 }, 'bollard')).toBe(3);     // the stack at the marker
    expect(n(T, { phase: 'active', complete: 0 }, 'bollard')).toBe(0);    // carried
    expect(n(T, { phase: 'active', complete: 1 }, 'bollard')).toBe(3);    // the west end
    expect(n(T, { phase: 'active', complete: 2 }, 'bollard')).toBe(6);    // both ends
    expect(n(T, { phase: 'active', complete: 2 }, 'pole')).toBe(2);       // two bare poles
    expect(n(T, { phase: 'done', complete: 3 }, 'pole')).toBe(4);         // the poles and their banners
    expect(n(T, { phase: 'done', complete: 3 }, 'sign')).toBe(3);         // the board: post, board, band
    const B = 'runaway-ball', def = worldEventById(B)!;
    const ballAt = (st: EventPropStage) => EVENT_PROPS[B](st).filter((r) => r.piece.kind === 'bollard' && r.piece.col === 'ball').map((r) => r.at);
    expect(ballAt({ phase: 'offer', complete: 0 })).toHaveLength(1);
    expect(Math.hypot(ballAt({ phase: 'offer', complete: 0 })[0][0] - def.steps[0].at[0], ballAt({ phase: 'offer', complete: 0 })[0][1] - def.steps[0].at[1])).toBeLessThan(def.steps[0].r);
    expect(EVENT_PROPS[B]({ phase: 'active', complete: 1 })).toEqual([]);
    expect(Math.hypot(ballAt({ phase: 'done', complete: 2 })[0][0] - def.steps[1].at[0], ballAt({ phase: 'done', complete: 2 })[0][1] - def.steps[1].at[1])).toBeLessThan(def.steps[1].r);
    const C = 'dunk-coach', col = (st: EventPropStage, kind: string): string[] => EVENT_PROPS[C](st).filter((r) => r.piece.kind === kind).map((r) => (r.piece as { col: string }).col);
    expect(col({ phase: 'offer', complete: 0 }, 'paving')).toEqual(['markDim', 'markDim', 'markDim']);
    expect(col({ phase: 'active', complete: 1 }, 'paving')).toEqual(['mark', 'mark', 'mark']);
    expect(col({ phase: 'active', complete: 1 }, 'rays')).toEqual(['markDim']);
    expect(col({ phase: 'active', complete: 2 }, 'rays')).toEqual(['mark']);
  });

  it('every prop of a step stands within reach of that step (a prop is where its words say)', () => {
    for (const e of WORLD_EVENTS) for (const [name, st] of stagesOf(e)) for (const r of EVENT_PROPS[e.id](st)) {
      const spots = [e.start, ...e.steps.map((s) => s.at)];
      expect(Math.min(...spots.map((p) => Math.hypot(p[0] - r.at[0], p[1] - r.at[1]))), `${e.id} ${name} ${r.piece.kind} at ${r.at.join(',')}`).toBeLessThanOrEqual(5);
    }
  });

  it('KEEP-OUT: no raised prop stands in a solid, a street, a walk-up ring, a doorway, a stop, a rack or where people stand, under four door mixes, phone and desktop', () => {
    const bad: string[] = [];
    for (const [mix, doors] of MIXES) for (const lite of [false, true]) for (const e of WORLD_EVENTS) for (const [name, st] of stagesOf(e)) for (const r of EVENT_PROPS[e.id](st)) {
      const g = propGeometry({ palette: EVENT_PROP_PALETTE, rules: [r] }, [r], lite, doors);
      for (const b of blocked(g.parts, r, doors)) bad.push(`${mix}, ${lite ? 'phone' : 'desktop'}, ${e.id} ${name}: ${b}`);
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  it('the state the props read: yesterday is forgotten, an event walked away from counts as set up, and the key changes only when what is drawn changes', () => {
    expect(eventPropKey(NO_EVENT_PROPS)).toBeNull();
    expect(eventPropRules(NO_EVENT_PROPS)).toEqual([]);
    const saved = { day: 100, done: ['lanterns'], passed: ['runaway-ball'], active: { id: 'tourney-setup', step: 1 } };
    const today = eventPropState(saved, 100, null), next = eventPropState(saved, 101, 'dunk-coach');
    expect(today).toEqual({ offer: null, active: { id: 'tourney-setup', step: 1 }, done: ['lanterns', 'runaway-ball'] });
    expect(next).toEqual({ offer: 'dunk-coach', active: null, done: [] });
    expect(eventPropKey(today)).not.toBe(eventPropKey({ ...today, active: { id: 'tourney-setup', step: 2 } }));
    expect(eventPropKey(today)).toBe(eventPropKey(eventPropState({ ...saved }, 100, null)));
    // the event you are in comes first (it is kept longest when room is short), then the finished ones in the data's order
    const rules = eventPropRules(today), first = EVENT_PROPS['tourney-setup']({ phase: 'active', complete: 1 });
    expect(rules.slice(0, first.length)).toEqual(first);
    expect(rules).toHaveLength(first.length + EVENT_PROPS['runaway-ball']({ phase: 'done', complete: 2 }).length + EVENT_PROPS.lanterns({ phase: 'done', complete: 3 }).length);
    // an unknown id (an old save) draws nothing
    expect(eventPropRules({ offer: 'nope', active: { id: 'gone', step: 0 }, done: ['x'] })).toEqual([]);
  });
});

describe('wave 8: the hype dressing as data', () => {
  it('a venue is dressed only when its own door is on: the courts with the hoops doors, the Ring Hall and the stadium with the sports doors', () => {
    for (const v of VENUES) expect(venueAnchor(v, DOORS_OFF), v).toBeNull();
    expect(VENUES.filter((v) => venueAnchor(v, DOORS_ALL))).toEqual(['com.courts', 'com.blossom']);
    expect(VENUES.filter((v) => venueAnchor(v, EVERY))).toEqual(VENUES);
    expect(hypeDressRules([flag('com.courts', { countdown: 4, banner: true })], DOORS_OFF)).toEqual([]);
    expect(venueAnchor('nowhere', EVERY)).toBeNull();
    for (const v of VENUES) { const a = venueAnchor(v, EVERY)!; expect(Math.hypot(a.out[0], a.out[1])).toBeCloseTo(1, 6); }
  });

  it('stage by stage: a poster, then a lamp for each day to go, then banners; none of it text, all of it the kit\'s pieces', () => {
    for (const v of VENUES) {
      const kinds = (f: Partial<HypeDressFlag>, lite = false) => { const rules = hypeVenueRules(flag(v, f), EVERY); const g = propGeometry({ palette: HYPE_DRESS_PALETTE, rules }, rules, lite, EVERY); return { rules, g, sign: rules.filter((r) => r.piece.kind === 'sign').length, lamps: g.parts.filter((p) => p.kind === 'lantern' && p.mesh === 'glow').length, poles: rules.filter((r) => r.piece.kind === 'pole' && !(lite && r.lite === false)).length }; };
      expect(kinds({ stage: 'posted', poster: true, countdown: null, banner: false })).toMatchObject({ sign: 1, lamps: 0, poles: 0 });
      for (let d = 1; d <= HYPE_LEAD_DAYS; d++) expect(kinds({ stage: 'building', countdown: d }).lamps, `${v} ${d} days`).toBe(d);   // the count IS the days to go
      expect(kinds({ stage: 'building', countdown: 99 }).lamps).toBe(HYPE_LAMPS_MAX);
      expect(kinds({ stage: 'high', countdown: 2, banner: true })).toMatchObject({ sign: 1, lamps: 2, poles: 2 });
      expect(kinds({ stage: 'today', countdown: 0, banner: true })).toMatchObject({ sign: 1, lamps: 0, poles: 4 });
      expect(kinds({ stage: 'today', countdown: 0, banner: true }, true).poles).toBe(2);   // a phone: the first pair only
      const after = kinds({ stage: 'after', poster: false, countdown: null, banner: true });
      expect(after).toMatchObject({ sign: 0, lamps: 0, poles: 2 });
      expect(after.rules.every((r) => r.piece.kind === 'pole' && r.piece.banner?.cols[0] === 'afterA')).toBe(true);
      for (const [, f] of HYPE_SHAPES) { const k = kinds(f); for (const r of k.rules) expect(['sign', 'lantern', 'pole']).toContain(r.piece.kind); expect(k.g.feet).toEqual([]); expect(k.g.dropped).toEqual([]); }
      // all the lamp rows of one venue are one group: drawn whole or not at all
      const rows = kinds({ stage: 'building', countdown: 8 }).rules.filter((r) => r.piece.kind === 'lantern');
      expect(rows).toHaveLength(2); expect(new Set(rows.map((r) => r.group)).size).toBe(1); expect(rows[0].group).toBeTruthy();
    }
  });

  it('it reads lib/hype\'s own flags: every day of a calendar round gives rules that match the flags of that day', () => {
    for (const def of HYPE_EVENTS) for (let day = 2000; day < 2000 + def.everyDays; day++) {
      const r = hypeFor(def, day, { placeTier: 2, rivalWins: 3, rivalHeat: 2 });
      const rules = hypeVenueRules({ place: r.place, stage: r.stage, poster: r.poster, countdown: r.countdown, banner: r.banner }, EVERY);
      expect(rules.some((x) => x.piece.kind === 'sign'), `${def.id} ${day}`).toBe(r.poster);
      expect(rules.some((x) => x.piece.kind === 'pole'), `${def.id} ${day}`).toBe(r.banner);
      expect(rules.some((x) => x.piece.kind === 'lantern'), `${def.id} ${day}`).toBe((r.countdown ?? 0) > 0);
      if (r.stage === 'quiet') expect(rules).toEqual([]);
    }
    expect(hypeDressKey([])).toBeNull();
    expect(hypeDressKey([flag('com.courts', { poster: false, countdown: null, banner: false })])).toBeNull();
    expect(hypeDressKey([flag('com.courts', { countdown: 4 })])).not.toBe(hypeDressKey([flag('com.courts', { countdown: 3 })]));
  });

  it('KEEP-OUT: at every venue, in every stage, nothing raised stands in a solid, a street, a ring, a doorway, a stop, a rack or where people stand', () => {
    const bad: string[] = [];
    for (const [mix, doors] of MIXES) for (const lite of [false, true]) for (const v of VENUES) for (const [name, f] of HYPE_SHAPES) for (const r of hypeVenueRules(flag(v, f), doors)) {
      const g = propGeometry({ palette: HYPE_DRESS_PALETTE, rules: [r] }, [r], lite, doors);
      for (const b of blocked(g.parts, r, doors)) bad.push(`${mix}, ${lite ? 'phone' : 'desktop'}, ${v} ${name}: ${b}`);
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  it('the hype file imports neither lib/hype nor lib/reputation (cityRepLink hands the flags in), and the kit imports only the host seam', () => {
    for (const f of ['cityHypeDress', 'cityKitProps', 'cityKitHost', 'cityEventProps']) expect(readFileSync(`lib/adventure/city/${f}.ts`, 'utf8'), f).not.toMatch(/from '@\/lib\/(hype|reputation)/);
    const kit = readFileSync('lib/adventure/city/cityDressKit.ts', 'utf8');
    expect(kit).not.toMatch(/cityKitProps|cityHypeDress|cityEventProps|cityRepLink/);
    expect((kit.match(/offerKitHost/g) ?? []).length).toBe(2);   // the import and the one call
    expect(readFileSync('lib/adventure/city/cityKitHost.ts', 'utf8')).not.toMatch(/from '\.\/cityDressKit'/);
  });
});

describe('wave 8: the fit (near only, the kit\'s cap, whole rules)', () => {
  const courts: PropLayer = eventPropLayer({ offer: null, active: null, done: ['tourney-setup', 'lanterns'] });
  const hype: PropLayer = hypeDressLayer([flag('com.courts', { stage: 'high', countdown: HYPE_LAMPS_MAX, banner: true })], DOORS_ALL);

  it('the caps: the props never draw more than their own cap, the worst case fits on both tiers, and the two layers at one venue fit together', () => {
    expect(KIT_PROPS_MAX_TRIS.mobile).toBeLessThan(KIT_MAX_TRIS.mobile); expect(KIT_PROPS_MAX_TRIS.desktop).toBeLessThan(KIT_MAX_TRIS.desktop);
    const report: string[] = [];
    for (const tier of ['mobile', 'desktop'] as const) {
      const lite = tier === 'mobile', room = propRoom(tier, 0);
      expect(room).toBe(KIT_PROPS_MAX_TRIS[tier]);
      let worstEvents = 0;
      // every state a day can reach at one place: up to three finished (the day's limit) and any stage of any one in progress
      for (const e of WORLD_EVENTS) for (const [, st] of stagesOf(e)) {
        const others = WORLD_EVENTS.filter((x) => x.id !== e.id).map((x) => x.id);
        for (const done of [[], [others[0]], [others[0], others[1]], [others[1], others[2]], [others[0], others[2]]]) {
          const s = { offer: st.phase === 'offer' ? e.id : null, active: st.phase === 'active' ? { id: e.id, step: st.complete } : null, done: st.phase === 'done' ? [e.id, ...done].slice(0, 3) : done };
          const rules = eventPropRules(s);
          worstEvents = Math.max(worstEvents, propTris(propGeometry({ palette: EVENT_PROP_PALETTE, rules }, rules, lite)));
        }
      }
      let worstHype = 0;
      for (const v of VENUES) for (const [, f] of HYPE_SHAPES) { const rules = hypeVenueRules(flag(v, f), EVERY); worstHype = Math.max(worstHype, propTris(propGeometry({ palette: HYPE_DRESS_PALETTE, rules }, rules, lite, EVERY))); }
      report.push(`${tier}: events ${worstEvents}, one venue's hype ${worstHype}, cap ${room}`);
      expect(worstEvents + worstHype, tier).toBeLessThanOrEqual(room);
      // standing at the Commons Courts with both layers at their fullest there: all of it is kept
      const f = fitProps([courts, hype], 320, 40, tier, room, DOORS_ALL);
      expect(f.cut, tier).toBe(0); expect(f.kept).toBeGreaterThan(0); expect(f.tris).toBeLessThanOrEqual(room);
      expect(f.tris).toBe(propTris(f.geo));
    }
    console.log(`[wave 8] worst prop triangles — ${report.join('; ')}`);
  });

  it('short of room: rules are left out whole from the end, the events before the hype, and a countdown is never drawn short', () => {
    const all = fitProps([courts, hype], 320, 40, 'desktop', 10_000, DOORS_ALL);
    for (let room = 0; room <= all.tris; room += 10) {
      const f = fitProps([courts, hype], 320, 40, 'desktop', room, DOORS_ALL);
      expect(f.tris, `room ${room}`).toBeLessThanOrEqual(room);
      expect(f.kept + f.cut).toBe(all.kept);
      const lamps = f.geo.parts.filter((p) => p.kind === 'lantern' && p.mesh === 'glow' && p.y1 < 2).length;   // the short countdown lamps
      expect([0, HYPE_LAMPS_MAX], `room ${room}`).toContain(lamps);
      // nothing of the hype is drawn while an event rule is cut
      const eventsAll = fitProps([courts], 320, 40, 'desktop', 10_000, DOORS_ALL);
      if (f.tris < eventsAll.tris) expect(f.geo.parts.some((p) => p.kind === 'sign' && p.y1 > 2.8), `room ${room}`).toBe(false);
    }
    expect(fitProps([courts, hype], 320, 40, 'desktop', 0, DOORS_ALL)).toMatchObject({ tris: 0, kept: 0 });
  });

  it('shares the kit\'s cap: the room is the kit\'s cap less what the kit draws, and never more than the props\' own', () => {
    expect(propRoom('mobile', 0)).toBe(KIT_PROPS_MAX_TRIS.mobile);
    expect(propRoom('mobile', KIT_MAX_TRIS.mobile - 100)).toBe(100);
    expect(propRoom('mobile', KIT_MAX_TRIS.mobile)).toBe(0);
    expect(propRoom('mobile', KIT_MAX_TRIS.mobile + 500)).toBe(0);
    expect(propRoom('desktop', 13260)).toBe(Math.min(KIT_PROPS_MAX_TRIS.desktop, KIT_MAX_TRIS.desktop - 13260));
    // read live from a mounted kit
    const off = offerKitHost({ scene: scene(), parent: null, tier: 'mobile', doors: DOORS_OFF, tris: () => KIT_MAX_TRIS.mobile - 64 });
    expect(kitTrisLive()).toBe(KIT_MAX_TRIS.mobile - 64); expect(propRoom('mobile')).toBe(64);
    off();
    expect(kitTrisLive()).toBe(0);
  });

  it('near only, by the kit\'s own rings: a phone its 3 × 3 pieces, a desktop every piece that is not far', () => {
    for (const tier of ['mobile', 'desktop'] as const) {
      let near = 0, far = 0;
      for (let x = 320 - 448; x <= 320 + 448; x += 32) {
        const f = fitProps([courts], x, 40, tier, 10_000, DOORS_ALL);
        const t = cityTiersAround(x, 40, ringsFor(tier)).get(cellKey(...pieceAt(320, 40)!)) ?? 'far';
        const want = tier === 'mobile' ? t === 'full' : t !== 'far';
        expect(f.kept > 0, `${tier} from x ${x}`).toBe(want);
        if (!want) { expect(f.tris).toBe(0); expect(f.far).toBeGreaterThan(0); far++; } else near++;
      }
      expect(near).toBeGreaterThan(0); expect(far).toBeGreaterThan(0);
    }
  });
});

describe('wave 8: the view (at most two meshes for both layers)', () => {
  const MS = 86_400_000;
  function dateOffering(id: string): { date: Date; part: DayPart; day: number } {
    const def = worldEventById(id)!;
    for (let i = 0; i < 400; i++) {
      const date = new Date(2026, 11, 1 + i, 12), day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / MS);
      for (const part of def.parts) if (offerFor(emptyEvents(day), { day, part, repStep: () => 4 })?.id === id) return { date, part, day };
    }
    throw new Error(`no date offers ${id}`);
  }
  const names = (s: Scene): string[] => s.meshes.map((m) => m.name).sort();
  const tris = (s: Scene, name: string): number => (s.getMeshByName(name)?.getTotalIndices() ?? 0) / 3;

  it('city.worldEvents on, Light the lanterns played on a scene: the posts are there dark, each lights as it is reached, and it all goes back', () => {
    for (const tier of ['mobile', 'desktop']) {
      const s = scene(), before = counts(s), def = worldEventById('lanterns')!, d = dateOffering(def.id);
      const player = { pos: { x: def.start[0] + 30, z: def.start[1] }, grounded: true };
      let inside = false;
      const view = mountCityEvents(s, null, { tier, player, on: true, store: new Store(), today: () => d.date, part: () => d.part, repStep: () => 4, reward: () => null, inRoom: () => inside }) as CityEventsMount;
      expect(counts(s)).toEqual(before);   // mounted: still nothing built (lazy)
      const go = (x: number, z: number, sec: number): void => { player.pos.x = x; player.pos.z = z; for (let t = 0; t < sec; t += 1 / 30) view.frame(1 / 30); };
      const glow = (): number => { const m = s.getMeshByName('city_kit_props_glow'); const c = m?.getVerticesData('color') ?? []; let sum = 0; for (let i = 0; i < c.length; i += 4) sum += c[i]; return sum; };
      go(player.pos.x, player.pos.z, 0.3);
      // the offer: the marker ring, and the three dark posts in the props' two meshes
      expect(names(s)).toEqual(['city_event_marker', 'city_kit_props_glow', 'city_kit_props_near']);
      expect(view.props()).toMatchObject({ meshes: 2, kept: 3, cut: 0, layers: ['events'] });
      const dark = glow();
      go(def.start[0], def.start[1], EVENT_START_DWELL_S + 0.4);
      expect(view.stats().view.phase).toBe('active');
      let last = dark;
      for (const st of def.steps) {
        go(st.at[0], st.at[1], (st.seconds ?? 0) + 0.4);
        expect(glow(), `${tier}: brighter after the step at ${st.at.join(',')}`).toBeGreaterThan(last);
        last = glow();
        expect(counts(s).meshes - before.meshes).toBeLessThanOrEqual(1 + KIT_PROPS_ADDS.meshes);
        expect(counts(s).materials - before.materials).toBeLessThanOrEqual(1 + KIT_PROPS_ADDS.materials);
      }
      expect(view.stats().view.phase).toBe('done');
      expect(view.props()!.tris).toBe(tris(s, 'city_kit_props_near') + tris(s, 'city_kit_props_glow'));
      expect(view.props()!.tris).toBeLessThanOrEqual(KIT_PROPS_MAX_TRIS[tier === 'mobile' ? 'mobile' : 'desktop']);
      for (const m of s.meshes) if (m.name.startsWith('city_kit_props')) { expect(m.isPickable).toBe(false); expect(m.material?.getActiveTextures() ?? []).toEqual([]); }
      // standing still rebuilds nothing
      const builds = view.props()!.builds;
      go(player.pos.x, player.pos.z, 3);
      expect(view.props()!.builds).toBe(builds);
      // finished today: the lanterns stay lit after the "done" prompt has gone
      go(player.pos.x, player.pos.z, 8);
      expect(glow()).toBe(last);
      // inside a room everything is hidden; outside it is back, without a rebuild
      inside = true; go(player.pos.x, player.pos.z, 0.2);
      expect(s.meshes.filter((m) => m.name.startsWith('city_kit_props')).every((m) => !m.isEnabled())).toBe(true);
      inside = false; go(player.pos.x, player.pos.z, 0.2);
      expect(s.meshes.filter((m) => m.name.startsWith('city_kit_props')).every((m) => m.isEnabled())).toBe(true);
      // far away: nothing of it is drawn
      go(def.start[0] + 700, def.start[1], 0.3);
      expect(names(s).filter((n) => n.startsWith('city_kit_props'))).toEqual([]);
      view.dispose();
      expect(counts(s)).toEqual(before);
    }
  });

  it('every event, played: the props never add more than two meshes and two materials, never a texture, and never pass the cap', () => {
    for (const def of WORLD_EVENTS) {
      const s = scene(), before = counts(s), d = dateOffering(def.id);
      const player = { pos: { x: def.start[0] + 20, z: def.start[1] }, grounded: true };
      const view = mountCityEvents(s, null, { tier: 'mobile', player, on: true, store: new Store(), today: () => d.date, part: () => d.part, repStep: () => 4, reward: () => null }) as CityEventsMount;
      const seen = new Set<string>();
      const go = (x: number, z: number, sec: number, grounded = true): void => {
        player.pos.x = x; player.pos.z = z; player.grounded = grounded;
        for (let t = 0; t < sec; t += 1 / 30) {
          view.frame(1 / 30);
          const c = counts(s);
          expect(c.meshes - before.meshes).toBeLessThanOrEqual(1 + KIT_PROPS_ADDS.meshes);
          expect(c.materials - before.materials).toBeLessThanOrEqual(1 + KIT_PROPS_ADDS.materials);
          expect(c.textures).toBe(before.textures);
          expect(view.props()!.tris).toBeLessThanOrEqual(KIT_PROPS_MAX_TRIS.mobile);
          expect(view.props()!.cut).toBe(0);
          seen.add(`${view.stats().view.phase}:${view.props()!.tris}`);
        }
      };
      go(player.pos.x, player.pos.z, 0.3);
      go(def.start[0], def.start[1], EVENT_START_DWELL_S + 0.4);
      for (const st of def.steps) {
        if (st.verb === 'jump') { go(st.at[0], st.at[1], 0.3); go(st.at[0], st.at[1], 0.5, false); go(st.at[0], st.at[1], 0.2); }
        else go(st.at[0], st.at[1], (st.seconds ?? 0) + 0.4);
      }
      expect(view.stats().view.phase, def.id).toBe('done');
      expect(seen.size, `${def.id}: what is drawn changes as it is played`).toBeGreaterThan(1);
      view.dispose();
      expect(counts(s)).toEqual(before);
    }
  });

  it('the hype dressing rides the kit: no kit, nothing; with the kit, the same two meshes the events use, read rarely, gone with either', () => {
    const s = scene(), before = counts(s), here = { x: 320, z: 12 };
    let reads = 0, flags: HypeDressFlag[] = [flag('com.courts', { stage: 'high', countdown: 4, banner: true })];
    // no kit mounted: the rider waits, reads nothing, builds nothing
    const off = mountHypeDress(() => { reads++; return flags; }, () => 0.5);
    expect(kitRiders()).toBe(1); expect(hypeDressMounted()).toBe(0); expect(reads).toBe(0); expect(counts(s)).toEqual(before);
    // the kit mounts (a dressing switch on): the rider wakes
    on('city.dressAll');
    const kit = mountDressKit(s, null, { tier: 'mobile', streamOn: true, doors: DOORS_ALL, at: () => here });
    expect(hypeDressMounted()).toBe(1);
    const withKit = counts(s);
    s.onBeforeRenderObservable.notifyObservers(s);
    expect(reads).toBe(1);
    expect(counts(s).meshes - withKit.meshes).toBe(KIT_PROPS_ADDS.meshes);
    expect(counts(s).materials - withKit.materials).toBe(KIT_PROPS_ADDS.materials);
    expect(counts(s).textures).toBe(before.textures);
    // an events view on the same scene shares the two meshes
    const def = worldEventById('lanterns')!, d = dateOffering(def.id), player = { pos: here, grounded: true };
    const ev = mountCityEvents(s, null, { tier: 'mobile', player, on: true, store: new Store(), today: () => d.date, part: () => d.part, repStep: () => 4, reward: () => null }) as CityEventsMount;
    for (let i = 0; i < 10; i++) ev.frame(1 / 30);
    expect(ev.props()).toMatchObject({ meshes: 2, layers: PROP_LAYERS });
    expect(s.meshes.filter((m) => m.name.startsWith('city_kit_props')).map((m) => m.name).sort()).toEqual(['city_kit_props_glow', 'city_kit_props_near']);
    // the kit and the props together stay under the kit's cap
    expect(kit.stats().tris + ev.props()!.tris).toBeLessThanOrEqual(KIT_MAX_TRIS.mobile);
    expect(ev.props()!.room).toBe(propRoom('mobile', kit.stats().tris));
    // the flags are read again only every HYPE_READ_EVERY_S
    for (let t = 0; t < HYPE_READ_EVERY_S - 1; t += 0.5) s.onBeforeRenderObservable.notifyObservers(s);
    expect(reads).toBe(1);
    flags = [];
    for (let t = 0; t < 2; t += 0.5) s.onBeforeRenderObservable.notifyObservers(s);
    expect(reads).toBe(2);
    expect(ev.props()!.layers).toEqual(['events']);
    // a read that throws is "nothing up", not a crash
    const boom = mountHypeDress(() => { throw new Error('no store'); }, () => 0.5);
    s.onBeforeRenderObservable.notifyObservers(s);
    boom();
    // letting go, in either order, gives everything back
    ev.dispose();
    expect(s.meshes.filter((m) => m.name.startsWith('city_kit_props'))).toEqual([]);
    kit.dispose();
    expect(hypeDressMounted()).toBe(0);
    off();
    expect(kitRiders()).toBe(0);
    expect(counts(s)).toEqual(before);
  });

  it('a rider added after the kit rides at once; a second kit replaces the first; a rider that throws harms nobody', () => {
    const s = scene(), log: string[] = [];
    const k1 = offerKitHost({ scene: s, parent: null, tier: 'desktop', doors: DOORS_OFF, tris: () => 1 });
    const off = rideKitHost((h) => { log.push(`on ${h.tris()}`); return () => log.push('off'); });
    const bad = rideKitHost(() => { throw new Error('x'); });
    const k2 = offerKitHost({ scene: s, parent: null, tier: 'desktop', doors: DOORS_OFF, tris: () => 2 });
    k1();   // the old kit's withdraw is too late to matter
    expect(kitHostNow()?.tris()).toBe(2);
    k2(); off(); bad();
    expect(log).toEqual(['on 1', 'off', 'on 2', 'off']);
    expect(kitRiders()).toBe(0); expect(kitHostNow()).toBeNull();
  });

  it('acquire and release: one view a scene, the last release disposes it, and a released view does nothing', () => {
    const s = scene(), before = counts(s);
    const a = acquireKitProps(s, null, { tier: 'desktop' }), b = acquireKitProps(s, null, { tier: 'desktop' });
    expect(b).toBe(a);
    a.set('events', 'k', () => eventPropLayer({ offer: 'lanterns', active: null, done: [] }));
    a.sync(312, 32);
    expect(counts(s).meshes - before.meshes).toBe(2);
    a.set('events', 'k', () => { throw new Error('not asked again for the same key'); });
    a.release();
    expect(counts(s).meshes - before.meshes).toBe(2);   // b still holds it
    b.release();
    expect(counts(s)).toEqual(before);
    a.set('events', 'k2', () => eventPropLayer({ offer: 'lanterns', active: null, done: [] })); a.sync(312, 32);
    expect(counts(s)).toEqual(before);
    expect(acquireKitProps(s, null, { tier: 'desktop' })).not.toBe(a);
  });
});

describe('wave 8: rep.hype connected', () => {
  it('rep.hype and rep.reputation on: connecting the living world leaves one rider; undo takes it away; with rep.reputation off there is none', () => {
    on('rep.hype'); setFeelOverride('rep.reputation', 0);
    let undo = connectCityLivingWorld();
    expect(hypeOn()).toBe(false); expect(kitRiders()).toBe(0);
    undo();
    on('rep.hype', 'rep.reputation');
    expect(hypeOn()).toBe(true);
    undo = connectCityLivingWorld();
    expect(kitRiders()).toBe(1); expect(hypeDressMounted()).toBe(0);   // no dressing switch on: no kit, so nothing is drawn or read
    undo();
    expect(kitRiders()).toBe(0);
  });
});
