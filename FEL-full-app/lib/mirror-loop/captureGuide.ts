/**
 * lib/mirror-loop/captureGuide.ts — quality pass 6, item #44: GUIDED CAPTURE SET-UP, pure.
 *
 * Before the first rep, on the live preview: a frame guide (where the body should stand), four live checks, and a "match last
 * time" outline for a rescreen.
 *
 *   fullBody    the framing check's own read (lib/mirror/framing.ts): head and feet in the shot, not too close or far, centred.
 *   level       the phone's roll and lean from its tilt sensor. No sensor, or the browser will not share it: not checked.
 *   light       with mirrorLoop.capturePixels on, the mean brightness of a 32 x 18 grey copy of the preview; off, the framing
 *               check's 'dim' read (landmark visibility, no pixel).
 *   background  with mirrorLoop.capturePixels on, how busy that grey copy is outside the body's box; off, not checked.
 *
 * THE RULE THE PROOF ASKS FOR: every FAILED check shows a clear warning and LOWERS THE TRUST RATING (one step each: none High,
 * one Medium, two or more Low), and NOTHING HERE EVER BLOCKS THE CAPTURE: `captureAllowed` is the literal true, and a check that
 * could not run ('unknown') neither warns nor lowers.
 *
 * NOTHING IS KEPT. The grey copy is read and dropped inside one call; no frame, landmark or brightness is stored or sent. The
 * outline to match is last time's box in this page's memory (three numbers), gone on reload: the Quick Screen saves nothing
 * (lib/screen/no-save.test.ts), so keeping it across visits waits on the owner.
 *
 * Pure: no DOM, no network, no storage.
 */
import { checkFraming, framingLine, type FramingCheck, type FramingFrame, type FramingIssue, type FramingView } from '@/lib/mirror/framing';
import type { TrustLevel } from '@/lib/screen/trust-rows';

export type GuideCheckId = 'fullBody' | 'level' | 'light' | 'background';
export const GUIDE_CHECKS: readonly GuideCheckId[] = ['fullBody', 'level', 'light', 'background'];
export type GuideStatus = 'ok' | 'fail' | 'unknown';
export interface GuideCheck { id: GuideCheckId; label: string; status: GuideStatus; warning: string | null }

export const GUIDE_LABEL: Readonly<Record<GuideCheckId, string>> = {
  fullBody: 'Whole body in the frame', level: 'Phone level', light: 'Enough light', background: 'Plain background',
};

/** assumption: (new) the phone may roll this far from upright before the level check warns. */
export const LEVEL_ROLL_MAX_DEG = 5;
/** assumption: (new) the phone may lean this far back or forward from straight up (a propped phone leans a little). */
export const LEVEL_LEAN_MAX_DEG = 20;
/** assumption: (new) mean brightness (0 to 255) under which the light check warns. */
export const LIGHT_MIN_LUMA = 60;
/** assumption: (new) mean step between neighbouring grey cells (0 to 255) over which the background reads busy. */
export const BACKGROUND_BUSY_MAX = 18;
/** The grey copy's size. Small on purpose: enough for a mean and a busyness, far too coarse to be a picture of anyone. */
export const LUMA_GRID = { width: 32, height: 18 } as const;

export const GUIDE_WARNING = {
  level: 'Stand the phone straight up and level.',
  light: 'Turn on a light or face a window.',
  background: 'Move to a plainer wall, or clear what is behind you.',
} as const;

const FULL_BODY_ISSUES: readonly FramingIssue[] = ['noBody', 'cutOffTop', 'cutOffBottom', 'tooClose', 'tooFar', 'offCentre'];

/** The phone's tilt, as the browser's orientation event gives it (degrees). Upright in portrait: beta 90, gamma 0. */
export interface Tilt { beta: number | null; gamma: number | null }
/** A grey copy of the preview: `width * height` values, 0 to 255, row by row. */
export interface LumaGrid { width: number; height: number; luma: ArrayLike<number> }
/** A box in the frame, 0 to 1. */
export interface Box { x0: number; y0: number; x1: number; y1: number }

