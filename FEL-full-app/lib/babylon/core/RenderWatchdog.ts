// RenderWatchdog v2 — fixes the v1 false-positive loop that broke every mode.
// v1 read the framebuffer on an interval (mid-pipeline with post-processing =
// cleared/intermediate buffer = false "black"). v2:
//   1. Samples the FINAL composited output via a tiny CreateScreenshot.
//   2. Arms ONLY while the mode is actually playing (never under the splash).
//   3. Requires consecutive confirmed-black samples before rescue/error.

import { Tools } from '@babylonjs/core';
import type { AbstractEngine, Scene, Camera } from '@babylonjs/core';
import { liftBlackMaterials } from '../scene/LightRig';

const SAMPLE_EVERY_MS = 1000;
const BLACK_LUMA = 8;
const STRIKES_BEFORE_RESCUE = 2;
const STRIKES_BEFORE_ERROR = 5;

// PERF-GUARD (2026-10-06): the sample is not free on a phone. It draws the WebGL canvas into a 2-D canvas, which makes
// the GPU finish the frame and copy it back to the CPU, then encodes and decodes a PNG — once a second for the whole
// session, a regular hitch on exactly the devices the owner asked us to keep cool. A frame that was fine for ten
// seconds running is sampled every fifth tick instead; the first dark sample puts it back on every tick, so a real
// black screen still reaches the rescue within ~5 s and the error within ~10 s.
/** TUNED: clean samples in a row before the watchdog backs off, and how far it backs off. */
export const CLEAN_BEFORE_BACKOFF = 10;
export const BACKOFF_EVERY = 5;
/** Pure: sample on this tick? */
export function watchdogShouldSample(tick: number, cleanStreak: number, strikes: number): boolean {
  if (strikes > 0 || cleanStreak < CLEAN_BEFORE_BACKOFF) return true;
  return tick % BACKOFF_EVERY === 0;
}

// DARK ON PURPOSE (owner 2026-12-26, "teach the check about dark courts"). On the Orbit court the sky is black space, and the opening
// shot of 3v3 is mostly sky: the whole-frame mean read 6–8 with the court fully lit, the watchdog called it a black screen, multiplied
// every light by 1.5 for the rest of the game and, under load, ended the game with "Display problem detected". A place whose backdrop is
// black BY DESIGN declares the floor that must be lit (scene.metadata.felDarkBackdrop, set by NexusVenue from the court location). For
// such a scene — and only when the whole frame has ALREADY read black — the watchdog reads the pixels the floor covers in the same
// sample and judges those against the same BLACK_LUMA. A screen that is really black is black on the floor too, so it is still caught.
// A scene that declares nothing never reaches this code.
/** The world rectangle of a floor that is lit whenever the scene is drawing (metres; y is its height). */
export interface LitFloor { minX: number; maxX: number; minZ: number; maxZ: number; y: number }
/** What a dark-on-purpose scene puts on `scene.metadata.felDarkBackdrop`. */
export interface DarkBackdrop { floor: LitFloor }
/** The sample is SAMPLE_PX × SAMPLE_PX. */
export const SAMPLE_PX = 64;
/** Points tried along each side of the floor (FLOOR_GRID² projections, only on a sample that read black). */
export const FLOOR_GRID = 32;
/** Fewer sample pixels on the floor than this and the floor is not judged: the whole frame's verdict stands, as before. */
export const MIN_FLOOR_PX = 24;

/**
 * Pure: the sample's pixels (indices into the SAMPLE_PX² grid, each once) that the floor covers, seen through `viewProj` (the camera's
 * view × projection, Babylon's row-vector layout) on a frame of frameW × frameH. CreateScreenshot fits the frame INSIDE the square
 * sample, centred, keeping its shape (a wide frame leaves empty bands above and below; since 2026-12-26 they are no longer part of the
 * frame's mean: frameSamplePixels), so the same fit is applied here. Points behind the camera or off the frame are dropped.
 */
