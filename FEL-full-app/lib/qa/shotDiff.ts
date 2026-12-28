// shotDiff — BLUR, THEN DIFF (quality pass 8, plan #56; docs/QA-GATE-RUNBOOK.md).
//
// Plan #56: "Playwright captures of fixed and rotating camera angles at 1280x800 and 390x844 after every phase, compared
// with the last approved frames." Two captures of a running game are never the same pixels (anti-aliasing, a particle, a
// breath of the idle clip), so an exact diff fails every run and teaches people to ignore it. This blurs both frames first
// (a small box blur: single-pixel noise averages out, a moved prop or a changed light does not), then counts the pixels
// that still differ by more than a threshold. A frame fails when too large a share of it changed.
//
// Pure: RGBA bytes in, numbers out. No file, no PNG decoder (the script does that with pngjs).

export interface Rgba { width: number; height: number; data: Uint8Array | Uint8ClampedArray }

export interface DiffOptions {
  /** Box-blur radius in pixels (0 = no blur). */
  blurRadius: number;
  /** A pixel CHANGED when its blurred luma moved by more than this (0..255). */
  pixelThreshold: number;
  /** The frame FAILS when more than this share of its pixels changed (0..1). */
  maxChangedShare: number;
}

/** assumption: first-cut thresholds, not tuned on real captures (none could be taken in the session that wrote this).
 *  Radius 2 = a 5 x 5 box; 12/255 is about 5 % of the range; 2 % of a 1280x800 frame is a 143 px square. Tune them on the
 *  first two captures of the SAME build: the run-to-run noise of an unchanged game must pass. */
export const DEFAULT_DIFF: DiffOptions = { blurRadius: 2, pixelThreshold: 12, maxChangedShare: 0.02 };

/** Pure: Rec. 601 luma per pixel, alpha ignored (a screenshot is opaque). */
export function toLuma(img: Rgba): Float32Array {
  const n = img.width * img.height;
  if (img.data.length < n * 4) throw new Error(`shotDiff: ${img.data.length} bytes for a ${img.width}x${img.height} RGBA image`);
  const out = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) out[i] = 0.299 * img.data[p] + 0.587 * img.data[p + 1] + 0.114 * img.data[p + 2];
  return out;
}

/** Pure: a separable box blur with clamped edges (two running-sum passes). radius 0 returns a copy. */
export function boxBlur(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(0, Math.floor(radius));
  if (r === 0) return Float32Array.from(src);
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = 2 * r + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + Math.min(width - 1, Math.max(0, k))];
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum / win;
      sum += src[row + Math.min(width - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[Math.min(height - 1, Math.max(0, k)) * width + x];
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / win;
      sum += tmp[Math.min(height - 1, y + r + 1) * width + x] - tmp[Math.max(0, y - r) * width + x];
    }
  }
  return out;
}

export interface DiffResult {
  /** False: the two frames are different sizes, which is a failure by itself (nothing else is computed). */
  sameSize: boolean;
  changedPixels: number;
  changedShare: number;
  /** Largest and mean blurred-luma difference, 0..255. */
  maxDelta: number;
  meanDelta: number;
  pass: boolean;
  /** One byte per pixel: 1 where the pixel changed. Absent when the sizes differ. */
  mask?: Uint8Array;
}

/** Pure: the blur-then-diff of two frames. */
export function diffFrames(a: Rgba, b: Rgba, opts: DiffOptions = DEFAULT_DIFF): DiffResult {
  if (a.width !== b.width || a.height !== b.height) {
    return { sameSize: false, changedPixels: 0, changedShare: 1, maxDelta: 255, meanDelta: 255, pass: false };
  }
  const n = a.width * a.height;
  const la = boxBlur(toLuma(a), a.width, a.height, opts.blurRadius);
  const lb = boxBlur(toLuma(b), b.width, b.height, opts.blurRadius);
  const mask = new Uint8Array(n);
  let changed = 0, max = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(la[i] - lb[i]);
    sum += d;
    if (d > max) max = d;
    if (d > opts.pixelThreshold) { mask[i] = 1; changed++; }
  }
  const share = n ? changed / n : 0;
  return { sameSize: true, changedPixels: changed, changedShare: share, maxDelta: max, meanDelta: n ? sum / n : 0, pass: share <= opts.maxChangedShare, mask };
}

/** Pure: the picture a human opens: the current frame dimmed to grey, the changed pixels in solid red. */
export function diffPicture(current: Rgba, mask: Uint8Array): Uint8Array {
  const n = current.width * current.height;
  const out = new Uint8Array(n * 4);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    if (mask[i]) { out[p] = 255; out[p + 1] = 0; out[p + 2] = 0; }
    else {
      const g = Math.round(0.5 * (0.299 * current.data[p] + 0.587 * current.data[p + 1] + 0.114 * current.data[p + 2]) + 64);
      out[p] = g; out[p + 1] = g; out[p + 2] = g;
    }
    out[p + 3] = 255;
  }
  return out;
}
