// Owner 2026-12-26, "teach the check about dark courts": on a place whose sky is black by design (Orbit) the black-screen watchdog judges
// the court's FLOOR when the whole frame reads black. Not a lower threshold and not switched off: a screen that is really black is
// black on the floor too. Every scene that declares nothing is judged exactly as before.
//
// The fixtures are the watchdog's own 64×64 samples, captured on the browser rig by scripts/probes/watchdog-dark/loads.mts (3v3 on a
// phone held sideways, 844×390 at a pixel ratio of 3): the camera's matrix is the one the watchdog judged that sample through.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FLOOR_GRID, MIN_FLOOR_PX, SAMPLE_PX, floorSamplePixels, sampleLuma, watchdogVerdict, type LitFloor,
} from './RenderWatchdog';
import { COURT_LOCATIONS, COURT_LOCATION_IDS } from '../nexus/courtLocations';

interface Fixture { luma: number; rgba: Uint8ClampedArray; viewProj: number[]; frameW: number; frameH: number; floor: LitFloor }
const DIR = join(__dirname, '__fixtures__', 'watchdog');
function fixture(name: string): Fixture {
  const j = JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8')) as { luma: number; rgba: string; viewProj: number[]; frameW: number; frameH: number; floor: LitFloor };
  return { ...j, rgba: new Uint8ClampedArray(Buffer.from(j.rgba, 'base64')) };
}
/** The opening shot of 3v3 on Orbit, court.ownLight 1 and 0: the court lit, the frame mostly space. Both tripped the old check. */
const ORBIT_ON = fixture('orbit-3v3-opening-ownlight1'), ORBIT_OFF = fixture('orbit-3v3-opening-ownlight0');
/** Orbit with the scene really gone black (every mesh hidden on the rig), the same camera. */
const ORBIT_BLACK = fixture('orbit-3v3-forced-black');
/** The control: Venice 3v3's opening shot. */
const VENICE = fixture('venice-3v3-opening');

const BLACK_LUMA = 8;
/** The sum the watchdog made before this change, copied from the old finalFrameLuma, to hold the new one to it bit for bit. */
function oldLuma(d: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  }
  return sum / (64 * 64);
}
const dark = (f: Fixture) => ({ floor: f.floor, viewProj: f.viewProj, frameW: f.frameW, frameH: f.frameH });
const blank = (): Uint8ClampedArray => { const d = new Uint8ClampedArray(SAMPLE_PX * SAMPLE_PX * 4); for (let i = 3; i < d.length; i += 4) d[i] = 255; return d; };
const paint = (d: Uint8ClampedArray, px: readonly number[], v: number): Uint8ClampedArray => { for (const p of px) { d[p * 4] = v; d[p * 4 + 1] = v; d[p * 4 + 2] = v; } return d; };

describe('the fixtures are what they say (controls)', () => {
  it('Orbit\'s opening frames read black as a whole frame, with the court lit in them', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF]) {
      expect(f.rgba.length).toBe(SAMPLE_PX * SAMPLE_PX * 4);
      expect(sampleLuma(f.rgba)).toBeCloseTo(f.luma, 6);
      expect(sampleLuma(f.rgba)).toBeLessThanOrEqual(BLACK_LUMA);
      expect(sampleLuma(f.rgba)).toBeGreaterThan(5);                       // not a black screen: a dark frame
    }
    expect(sampleLuma(ORBIT_BLACK.rgba)).toBeLessThan(1);
    expect(sampleLuma(VENICE.rgba)).toBeGreaterThan(30);
  });
});