export function floorSamplePixels(floor: LitFloor, viewProj: ArrayLike<number>, frameW: number, frameH: number, size = SAMPLE_PX): number[] {
  if (!(frameW > 0) || !(frameH > 0)) return [];
  const m = viewProj, k = Math.min(size / frameW, size / frameH), w = frameW * k, h = frameH * k, ox = (size - w) / 2, oy = (size - h) / 2;
  const seen = new Set<number>();
  for (let i = 0; i < FLOOR_GRID; i++) for (let j = 0; j < FLOOR_GRID; j++) {
    const x = floor.minX + (floor.maxX - floor.minX) * (i + 0.5) / FLOOR_GRID, z = floor.minZ + (floor.maxZ - floor.minZ) * (j + 0.5) / FLOOR_GRID, y = floor.y;
    const cw = x * m[3] + y * m[7] + z * m[11] + m[15];
    if (!(cw > 1e-4)) continue;                                             // behind the camera
    const u = ((x * m[0] + y * m[4] + z * m[8] + m[12]) / cw + 1) / 2, v = (1 - (x * m[1] + y * m[5] + z * m[9] + m[13]) / cw) / 2;
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) continue;                    // off the frame
    const px = Math.floor(ox + u * w), py = Math.floor(oy + v * h);
    if (px < 0 || px >= size || py < 0 || py >= size) continue;
    seen.add(py * size + px);
  }
  return [...seen];
}

// THE EMPTY BORDER (owner 2026-12-26, "ignore the empty border"). The sample is SQUARE and CreateScreenshot fits the frame inside it,
// centred, keeping its shape. Whatever the frame does not cover is empty (alpha 0, so r = g = b = 0) and the mean over the whole square
// counted it as black: a phone's frame (844×390 or 390×844) covers 30 of the 64 rows or columns, a 1440×900 desktop's 40, a 16:9
// one 36. So the luma the watchdog compared with BLACK_LUMA was the frame's own × 0.47 on a phone, × 0.63 and × 0.56 on those
// desktops: "8" was really about 17 of 255 on a phone and 13–14 on a desktop. The mean is now taken over the pixels the frame covers,
// so 8 means 8 of 255 of the picture on every screen. The threshold, the strikes, the rescue and the messages did not move.
/**
 * Pure: the sample's pixels (indices into the size² grid) that a frame of frameW × frameH covers once it is fitted inside the square
 * sample, or null when it covers all of it (a square frame: the caller then makes exactly the sum the watchdog always made).
 * The rows / columns are the ones CreateScreenshot fills: from round(offset) up to round(offset + extent), never fewer than one.
 */
export function frameSamplePixels(frameW: number, frameH: number, size = SAMPLE_PX): number[] | null {
  if (!(frameW > 0) || !(frameH > 0) || !Number.isFinite(frameW) || !Number.isFinite(frameH)) return null;   // nothing known: the whole sample, as before
  const k = Math.min(size / frameW, size / frameH), w = frameW * k, h = frameH * k, ox = (size - w) / 2, oy = (size - h) / 2;
  const span = (o: number, e: number): [number, number] => { const a = Math.max(0, Math.min(size - 1, Math.round(o))); return [a, Math.max(a + 1, Math.min(size, Math.round(o + e)))]; };
  const [x0, x1] = span(ox, w), [y0, y1] = span(oy, h);
  if (x0 === 0 && x1 === size && y0 === 0 && y1 === size) return null;
  const px: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.push(y * size + x);
  return px;
}

/** Pure: Rec. 709 luma (0–255) of an RGBA sample, over the whole of it (`pixels` omitted: exactly the sum the watchdog always made) or over the listed pixels. */
export function sampleLuma(rgba: ArrayLike<number>, pixels?: readonly number[]): number {
  let sum = 0;
  if (!pixels) {
    for (let i = 0; i < rgba.length; i += 4) sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    return sum / (rgba.length / 4);
  }
  if (!pixels.length) return 0;
  for (const p of pixels) { const i = p * 4; sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]; }
  return sum / pixels.length;
}