export function levelStatus(tilt: Tilt | null | undefined): GuideStatus {
  if (!tilt || typeof tilt.beta !== 'number' || typeof tilt.gamma !== 'number' || !Number.isFinite(tilt.beta) || !Number.isFinite(tilt.gamma)) return 'unknown';
  return Math.abs(tilt.gamma) <= LEVEL_ROLL_MAX_DEG && Math.abs(tilt.beta - 90) <= LEVEL_LEAN_MAX_DEG ? 'ok' : 'fail';
}

const validGrid = (g: LumaGrid | null | undefined): g is LumaGrid => !!g && g.width > 1 && g.height > 1 && g.luma.length === g.width * g.height;

export function meanLuma(g: LumaGrid): number {
  let sum = 0;
  for (let i = 0; i < g.luma.length; i++) sum += g.luma[i];
  return sum / g.luma.length;
}

/** The mean step between neighbouring cells that are both outside `body` (the whole grid when there is no box). */
export function busyness(g: LumaGrid, body: Box | null): number | null {
  const inside = (x: number, y: number): boolean => !!body && (x + 0.5) / g.width >= body.x0 && (x + 0.5) / g.width <= body.x1 && (y + 0.5) / g.height >= body.y0 && (y + 0.5) / g.height <= body.y1;
  let sum = 0, n = 0;
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
    if (inside(x, y)) continue;
    const v = g.luma[y * g.width + x];
    if (x + 1 < g.width && !inside(x + 1, y)) { sum += Math.abs(v - g.luma[y * g.width + x + 1]); n++; }
    if (y + 1 < g.height && !inside(x, y + 1)) { sum += Math.abs(v - g.luma[(y + 1) * g.width + x]); n++; }
  }
  return n ? sum / n : null;
}

/** The body's box from a pose frame (the landmarks the camera can see), or null. */
export function bodyBox(frame: FramingFrame | null | undefined): Box | null {
  const pts = (frame?.landmarks ?? []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) >= 0.5);
  if (pts.length < 4) return null;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return {
    x0: clamp(Math.min(...pts.map((p) => p.x))), y0: clamp(Math.min(...pts.map((p) => p.y))),
    x1: clamp(Math.max(...pts.map((p) => p.x))), y1: clamp(Math.max(...pts.map((p) => p.y))),
  };
}

export interface GuideInput {
  framing: FramingCheck | null;
  tilt?: Tilt | null;
  /** Only when mirrorLoop.capturePixels is on; null otherwise. */
  grid?: LumaGrid | null;
  body?: Box | null;
}

export interface GuideState {
  checks: GuideCheck[];
  /** The warnings to show, one per failed check, in check order. */
  warnings: string[];
  failed: number;
  trust: TrustLevel;
  /** Always true: a failed check warns and lowers the trust; it never blocks the capture. */
  captureAllowed: true;
}

/** One step down per failed check. */
export function guideTrust(failed: number): TrustLevel {
  return failed <= 0 ? 'high' : failed === 1 ? 'medium' : 'low';
}

const TRUST_RANK: Record<TrustLevel, number> = { high: 2, medium: 1, low: 0 };
/** A measure's trust once the set-up is counted: never higher than the set-up's own. */
export const capTrust = (level: TrustLevel, guide: TrustLevel): TrustLevel => (TRUST_RANK[guide] < TRUST_RANK[level] ? guide : level);