describe('a scene that declares nothing, with no frame given, is judged by the rule as it was before the border change', () => {
  it('the whole-frame luma is the old sum, bit for bit', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF, ORBIT_BLACK, VENICE]) expect(sampleLuma(f.rgba)).toBe(oldLuma(f.rgba));
    let s = 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let n = 0; n < 40; n++) { const d = blank(), top = 1 + Math.floor(rnd() * 40); for (let i = 0; i < d.length; i += 4) { d[i] = rnd() * top; d[i + 1] = rnd() * top; d[i + 2] = rnd() * top; } expect(sampleLuma(d)).toBe(oldLuma(d)); }
  });
  it('black when the whole frame is not above 8, and only then (the old rule), with the floor never looked at', () => {
    let s = 99; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    let blacks = 0, cleans = 0;
    for (let n = 0; n < 200; n++) {
      const d = blank(), top = 4 + Math.floor(rnd() * 28); for (let i = 0; i < d.length; i += 4) { d[i] = rnd() * top; d[i + 1] = rnd() * top; d[i + 2] = rnd() * top; }
      const v = watchdogVerdict(d, null);
      expect(v.black).toBe(!(oldLuma(d) > BLACK_LUMA)); expect(v.luma).toBe(oldLuma(d)); expect(v.floor).toBeNull();
      if (v.black) blacks++; else cleans++;
    }
    expect(blacks).toBeGreaterThan(20); expect(cleans).toBeGreaterThan(20);    // both sides of the line were tried
  });
  it('Orbit\'s opening frame on a court that does NOT declare a dark backdrop still trips, as before', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF]) expect(watchdogVerdict(f.rgba, null)).toEqual({ black: true, luma: oldLuma(f.rgba), floor: null });
  });
  it('Venice\'s opening frame does not trip, declared or not', () => {
    expect(watchdogVerdict(VENICE.rgba, null).black).toBe(false);
    expect(watchdogVerdict(VENICE.rgba, dark(ORBIT_ON))).toEqual({ black: false, luma: oldLuma(VENICE.rgba), floor: null });   // a bright frame never reaches the floor rule
  });
});

describe('a dark-on-purpose court', () => {
  it('Orbit\'s opening frame is NOT a black screen: its floor is lit (court.ownLight 1 and 0)', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF]) {
      const v = watchdogVerdict(f.rgba, dark(f));
      expect(v.black).toBe(false);
      expect(v.luma).toBeLessThanOrEqual(BLACK_LUMA);                       // the frame is as dark as it was: it is the judgement that changed
      expect(v.floor!.px).toBeGreaterThanOrEqual(MIN_FLOOR_PX);
      expect(v.floor!.luma).toBeGreaterThan(BLACK_LUMA * 2);                // not a near miss: the lit floor is well clear of the line
    }
  });
  it('a truly black frame is STILL caught: all black, and the rig\'s real black screen', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF]) {
      const v = watchdogVerdict(blank(), dark(f));
      expect(v.black).toBe(true); expect(v.floor!.luma).toBe(0); expect(v.floor!.px).toBeGreaterThanOrEqual(MIN_FLOOR_PX);
    }
    const real = watchdogVerdict(ORBIT_BLACK.rgba, dark(ORBIT_BLACK));
    expect(real.black).toBe(true); expect(real.floor!.luma).toBeLessThan(1);
  });
  it('the SAME threshold on the floor: a floor at 8 is black, just above it is not', () => {
    const px = floorSamplePixels(ORBIT_ON.floor, ORBIT_ON.viewProj, ORBIT_ON.frameW, ORBIT_ON.frameH);
    expect(watchdogVerdict(paint(blank(), px, 8), dark(ORBIT_ON)).black).toBe(true);
    expect(watchdogVerdict(paint(blank(), px, 9), dark(ORBIT_ON)).black).toBe(false);
  });
  it('a black court under a lit sky is caught: stars and a planet do not stand in for the floor', () => {
    const d = new Uint8ClampedArray(ORBIT_ON.rgba), px = floorSamplePixels(ORBIT_ON.floor, ORBIT_ON.viewProj, ORBIT_ON.frameW, ORBIT_ON.frameH);
    paint(d, px, 0);                                                        // the court's materials gone black, everything else as captured
    const v = watchdogVerdict(d, dark(ORBIT_ON));
    expect(v.black).toBe(true); expect(v.floor!.luma).toBe(0);
  });
  it('the floor out of the shot: the whole frame\'s verdict stands (black), as before', () => {
    const away = { ...ORBIT_ON.floor, minX: 500, maxX: 518 };              // the same camera, a floor far off to the side
    const v = watchdogVerdict(ORBIT_ON.rgba, { ...dark(ORBIT_ON), floor: away });
    expect(v.floor!.px).toBeLessThan(MIN_FLOOR_PX); expect(v.black).toBe(true);
    const behind = ORBIT_ON.viewProj.map((x) => -x);                         // every point behind the camera
    expect(floorSamplePixels(ORBIT_ON.floor, behind, ORBIT_ON.frameW, ORBIT_ON.frameH)).toEqual([]);
    expect(watchdogVerdict(ORBIT_ON.rgba, { ...dark(ORBIT_ON), viewProj: behind }).black).toBe(true);
  });
});

