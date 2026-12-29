// The three courts of 2026-12-27 (courtSets.ts): the switches, the empty partner slot, where the people stand, the phone lights'
// photosensitivity rule, the floor repaint's line rule, and the wiring into the court table. Pictures and budgets: the probe
// (docs/SPEC-COURT-LOCATIONS.md "Three more courts").
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BEHIND_BOARD_HALF_M, COURT_LOT, COURT_LOT_PARTNER_SKIN, COURT_NIGHT_RUN, COURT_PHONE_LIGHTS, COURT_REC_GYM, COURT_SET_PEOPLE, KEEP_OFF_M, LOT_PARTNER_SKIN,
  LOT_VEHICLE_ORIGINAL, PHONE_LIGHT, SET_PEOPLE, SPEC_FRAMES, STREET_SET_OUTDOORS, backLine, lineShare, lotVehicleSkin, phoneLightLevel, ringSpots, setPeopleCount, spotSeats,
} from './courtSets';
import { applyLocation, COURT_LOCATIONS, COURT_LOCATION_IDS, courtLocationOn, readyCourtLocations } from './courtLocations';
import { specFor } from './venueSpecs';
import { COURT_LINES, WATCHER_SPOTS } from '../visual/crowd/courtWatchers';
import { withinFlashBudget } from '../dance/beatBus';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const NEW = ['recgym', 'lot', 'nightrun'] as const;
const SRC = readFileSync(join(__dirname, 'courtSets.ts'), 'utf8');

describe('the three courts are court locations like the others', () => {
  it('each is authored, on the picker, named plainly, and swaps only the environment half', () => {
    for (const id of NEW) {
      expect(COURT_LOCATION_IDS).toContain(id);
      const l = COURT_LOCATIONS[id];
      expect(l.ready).toBe(true); expect(courtLocationOn(id)).toBe(true);
      expect(readyCourtLocations().map((x) => x.id)).toContain(id);
      expect(l.propSet).toBe(''); expect(l.surround).toEqual([]); expect(typeof l.decorate).toBe('function');
      expect(l.darkBackdrop).toBeUndefined();   // none asks the black-screen check for leave (the night court is floodlit)
      for (const spec of ['basketball_h2h', 'basketball_3v3', 'basketball_dunk']) {
        const s = specFor(spec)!, out = applyLocation(s, id);
        expect(out.ground).toEqual(s.ground); expect(out.actors).toEqual(s.actors); expect(out.camera).toEqual(s.camera);
        expect(out.props.filter((p) => p.kind === 'hoop')).toEqual(s.props.filter((p) => p.kind === 'hoop'));
        expect(out.props.some((p) => p.kind === 'palm')).toBe(false);
      }
    }
    expect([COURT_LOCATIONS.recgym.name, COURT_LOCATIONS.lot.name, COURT_LOCATIONS.nightrun.name]).toEqual(['Rec Gym', 'Lot Court', 'Night Run']);
    // indoors: no fog and no painted horizon
    for (const id of ['recgym', 'nightrun'] as const) { expect(COURT_LOCATIONS[id].environment!.fogDensity).toBe(0); expect(COURT_LOCATIONS[id].environment!.backdrop).toBeUndefined(); }
  });
  it('the frames the plan quotes are the specs\' own ground and hoop', () => {
    for (const [id, f] of Object.entries(SPEC_FRAMES)) {
      const s = specFor(id)!, [w, d] = s.ground.size, [ox, oz] = s.ground.offset ?? [0, 0];
      expect([f.x0, f.x1, f.z0, f.z1].map((v) => +v.toFixed(3))).toEqual([ox - w / 2, ox + w / 2, oz - d / 2, oz + d / 2].map((v) => +v.toFixed(3)));
      expect(f.hoopZ).toBe(s.props.find((p) => p.kind === 'hoop')!.position[2]);
    }
  });
  it('each switch ships on and takes its court off the picker and out of the pick when turned off', () => {
    expect([COURT_REC_GYM, COURT_LOT, COURT_NIGHT_RUN, COURT_SET_PEOPLE, COURT_PHONE_LIGHTS]).toEqual([1, 1, 1, 1, 1]);
    setFeelUser(true); setFeelSession(null);
    try {
      for (const [id, knob] of [['recgym', 'court.recGym'], ['lot', 'court.lotCourt'], ['nightrun', 'court.nightRun']] as const) {
        setFeelOverride(knob, 0);
        expect(courtLocationOn(id)).toBe(false);
        expect(readyCourtLocations().map((x) => x.id)).not.toContain(id);
        setFeelOverride(knob, 1);
        expect(courtLocationOn(id)).toBe(true);
      }
      for (const id of ['venice', 'blossom', 'orbit', 'canopy', 'rooftop'] as const) expect(courtLocationOn(id)).toBe(true);
    } finally { setFeelUser(false); }
  });
});