export function guideState(input: GuideInput): GuideState {
  const f = input.framing;
  const bodyIssue = f ? f.issues.find((i) => FULL_BODY_ISSUES.includes(i)) ?? null : null;
  const full: GuideStatus = !f ? 'unknown' : bodyIssue ? 'fail' : 'ok';
  const level = levelStatus(input.tilt);
  const grid = validGrid(input.grid) ? input.grid : null;
  const light: GuideStatus = grid ? (meanLuma(grid) < LIGHT_MIN_LUMA ? 'fail' : 'ok') : !f ? 'unknown' : f.issues.includes('dim') ? 'fail' : 'ok';
  const busy = grid ? busyness(grid, input.body ?? null) : null;
  const background: GuideStatus = busy === null ? 'unknown' : busy > BACKGROUND_BUSY_MAX ? 'fail' : 'ok';
  const warn: Record<GuideCheckId, string> = {
    fullBody: bodyIssue ? framingLine(bodyIssue) : '', level: GUIDE_WARNING.level, light: GUIDE_WARNING.light, background: GUIDE_WARNING.background,
  };
  const status: Record<GuideCheckId, GuideStatus> = { fullBody: full, level, light, background };
  const checks = GUIDE_CHECKS.map((id): GuideCheck => ({ id, label: GUIDE_LABEL[id], status: status[id], warning: status[id] === 'fail' ? warn[id] : null }));
  const failed = checks.filter((c) => c.status === 'fail').length;
  return { checks, warnings: checks.flatMap((c) => (c.warning ? [c.warning] : [])), failed, trust: guideTrust(failed), captureAllowed: true };
}

/** The guide for one live frame: the framing check run for the view, then the four checks. */
export function guideForFrame(frame: FramingFrame | null, view: FramingView, extra: Pick<GuideInput, 'tilt' | 'grid'> = {}): GuideState {
  const framing = frame ? checkFraming(frame, view) : null;
  return guideState({ framing, tilt: extra.tilt, grid: extra.grid, body: bodyBox(frame) });
}

// ── the frame guide and the "match last time" outline ──

/** Where the body should stand when there is no last time: centred, filling the middle of the framing check's own range. */
export const DEFAULT_OUTLINE: Box = { x0: 0.3, y0: 0.14, x1: 0.7, y1: 0.86 };
/** assumption: (new) how far (share of the frame) each edge of the body's box may sit from last time's and still match. */
export const MATCH_TOLERANCE = 0.08;

export const OUTLINE_COPY = {
  first: 'Stand inside the frame.',
  match: 'Stand where you stood last time.',
  matched: 'Same spot as last time.',
} as const;

export interface Outline { box: Box; fromLast: boolean; line: string }
/** The outline to draw: last time's box when this page remembers one, else the default frame guide. */
export function matchOutline(last: Box | null | undefined): Outline {
  const ok = !!last && [last.x0, last.y0, last.x1, last.y1].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) && last.x1 > last.x0 && last.y1 > last.y0;
  return ok ? { box: last!, fromLast: true, line: OUTLINE_COPY.match } : { box: DEFAULT_OUTLINE, fromLast: false, line: OUTLINE_COPY.first };
}
/** Whether the body stands where the outline is (every edge within MATCH_TOLERANCE). */
export function matchesOutline(body: Box | null, outline: Box): boolean {
  if (!body) return false;
  return (['x0', 'y0', 'x1', 'y1'] as const).every((k) => Math.abs(body[k] - outline[k]) <= MATCH_TOLERANCE + 1e-9);
}

/** Last time's box, in this page's memory only (a reload forgets it; nothing is written anywhere). */
let lastBox: Box | null = null;
export const rememberOutline = (box: Box | null): void => { if (box) lastBox = { ...box }; };
export const rememberedOutline = (): Box | null => lastBox;
export const forgetOutline = (): void => { lastBox = null; };

/** A grey copy from RGBA pixels (already scaled to LUMA_GRID by the caller). Rec. 601 weights. */
export function lumaFromRgba(rgba: ArrayLike<number>, width: number, height: number): LumaGrid | null {
  if (rgba.length !== width * height * 4) return null;
  const luma = new Array<number>(width * height);
  for (let i = 0; i < width * height; i++) luma[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return { width, height, luma };
}
