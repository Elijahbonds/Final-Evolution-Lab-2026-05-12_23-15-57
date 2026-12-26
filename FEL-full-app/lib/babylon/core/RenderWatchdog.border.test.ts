// Owner 2026-12-26, "ignore the empty border": the black-screen watchdog's sample is a square, the frame is fitted inside it, and
// what the frame does not cover is empty. The mean over the whole square counted that as black, so "8" was about 17 of 255 on a phone
// and 13–14 on a desktop. The mean is now taken over the pixels the frame covers. The threshold (8), the strikes, the rescue and the
// messages did not move, and the dark-court rule (RenderWatchdog.darkCourt.test.ts) is as it was.
//
// The fixtures are the watchdog's own 64×64 samples from the browser rig (scripts/probes/watchdog-dark/border.mts and loads.mts):
// the pixels, the size of the frame they were taken from, and the two means.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE_PX, MIN_FLOOR_PX, frameSamplePixels, floorSamplePixels, sampleLuma, watchdogVerdict, type LitFloor } from './RenderWatchdog';

interface Fixture { rgba: Uint8ClampedArray; frameW: number; frameH: number; viewProj?: number[]; floor?: LitFloor }
const DIR = join(__dirname, '__fixtures__', 'watchdog');
function fixture(name: string): Fixture {
  const j = JSON.parse(readFileSync(join(DIR, `${name}.json`), 'utf8')) as { rgba: string; frameW: number; frameH: number; viewProj?: number[]; floor?: LitFloor };
  return { ...j, rgba: new Uint8ClampedArray(Buffer.from(j.rgba, 'base64')) };
}
const BLACK_LUMA = 8;
/** The sum the watchdog made before 2026-12-26 (the whole square, the empty border counted as black). */
function oldLuma(d: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return sum / (64 * 64);
}
const frame = (f: Fixture) => ({ frameW: f.frameW, frameH: f.frameH });
/** The sample's pixels that are not empty (alpha above 0): what CreateScreenshot really filled. */
const filled = (f: Fixture): number[] => { const px: number[] = []; for (let i = 0; i < SAMPLE_PX * SAMPLE_PX; i++) if (f.rgba[i * 4 + 3] > 0) px.push(i); return px; };
const blankIn = (frameW: number, frameH: number, v = 0): Uint8ClampedArray => { const d = new Uint8ClampedArray(SAMPLE_PX * SAMPLE_PX * 4); for (const p of frameSamplePixels(frameW, frameH) ?? Array.from({ length: SAMPLE_PX * SAMPLE_PX }, (_, i) => i)) { d[p * 4] = v; d[p * 4 + 1] = v; d[p * 4 + 2] = v; d[p * 4 + 3] = 255; } return d; };

// phones, letterboxed: a phone held sideways and upright
const ORBIT_SIDE = fixture('orbit-3v3-opening-ownlight1'), ORBIT_SIDE_0 = fixture('orbit-3v3-opening-ownlight0'), VENICE_SIDE = fixture('venice-3v3-opening');
const ORBIT_UP = fixture('border-portrait-orbit-3v3'), ROOFTOP_UP = fixture('border-portrait-threepoint-rooftop');
const BLACK_SIDE = fixture('border-landscape-forced-black'), BLACK_UP = fixture('border-portrait-forced-black'), ORBIT_BLACK_SIDE = fixture('orbit-3v3-forced-black');
const DESKTOP = fixture('border-desktop-orbit-3v3');
const SQUARE = fixture('border-square-venice-3v3'), SQUARE_ORBIT = fixture('border-square-orbit-3v3');
const PHONES = [ORBIT_SIDE, ORBIT_SIDE_0, VENICE_SIDE, ORBIT_UP, ROOFTOP_UP, BLACK_SIDE, BLACK_UP, ORBIT_BLACK_SIDE];