describe('floorSamplePixels', () => {
  it('lands inside the band the frame fills in the square sample (CreateScreenshot fits the frame in, centred), each pixel once', () => {
    for (const f of [ORBIT_ON, ORBIT_OFF]) {
      const px = floorSamplePixels(f.floor, f.viewProj, f.frameW, f.frameH);
      expect(new Set(px).size).toBe(px.length);
      expect(px.length).toBeLessThanOrEqual(FLOOR_GRID * FLOOR_GRID);
      const h = Math.round(SAMPLE_PX * f.frameH / f.frameW), top = (SAMPLE_PX - h) / 2;
      for (const p of px) { const y = Math.floor(p / SAMPLE_PX); expect(y).toBeGreaterThanOrEqual(Math.floor(top)); expect(y).toBeLessThan(Math.ceil(top + h)); }
      // and the band is the captured frame's own: the sample's pixels outside it are the empty ones (alpha 0)
      for (let y = 0; y < SAMPLE_PX; y++) expect(f.rgba[(y * SAMPLE_PX + 32) * 4 + 3] > 0, `row ${y}`).toBe(y >= Math.round(top) && y < Math.round(top + h));
    }
  });
  it('a camera straight above the middle of a floor sees it in the middle of the frame', () => {
    // an orthographic look straight down: x → u, z → v, on a square frame
    const floor: LitFloor = { minX: -1, maxX: 1, minZ: -1, maxZ: 1, y: 0 };
    const m = [0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0, 0, 0, 1];      // clip = (x/4, z/4, 0, 1)
    const px = floorSamplePixels(floor, m, 100, 100);
    const xs = px.map((p) => p % SAMPLE_PX), ys = px.map((p) => Math.floor(p / SAMPLE_PX));
    expect(Math.min(...xs)).toBe(24); expect(Math.max(...xs)).toBe(39); expect(Math.min(...ys)).toBe(24); expect(Math.max(...ys)).toBe(39);
    expect(px.length).toBe(16 * 16);
    expect(floorSamplePixels(floor, m, 0, 100)).toEqual([]);
  });
});

describe('who declares it', () => {
  it('Orbit, and only Orbit', () => {
    expect(COURT_LOCATION_IDS.filter((id) => COURT_LOCATIONS[id].darkBackdrop)).toEqual(['orbit']);
  });
  it('NexusVenue tells the watchdog only for a place that says so, with the spec\'s own ground as the floor', () => {
    const src = readFileSync(join(__dirname, 'NexusVenue.ts'), 'utf8');
    expect(src.match(/felDarkBackdrop/g)).toHaveLength(1);
    expect(src).toMatch(/if \(location\?\.darkBackdrop\) \{\s*const b = venueBounds\(spec\);/);
    const wd = readFileSync(join(__dirname, 'RenderWatchdog.ts'), 'utf8');
    expect(wd).toContain('const BLACK_LUMA = 8;');                          // the threshold did not move
    expect(wd).toContain('const STRIKES_BEFORE_RESCUE = 2;');
    expect(wd).toContain('const STRIKES_BEFORE_ERROR = 5;');
    expect(wd).toContain('for (const light of this.scene.lights) light.intensity *= 1.5;');
  });
});