export interface WatchdogVerdict {
  /** Is this sample a black screen? */
  black: boolean;
  /** The frame's luma: over the pixels the frame covers when the frame's size was given, else over the whole sample. */
  luma: number;
  /** The floor's luma and how many sample pixels it covered; null when the scene declares no dark backdrop, or the frame was not black. */
  floor: { luma: number; px: number } | null;
}

/**
 * Pure: the watchdog's decision on one sample. `dark` = the scene's declaration with the camera it was sampled through; null (every
 * scene but a dark-on-purpose one) is the old rule to the letter: black when the whole frame's luma is not above BLACK_LUMA.
 * `frame` = the size of the frame that was sampled (owner 2026-12-26): the luma is then the mean over the pixels the frame covers,
 * and the floor's pixels are kept to those too. Omitted: the mean over the whole square sample, as it was before that decision
 * (the live watchdog always gives it).
 */
export function watchdogVerdict(rgba: ArrayLike<number>, dark: { floor: LitFloor; viewProj: ArrayLike<number>; frameW: number; frameH: number } | null, frame?: { frameW: number; frameH: number } | null): WatchdogVerdict {
  const size = Math.round(Math.sqrt(rgba.length / 4));
  const covered = frame ? frameSamplePixels(frame.frameW, frame.frameH, size) : null;
  const luma = covered ? sampleLuma(rgba, covered) : sampleLuma(rgba);
  if (luma > BLACK_LUMA) return { black: false, luma, floor: null };
  if (!dark) return { black: true, luma, floor: null };
  let px = floorSamplePixels(dark.floor, dark.viewProj, dark.frameW, dark.frameH, size);
  if (covered) { const on = new Set(covered); px = px.filter((p) => on.has(p)); }   // the floor is judged on the frame's own pixels only
  if (px.length < MIN_FLOOR_PX) return { black: true, luma, floor: { luma: 0, px: px.length } };   // the floor is not in the shot: the whole frame's verdict stands
  const fl = sampleLuma(rgba, px);
  return { black: !(fl > BLACK_LUMA), luma, floor: { luma: fl, px: px.length } };
}

/** What the watchdog last saw (scene.metadata.felWatchdog): read by the probes, never by the game. */
export interface WatchdogSeen {
  samples: number; luma: number;
  /** The mean over the whole square sample, empty border and all: what `luma` was before 2026-12-26 (for the probes' before → after). */
  lumaWholeSample: number;
  /** The size of the frame the last sample was taken from. */
  frame: { frameW: number; frameH: number } | null;
  floor: { luma: number; px: number } | null; black: boolean; strikes: number; rescued: boolean; failed: boolean;
  /** The last sample's pixels, and on a dark-on-purpose scene the camera it was judged through (the tests' fixtures are these). */
  rgba: Uint8ClampedArray | null; view: { viewProj: number[]; frameW: number; frameH: number } | null;
}

export class RenderWatchdog {
  private timer: number | null = null;
  private strikes = 0;
  private rescued = false;
  private sampling = false;
  private tick = 0;
  private clean = 0;
  private readonly seen: WatchdogSeen = { samples: 0, luma: -1, lumaWholeSample: -1, frame: null, floor: null, black: false, strikes: 0, rescued: false, failed: false, rgba: null, view: null };

  constructor(
    private scene: Scene,
    private engine: AbstractEngine,
    private camera: Camera,
    private isPlaying: () => boolean,     // phase gate — v2 requirement
    private onFail: (message: string) => void,
  ) {
    if (scene.metadata && typeof scene.metadata === 'object') (scene.metadata as { felWatchdog?: WatchdogSeen }).felWatchdog = this.seen;
  }