describe('the fixtures are what they say (controls)', () => {
  it('a phone\'s frame fills under half of the square sample; a 1440×900 desktop\'s five eighths; a square frame all of it', () => {
    for (const f of PHONES) { const share = filled(f).length / (SAMPLE_PX * SAMPLE_PX); expect(share).toBeGreaterThan(0.44); expect(share).toBeLessThan(0.49); }
    expect(filled(DESKTOP).length / (SAMPLE_PX * SAMPLE_PX)).toBeCloseTo(0.625, 3);
    for (const f of [SQUARE, SQUARE_ORBIT]) { expect(f.frameW).toBe(f.frameH); expect(filled(f).length).toBe(SAMPLE_PX * SAMPLE_PX); }
    expect(ORBIT_UP.frameH).toBeGreaterThan(ORBIT_UP.frameW); expect(BLACK_UP.frameH).toBeGreaterThan(BLACK_UP.frameW);        // upright
    expect(ORBIT_SIDE.frameW).toBeGreaterThan(ORBIT_SIDE.frameH); expect(BLACK_SIDE.frameW).toBeGreaterThan(BLACK_SIDE.frameH);  // sideways
  });
  it('the empty border is empty: every pixel outside the frame is r = g = b = 0 with no alpha', () => {
    for (const f of [...PHONES, DESKTOP]) {
      const on = new Set(filled(f));
      for (let i = 0; i < SAMPLE_PX * SAMPLE_PX; i++) if (!on.has(i)) expect(f.rgba[i * 4] + f.rgba[i * 4 + 1] + f.rgba[i * 4 + 2] + f.rgba[i * 4 + 3]).toBe(0);
    }
  });
});

describe('frameSamplePixels: the pixels the frame covers', () => {
  it('names exactly the pixels the screenshot filled, on every captured frame (sideways, upright, desktop)', () => {
    for (const f of [...PHONES, DESKTOP]) expect(frameSamplePixels(f.frameW, f.frameH)).toEqual(filled(f));
  });
  it('a square frame covers the whole sample: null, so the old sum is made', () => {
    for (const n of [1, 64, 130, 600, 2048]) expect(frameSamplePixels(n, n)).toBeNull();
    expect(frameSamplePixels(SQUARE.frameW, SQUARE.frameH)).toBeNull();
  });
  it('a wide frame is a band of rows, a tall one a band of columns, centred; a size it cannot read is the whole sample', () => {
    const wide = frameSamplePixels(844, 390)!, tall = frameSamplePixels(390, 844)!;
    expect(wide.length).toBe(64 * 30); expect(tall.length).toBe(30 * 64);
    expect([Math.floor(wide[0] / 64), Math.floor(wide[wide.length - 1] / 64)]).toEqual([17, 46]);
    expect([Math.min(...tall.map((p) => p % 64)), Math.max(...tall.map((p) => p % 64))]).toEqual([17, 46]);
    expect(frameSamplePixels(1440, 900)!.length).toBe(64 * 40);
    expect(frameSamplePixels(1280, 720)!.length).toBe(64 * 36);
    expect(frameSamplePixels(10000, 1)!.length).toBe(64);                                  // never fewer than one row
    for (const [w, h] of [[0, 100], [100, 0], [-1, 5], [NaN, 5], [Infinity, 5]]) expect(frameSamplePixels(w, h)).toBeNull();
  });
});

describe('a square frame is judged exactly as before', () => {
  it('its luma is bit for bit the old value', () => {
    for (const f of [SQUARE, SQUARE_ORBIT]) {
      const v = watchdogVerdict(f.rgba, null, frame(f));
      expect(v.luma).toBe(oldLuma(f.rgba));
      expect(v).toEqual(watchdogVerdict(f.rgba, null));
      expect(v.black).toBe(!(oldLuma(f.rgba) > BLACK_LUMA));
    }
    let s = 777; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let n = 0; n < 60; n++) {
      const d = blankIn(512, 512), top = 2 + Math.floor(rnd() * 30); for (let i = 0; i < d.length; i += 4) { d[i] = rnd() * top; d[i + 1] = rnd() * top; d[i + 2] = rnd() * top; }
      const v = watchdogVerdict(d, null, { frameW: 512, frameH: 512 });
      expect(v.luma).toBe(oldLuma(d)); expect(v.black).toBe(!(oldLuma(d) > BLACK_LUMA));
    }
  });
  it('with no frame given the verdict is the old one, whatever the sample (the pure rule without the decision)', () => {
    for (const f of [...PHONES, DESKTOP]) expect(watchdogVerdict(f.rgba, null).luma).toBe(oldLuma(f.rgba));
  });
});