describe('the car-park vehicle: an original design, and a partner slot that ships empty and off', () => {
  it('the slot is empty and the switch is off', () => {
    expect(LOT_PARTNER_SKIN).toBeNull();
    expect(COURT_LOT_PARTNER_SKIN).toBe(0);
    expect(SRC).toContain('export const LOT_PARTNER_SKIN: LotPartnerSkin | null = null;');
  });
  it('the original is worn unless the switch is on AND the slot holds a whole skin', () => {
    const orig = { partner: false, name: '', ...LOT_VEHICLE_ORIGINAL };
    const skin = { name: 'Some Partner', body: '#112233', lower: '#445566', stripe: '#778899' };
    expect(lotVehicleSkin(false)).toEqual(orig); expect(lotVehicleSkin(true)).toEqual(orig);          // as shipped: empty slot
    expect(lotVehicleSkin(false, skin)).toEqual(orig);                                                 // filled, switch off
    expect(lotVehicleSkin(true, skin)).toEqual({ partner: true, ...skin });
    expect(lotVehicleSkin(true, { ...skin, name: '  ' })).toEqual(orig);
    expect(lotVehicleSkin(true, { ...skin, body: 'yellow' })).toEqual(orig);
    expect(lotVehicleSkin(true, { ...skin, name: 'x'.repeat(60) }).name).toHaveLength(24);
  });
  it('no name is drawn on the original vehicle, and the set loads no file', () => {
    expect(SRC).toMatch(/if \(skin\.partner && skin\.name\) mountVehicleName\(/);
    expect(SRC.match(/mountVehicleName\(/g)).toHaveLength(2);                                          // the one call and the function
    expect(SRC).not.toMatch(/\.glb|\.png|\.jpg|LoadAssetContainer|SceneLoader|new Texture\(/);
  });
});

describe('where the people stand', () => {
  const frames = [SPEC_FRAMES.basketball_h2h, SPEC_FRAMES.basketball_3v3, SPEC_FRAMES.basketball_dunk];
  const rings = [{ off: 2.6, rows: 2, gap: 1.25, nearMaxZ: 3.2 }, { off: 1.15, rows: 3, gap: 0.82, nearMaxZ: 5 }];
  it('never on the court, never behind the board, never on a sideline watcher, never down the camera\'s sideline', () => {
    for (const f of frames) for (const o of rings) {
      const back = backLine(f), spots = ringSpots(f, { ...o, nearMaxZ: back + o.nearMaxZ });
      expect(spots.length).toBeGreaterThan(30);
      for (const s of spots) {
        const onGround = s.x > f.x0 && s.x < f.x1 && s.z > back;
        expect(onGround, JSON.stringify(s)).toBe(false);
        if (s.z < back) expect(Math.abs(s.x)).toBeGreaterThanOrEqual(BEHIND_BOARD_HALF_M);
        if (s.x > f.x1) expect(s.z).toBeLessThanOrEqual(back + o.nearMaxZ);
        for (const w of [...WATCHER_SPOTS.onevone, ...WATCHER_SPOTS.threevthree]) expect(Math.hypot(w.x - s.x, w.z - s.z)).toBeGreaterThanOrEqual(KEEP_OFF_M);
      }
    }
  });
  it('outside the lines each mode clamps its players to', () => {
    for (const [kind, f] of [['onevone', SPEC_FRAMES.basketball_h2h], ['threevthree', SPEC_FRAMES.basketball_3v3]] as const) {
      const L = COURT_LINES[kind];
      for (const s of ringSpots(f, { off: 1.15, rows: 3, gap: 0.82, nearMaxZ: backLine(f) + 5 })) {
        const inPlay = Math.abs(s.x) <= L.halfW + 0.9 && s.z >= L.zNear && s.z <= L.zFar;
        expect(inPlay, JSON.stringify(s)).toBe(false);
      }
    }
  });
  it('the first spots are the ones nearest the play, and seats are deterministic, standing or seated, one stand', () => {
    const spots = ringSpots(SPEC_FRAMES.basketball_h2h, { off: 1.15, rows: 3, gap: 0.82, nearMaxZ: 3 });
    const a = spotSeats(spots, 14, 2), b = spotSeats(spots, 14, 2);
    expect(a).toEqual(b); expect(a).toHaveLength(14);
    expect(new Set(a.map((s) => s.stand))).toEqual(new Set(['set']));
    expect(new Set(a.map((s) => s.body))).toEqual(new Set([0, 1]));                                    // a phone: the two bodies its watchers wear
    expect(a.every((s) => s.posture === 'standing')).toBe(true);
    expect(spotSeats([{ x: -12, z: 3, seated: true }], 1, 5)[0].posture).toBe('seated');
    expect(spotSeats(spots, 0, 2)).toEqual([]);
  });
  it('how many: the table by tier, times the knob, never more than 60', () => {
    expect(SET_PEOPLE).toEqual({ recgym: { desktop: 11, phone: 5 }, lot: { desktop: 26, phone: 10 }, nightrun: { desktop: 44, phone: 14 } });
    expect(setPeopleCount('nightrun', 'mobile', 1)).toBe(14); expect(setPeopleCount('nightrun', 'desktop', 1)).toBe(44); expect(setPeopleCount('nightrun', 'high', 1.5)).toBe(60);
    expect(setPeopleCount('lot', 'mobile', 0)).toBe(0); expect(setPeopleCount('lot', undefined, NaN)).toBe(0); expect(setPeopleCount('recgym', 'mobile', 0.5)).toBe(3);
  });
});

describe('the phones held up at the night court are steady lights, not flashes', () => {
  it('a light never goes out and never jumps: it drifts between 0.78 and 1 over 3.2 s or longer', () => {
    for (const phase of [0, 0.13, 0.5, 0.77, 1]) {
      let lo = 1, hi = 0, crossings: number[] = [], prev = phoneLightLevel(0, phase, false);
      const mid = (PHONE_LIGHT.low + 1) / 2;
      for (let t = 0.01; t <= 30; t += 0.01) {
        const v = phoneLightLevel(t, phase, false);
        lo = Math.min(lo, v); hi = Math.max(hi, v);
        expect(Math.abs(v - prev)).toBeLessThan(0.005);                                                 // a hundredth of a second moves it under half a percent
        if (prev < mid && v >= mid) crossings.push(t);                                                 // one "brightening" a wave
        prev = v;
      }
      expect(lo).toBeGreaterThanOrEqual(PHONE_LIGHT.low - 1e-9); expect(hi).toBeLessThanOrEqual(1 + 1e-9);
      // the repo's photosensitivity guard (beatBus: no more than 3 a second): a light's brightenings never come two to a second, let alone three
      for (let i = 1; i < crossings.length; i++) expect(crossings[i] - crossings[i - 1]).toBeGreaterThanOrEqual(PHONE_LIGHT.minPeriodS - 0.02);
      crossings.forEach((t, i) => expect(withinFlashBudget(crossings.slice(0, i), t, 1, 1)).toBe(true));
    }
    expect(PHONE_LIGHT.low).toBeGreaterThanOrEqual(0.75); expect(PHONE_LIGHT.minPeriodS).toBeGreaterThanOrEqual(3);
  });
  it('reduced motion: every light is still', () => {
    for (const t of [0, 0.4, 3.3, 17]) for (const phase of [0, 0.3, 0.9]) expect(phoneLightLevel(t, phase, true)).toBe(1);
    expect(SRC).toMatch(/const reduced = motionPolicy\(\)\.reduced;\s*paint\(t, reduced\)/);
  });
  it('the lights are repainted at most five times a second, never every frame', () => {
    expect(SRC).toContain('if (since < 0.2) return;');
  });
});

describe('the floor repaint keeps the lines where the rules put them', () => {
  it('a texel is line by its own share between the paint and the line colour', () => {
    const base = [27, 127, 181], line = [242, 246, 255];
    expect(lineShare(base, base, line)).toBe(0); expect(lineShare(line, base, line)).toBe(1);
    expect(lineShare(base.map((v, i) => (v + line[i]) / 2), base, line)).toBeCloseTo(0.5, 5);
    expect(lineShare([0, 0, 0], base, line)).toBe(0); expect(lineShare([255, 255, 255], base, line)).toBe(1);
    expect(lineShare([9, 9, 9], [10, 10, 10], [10, 10, 10])).toBe(0);                                  // a court with no line colour: all paint
  });
});

describe('no street cage on the three courts', () => {
  it('the 3-a-side cage, graffiti walls and street lamps are the pieces left out; the rings, benches and players are not', () => {
    for (const n of ['court_cage_frame', 'court_cage_link_L', 'court_cage_link_B', 'court_graffiti_3', 'pole_stb_masts', 'lhead_stb_heads']) expect(STREET_SET_OUTDOORS.test(n), n).toBe(true);
    for (const n of ['court_benches', 'court_boombox', 'court_duffel', 'court_team_ring_0', 'venue_ground', 'prop_hoop_0', 'ball', '__court_recgym_lit']) expect(STREET_SET_OUTDOORS.test(n), n).toBe(false);
    // a graffiti wall is a plinth, a slab and two painted faces, and the faces carry PlacePack's own prefix: all four go, or the pictures hang in the air
    for (const n of ['court_graffiti_3_plinth', 'court_graffiti_3_core', 'wall_graffiti_court_graffiti_3_0', 'wall_graffiti_court_graffiti_3_1']) expect(STREET_SET_OUTDOORS.test(n), n).toBe(true);
    expect(STREET_SET_OUTDOORS.test('wall_graffiti_venice_0')).toBe(false);   // another place's wall is not this set's
    const pack = readFileSync(join(__dirname, '..', 'visual', 'PlacePack.ts'), 'utf8');
    for (const n of ['`${name}_plinth`', '`wall_graffiti_${name}_${side}`', '`${name}_core`']) expect(pack, n).toContain(n);
    // the names are the street set's own
    const street = readFileSync(join(__dirname, '..', 'court', 'streetballDressing.ts'), 'utf8');
    for (const n of ['court_cage_frame', 'court_cage_link_', 'court_graffiti_', 'pole_stb_masts', 'lhead_stb']) expect(street, n).toContain(n);
    // all three leave it out (in the car park the fence would stand between the hoop and its vehicle)
    expect(SRC.match(/leaveOutStreetSet\(scene, holder\);/g)).toHaveLength(3);
  });
});

describe('cost: one lit draw, one unlit draw, one of contact shadows, and the people', () => {
  it('every mesh of a set is merged into the kit\'s two, named so the light rig never casts it', () => {
    expect(SRC).toContain("const PREFIX = '__court_';");
    expect(SRC.match(/Mesh\.MergeMeshes\(/g)).toHaveLength(3);                                         // lit, unlit, the partner's name (off)
    expect(SRC.match(/new PBRMaterial\(/g)).toHaveLength(1); expect(SRC.match(/new DynamicTexture\(/g)).toHaveLength(1);   // the one texture is the partner's name (off)
    expect(SRC).not.toMatch(/isPickable = true/);
  });
});