  arm(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => void this.check(), SAMPLE_EVERY_MS);
  }
  disarm(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.strikes = 0;
    this.clean = 0;
  }

  private async check(): Promise<void> {
    if (!this.isPlaying() || this.sampling) return;   // never judge the splash
    if (!watchdogShouldSample(++this.tick, this.clean, this.strikes)) return;   // PERF-GUARD: backed off after a clean run
    this.sampling = true;
    try {
      const v = await this.finalFrameVerdict();
      this.seen.samples++; this.seen.luma = v.luma; this.seen.floor = v.floor; this.seen.black = v.black;
      if (!v.black) { this.strikes = 0; this.seen.strikes = 0; this.clean++; return; }
      this.clean = 0;
      this.strikes++;
      this.seen.strikes = this.strikes;

      if (this.strikes === STRIKES_BEFORE_RESCUE && !this.rescued) {
        this.rescued = true; this.seen.rescued = true;
        console.warn(`[FEL-WATCHDOG] confirmed black output — running rescue (luma ${v.luma.toFixed(2)}${v.floor ? `, lit floor ${v.floor.luma.toFixed(2)} over ${v.floor.px} px` : ''})`);
        const fixed = liftBlackMaterials(this.scene);
        for (const light of this.scene.lights) light.intensity *= 1.5;
        console.warn(`[FEL-WATCHDOG] rescue done (materials fixed: ${fixed})`);
      }
      if (this.strikes >= STRIKES_BEFORE_ERROR) {
        this.disarm(); this.seen.failed = true;
        console.error('[FEL-WATCHDOG] still black after rescue — surfacing error');
        this.onFail('Display problem detected — tap RETRY to reload the arena.');
      }
    } finally {
      this.sampling = false;
    }
  }

  /** The scene's dark-on-purpose declaration with the camera of this sample, or null (every other scene). */
  private darkBackdrop(cam: Camera): Parameters<typeof watchdogVerdict>[1] {
    const d = (this.scene.metadata as { felDarkBackdrop?: DarkBackdrop } | null | undefined)?.felDarkBackdrop;
    if (!d || !d.floor) return null;
    // a copy: the camera moves on before the sample comes back
    return { floor: d.floor, viewProj: Array.from(cam.getTransformationMatrix().m), frameW: this.engine.getRenderWidth(), frameH: this.engine.getRenderHeight() };
  }

  /**
   * The verdict on the FINAL composited frame (includes DefaultRenderingPipeline
   * output) via a 64×64 screenshot — the same pixels the player sees.
   */
  private finalFrameVerdict(): Promise<WatchdogVerdict> {
    const cant: WatchdogVerdict = { black: false, luma: 255, floor: null };
    return new Promise((resolve) => {
      try {
        // PERF-GUARD: the camera the player is looking through. A camera that is not the scene's active one (a replay cut
        // had taken over) makes Babylon render the WHOLE scene again into a target just for this sample.
        const cam = this.scene.activeCamera ?? this.camera;
        const dark = this.darkBackdrop(cam);            // the camera's matrix as the sampled frame was drawn
        const frame = { frameW: this.engine.getRenderWidth(), frameH: this.engine.getRenderHeight() };   // the frame the screenshot fits into the square
        Tools.CreateScreenshot(this.engine, cam, { width: 64, height: 64 }, (dataUrl) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 64; c.height = 64;
            const ctx = c.getContext('2d', { willReadFrequently: true })!;
            ctx.drawImage(img, 0, 0);
            const d = ctx.getImageData(0, 0, 64, 64).data;
            this.seen.rgba = d; this.seen.frame = frame; this.seen.lumaWholeSample = sampleLuma(d); this.seen.view = dark ? { viewProj: dark.viewProj as number[], frameW: dark.frameW, frameH: dark.frameH } : null;
            resolve(watchdogVerdict(d, dark, frame));
          };
          img.onerror = () => resolve(cant);           // never false-positive on decode issues
          img.src = dataUrl;
        });
      } catch {
        resolve(cant);                                  // can't sample → don't judge
      }
    });
  }
}

// WIRING (ModeHarness): create ONCE after load:
//   const wd = new RenderWatchdog(scene, engine, camera, () => phase === 'playing',
//     (m) => setPhase('error', m));
//   wd.arm();   // wd.disarm() in cleanup — replaces the M31 version entirely.