describe('a letterboxed frame: the border is no longer counted as black', () => {
  it('the luma is the mean of the frame\'s own pixels: the old value over the share of the sample the frame fills', () => {
    for (const f of [...PHONES, DESKTOP]) {
      const v = watchdogVerdict(f.rgba, null, frame(f)), share = filled(f).length / (SAMPLE_PX * SAMPLE_PX);
      expect(v.luma).toBeCloseTo(oldLuma(f.rgba) / share, 9);
      expect(v.luma).toBe(sampleLuma(f.rgba, filled(f)));
    }
    // a phone's reading roughly doubles (× 2.13); a 1440×900 desktop's goes up × 1.6
    expect(watchdogVerdict(VENICE_SIDE.rgba, null, frame(VENICE_SIDE)).luma / oldLuma(VENICE_SIDE.rgba)).toBeCloseTo(64 / 30, 6);
    expect(watchdogVerdict(ORBIT_UP.rgba, null, frame(ORBIT_UP)).luma / oldLuma(ORBIT_UP.rgba)).toBeCloseTo(64 / 30, 6);
    expect(watchdogVerdict(DESKTOP.rgba, null, frame(DESKTOP)).luma / oldLuma(DESKTOP.rgba)).toBeCloseTo(64 / 40, 6);
  });
  it('BLACK STAYS BLACK: the rig\'s real black screens, sideways and upright, and an all-black frame of any shape', () => {
    for (const f of [BLACK_SIDE, BLACK_UP, ORBIT_BLACK_SIDE]) {
      const v = watchdogVerdict(f.rgba, null, frame(f));
      expect(v.black).toBe(true); expect(v.luma).toBeLessThan(1);
    }
    for (const [w, h] of [[844, 390], [390, 844], [1440, 900], [1280, 720], [600, 600], [2532, 1170]]) {
      expect(watchdogVerdict(blankIn(w, h, 0), null, { frameW: w, frameH: h })).toEqual({ black: true, luma: 0, floor: null });
    }
  });
  it('THE SAME LINE ON EVERY SCREEN: a frame at 8 of 255 is black and at 9 is not, on a phone either way up, a desktop and a square', () => {
    for (const [w, h] of [[844, 390], [390, 844], [1440, 900], [1280, 720], [600, 600]]) {
      expect(watchdogVerdict(blankIn(w, h, 8), null, { frameW: w, frameH: h }).black, `${w}x${h} at 8`).toBe(true);
      expect(watchdogVerdict(blankIn(w, h, 9), null, { frameW: w, frameH: h }).black, `${w}x${h} at 9`).toBe(false);
    }
    // before, the same picture at 9 … 17 of 255 was called black on a phone, and at 9 … 12 on a 1440×900 desktop
    expect(watchdogVerdict(blankIn(844, 390, 17), null).black).toBe(true); expect(watchdogVerdict(blankIn(844, 390, 18), null).black).toBe(false);
    expect(watchdogVerdict(blankIn(1440, 900, 12), null).black).toBe(true); expect(watchdogVerdict(blankIn(1440, 900, 13), null).black).toBe(false);
  });
  it('a dim but lit phone frame that tripped ONLY because of the border no longer does (Orbit\'s opening shot of 3v3, sideways)', () => {
    for (const f of [ORBIT_SIDE, ORBIT_SIDE_0]) {
      expect(oldLuma(f.rgba)).toBeLessThanOrEqual(BLACK_LUMA);                                       // it tripped
      expect(watchdogVerdict(f.rgba, null).black).toBe(true);
      const v = watchdogVerdict(f.rgba, null, frame(f));                                             // no dark-court declaration needed
      expect(v.black).toBe(false); expect(v.luma).toBeGreaterThan(12); expect(v.floor).toBeNull();
    }
  });
  it('the lit frames stay clear, upright too (Orbit, and the 3-Point contest on Night Rooftop)', () => {
    for (const f of [ORBIT_UP, ROOFTOP_UP, VENICE_SIDE, DESKTOP]) expect(watchdogVerdict(f.rgba, null, frame(f)).black).toBe(false);
  });
});

describe('the dark-court rule still holds with the border ignored', () => {
  const dark = (f: Fixture) => ({ floor: f.floor!, viewProj: f.viewProj!, frameW: f.frameW, frameH: f.frameH });
  /** Orbit's opening frame made dimmer, as a slower phone's thin stars and lines fade: the frame under the line, the floor lit. */
  const dimmed = (f: Fixture, k: number): Uint8ClampedArray => { const d = new Uint8ClampedArray(f.rgba); for (let i = 0; i < d.length; i += 4) { d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; } return d; };
  it('a frame that is black by design is still judged by its lit floor, and clears', () => {
    const d = dimmed(ORBIT_SIDE, 0.4), v = watchdogVerdict(d, dark(ORBIT_SIDE), frame(ORBIT_SIDE));
    expect(v.luma).toBeLessThanOrEqual(BLACK_LUMA);                                                  // the frame itself, border ignored, reads black
    expect(watchdogVerdict(d, null, frame(ORBIT_SIDE)).black).toBe(true);                            // undeclared it would trip
    expect(v.black).toBe(false); expect(v.floor!.px).toBeGreaterThanOrEqual(MIN_FLOOR_PX); expect(v.floor!.luma).toBeGreaterThan(BLACK_LUMA);
  });
  it('the floor is read on the same pixels as before (they were always inside the frame)', () => {
    for (const f of [ORBIT_SIDE, ORBIT_SIDE_0]) {
      const px = floorSamplePixels(f.floor!, f.viewProj!, f.frameW, f.frameH), on = new Set(frameSamplePixels(f.frameW, f.frameH)!);
      expect(px.every((p) => on.has(p))).toBe(true);
      const d = dimmed(f, 0.4);
      expect(watchdogVerdict(d, dark(f), frame(f)).floor).toEqual(watchdogVerdict(d, dark(f)).floor);
    }
  });
  it('a truly black Orbit is still caught, floor and all', () => {
    const v = watchdogVerdict(ORBIT_BLACK_SIDE.rgba, dark(ORBIT_BLACK_SIDE), frame(ORBIT_BLACK_SIDE));
    expect(v.black).toBe(true); expect(v.floor!.luma).toBeLessThan(1);
    const all = watchdogVerdict(blankIn(ORBIT_SIDE.frameW, ORBIT_SIDE.frameH, 0), dark(ORBIT_SIDE), frame(ORBIT_SIDE));
    expect(all.black).toBe(true); expect(all.floor!.luma).toBe(0);
  });
});

describe('what did not move', () => {
  it('the threshold, the strikes, the rescue and the messages; and the live watchdog gives the frame\'s size', () => {
    const wd = readFileSync(join(__dirname, 'RenderWatchdog.ts'), 'utf8');
    for (const s of ['const BLACK_LUMA = 8;', 'const STRIKES_BEFORE_RESCUE = 2;', 'const STRIKES_BEFORE_ERROR = 5;', 'const SAMPLE_EVERY_MS = 1000;',
      'for (const light of this.scene.lights) light.intensity *= 1.5;', "this.onFail('Display problem detected — tap RETRY to reload the arena.');",
      "console.error('[FEL-WATCHDOG] still black after rescue — surfacing error');", '[FEL-WATCHDOG] confirmed black output — running rescue']) expect(wd, s).toContain(s);
    expect(wd).toContain('resolve(watchdogVerdict(d, dark, frame));');
    expect(wd).toContain('const frame = { frameW: this.engine.getRenderWidth(), frameH: this.engine.getRenderHeight() };');
  });
});
