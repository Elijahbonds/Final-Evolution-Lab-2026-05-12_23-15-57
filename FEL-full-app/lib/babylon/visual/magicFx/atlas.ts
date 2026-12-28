/**
 * THE EFFECTS SHEET (lane/magic-fx): every shape the kit draws, painted by code on one sheet, so all of it is two draws (batch.ts). The shapes are white
 * with alpha; the vertices carry the colour. A cell is 128 px on a computer and 64 on a phone (1024² and 512², 5.3 and 1.3 MB with mips); nothing is downloaded.
 *
 * Pure but for `mountAtlas`: a test hands `paintAtlas` a recording context.
 */
import { DynamicTexture, RawTexture, Texture, type Scene } from '@babylonjs/core';

export type Ctx = CanvasRenderingContext2D;
/** The sheet is 8 × 8 cells. */
export const GRID = 8;
/** [column, row, width, height] in cells. */
export const CELLS = {
  dot: [0, 0, 1, 1], solid: [1, 0, 1, 1], star: [2, 0, 1, 1], ring: [3, 0, 1, 1], flameA: [4, 0, 1, 1], flameB: [5, 0, 1, 1], smokeA: [6, 0, 1, 1], smokeB: [7, 0, 1, 1],
  crescent: [0, 1, 1, 1], line: [1, 1, 1, 1], comet: [2, 1, 1, 1], drop: [3, 1, 1, 1], hex: [4, 1, 1, 1], flake: [5, 1, 1, 1], tendril: [6, 1, 1, 1], chip: [7, 1, 1, 1],
  energy: [0, 2, 4, 1], foam: [4, 2, 4, 1],
  crack: [0, 3, 2, 2], frost: [2, 3, 2, 2], scorch: [4, 3, 2, 2], ripple: [6, 3, 2, 2],
  swirl: [0, 5, 2, 2], sigil: [2, 5, 2, 2], dial: [4, 5, 2, 2], pool: [6, 5, 2, 2],
  fang: [0, 7, 1, 1], guard: [1, 7, 1, 1], tongue: [2, 7, 1, 1], orb: [3, 7, 1, 1], leaf: [4, 7, 1, 1], rays: [5, 7, 1, 1], mote: [6, 7, 1, 1], burst: [7, 7, 1, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type Tile = keyof typeof CELLS;
export const TILE_NAMES = Object.keys(CELLS) as Tile[];

/** Each tile's place in texture space [u0, v0, u1, v1], v up, held 1.5% of a cell inside so the small mips do not bleed. The painted top is v1. */
export const UV: Readonly<Record<Tile, readonly [number, number, number, number]>> = Object.fromEntries(TILE_NAMES.map((t) => {
  const [c, r, w, h] = CELLS[t], k = 0.02;
  return [t, [(c + k) / GRID, 1 - (r + h - k) / GRID, (c + w - k) / GRID, 1 - (r + k) / GRID] as const];
})) as unknown as Readonly<Record<Tile, readonly [number, number, number, number]>>;

const rng = (seed: number) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const W = (a: number): string => `rgba(255,255,255,${a})`;
const TAU = Math.PI * 2;

/** One tile, painted in a box of w × h with its corner at 0,0. */
export function paintTile(c: Ctx, t: Tile, w: number, h: number): void {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2;
  const radial = (stops: [number, number][], r = R, x = cx, y = cy): void => {
    const g = c.createRadialGradient(x, y, 0, x, y, r); for (const [o, a] of stops) g.addColorStop(o, W(a)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const ringOf = (r: number, wd: number, a: number, from = 0, to = TAU): void => {
    for (const [k, b] of [[3.2, 0.16], [1.8, 0.35], [1, 1]] as const) { c.strokeStyle = W(a * b); c.lineWidth = wd * k; c.beginPath(); c.arc(cx, cy, r, from, to); c.stroke(); }
  };
  /** A sliver from (x, y) along `ang`: pointed at both ends, or square at the root. */
  const spike = (x: number, y: number, ang: number, len: number, hw: number, a0: number, a1: number, belly = 0.3): void => {
    const dx = Math.cos(ang), dy = Math.sin(ang), g = c.createLinearGradient(x, y, x + dx * len, y + dy * len); g.addColorStop(0, W(a0)); g.addColorStop(1, W(a1)); c.fillStyle = g;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * len * belly - dy * hw, y + dy * len * belly + dx * hw); c.lineTo(x + dx * len, y + dy * len); c.lineTo(x + dx * len * belly + dy * hw, y + dy * len * belly - dx * hw); c.closePath(); c.fill();
  };
  c.lineCap = 'round'; c.lineJoin = 'round';
  switch (t) {
    case 'dot': radial([[0, 1], [0.25, 0.72], [0.55, 0.24], [1, 0]]); break;
    case 'mote': radial([[0, 1], [0.35, 1], [0.6, 0.35], [1, 0]], R * 0.8); break;
    case 'orb': radial([[0, 1], [0.72, 1], [0.84, 0.75], [1, 0]], R * 0.96); break;
    case 'solid': c.fillStyle = W(1); c.fillRect(0, 0, w, h); break;
    case 'star': {
      for (let k = 0; k < 4; k++) spike(cx, cy, k * Math.PI / 2, R * 0.98, R * 0.09, 1, 0, 0.14);
      for (let k = 0; k < 4; k++) spike(cx, cy, Math.PI / 4 + k * Math.PI / 2, R * 0.5, R * 0.06, 0.8, 0, 0.16);
      radial([[0, 1], [0.3, 0.85], [1, 0]], R * 0.36); break;
    }
    case 'burst': {   // a hand-cut impact: uneven slivers out of a small hot core, never a round flash
      const r = rng(41); for (let k = 0; k < 15; k++) { const a = (k + r() * 0.6) / 15 * TAU, l = R * (0.45 + r() * 0.52); spike(cx + Math.cos(a) * R * 0.12, cy + Math.sin(a) * R * 0.12, a, l, R * (0.035 + r() * 0.05), 1, 0.15, 0.22); }
      radial([[0, 1], [0.45, 0.9], [1, 0]], R * 0.3); break;
    }
    case 'rays': { const r = rng(9); for (let k = 0; k < 12; k++) spike(cx, cy, k / 12 * TAU, R * (k % 2 ? 0.62 : 0.97) * (0.9 + r() * 0.1), R * 0.045, 0.95, 0, 0.55); radial([[0, 0.9], [1, 0]], R * 0.3); break; }
    case 'ring': ringOf(R * 0.8, R * 0.055, 1); break;
    case 'guard': {   // a shield's edge: a third of a ring, thick in the middle and gone at the ends, with a second fainter one inside
      for (let k = -14; k <= 14; k++) { const a = -Math.PI / 2 + k / 14 * 1.15, f = Math.cos(k / 14 * Math.PI / 2); for (const [r, s] of [[0.86, 1], [0.66, 0.45]] as const) { c.fillStyle = W(f * s * 0.9); c.beginPath(); c.arc(cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r, R * (0.02 + 0.05 * f) * s + 0.4, 0, TAU); c.fill(); } }
      break;
    }
    case 'flameA': case 'flameB': {   // a tongue: root at the bottom, its tip curling; three nested copies, the inside brightest
      const lean = t === 'flameA' ? 0.2 : -0.28;
      for (const [k, a] of [[1, 0.6], [0.74, 0.75], [0.46, 1]] as const) {
        const bw = w * 0.36 * k, bot = h * 0.97, top = h * (1 - 0.95 * k), mid = h * (1 - 0.36 * k), tx = cx + lean * w * k;
        const g = c.createLinearGradient(0, bot, 0, top); g.addColorStop(0, W(0)); g.addColorStop(0.12, W(a)); g.addColorStop(0.7, W(a * 0.9)); g.addColorStop(1, W(a * 0.4)); c.fillStyle = g;
        c.beginPath(); c.moveTo(cx, bot); c.bezierCurveTo(cx - bw * 1.3, bot - h * 0.04, cx - bw * 1.2, mid, cx - bw * 0.25, h * (1 - 0.66 * k)); c.quadraticCurveTo(cx + lean * w * 0.2 * k, h * (1 - 0.8 * k), tx, top);
        c.quadraticCurveTo(tx + bw * 0.1, h * (1 - 0.7 * k), cx + bw * 0.75, h * (1 - 0.5 * k)); c.bezierCurveTo(cx + bw * 1.4, mid, cx + bw * 1.1, bot - h * 0.03, cx, bot); c.closePath(); c.fill();
      }
      break;
    }
    case 'smokeA': case 'smokeB': {   // lobes with a lit edge, so a puff has a shape and is not a grey ball
      const r = rng(t === 'smokeA' ? 5 : 23); for (let i = 0; i < 13; i++) { const a = r() * TAU, d = r() * R * 0.5, q = R * (0.2 + r() * 0.24); radial([[0, 0.5], [0.7, 0.34], [1, 0]], q, cx + Math.cos(a) * d, cy + Math.sin(a) * d); } break;
    }
    case 'crescent': {   // a blade of wind: a thin sickle, sharp outside and soft inside
      for (const [k, a] of [[1, 0.4], [0.6, 0.6], [0.3, 1]] as const) { c.fillStyle = W(a); c.beginPath(); c.arc(cx, cy + R * 0.12, R * 0.84, Math.PI * 1.08, Math.PI * 1.92); c.quadraticCurveTo(cx, cy - R * (1.24 - 0.52 * k), cx - Math.cos(Math.PI * 0.08) * R * 0.84, cy + R * 0.12 - Math.sin(Math.PI * 0.08) * R * 0.84); c.closePath(); c.fill(); }
      break;
    }
    case 'line': { for (let y = 0; y < h; y++) { const d = Math.abs(y + 0.5 - cy) / cy; c.fillStyle = W(d < 0.22 ? 1 : Math.pow(Math.max(0, 1 - (d - 0.22) / 0.78), 2.4)); c.fillRect(0, y, w, 1); } break; }
    case 'comet': { for (let x = 0; x < w; x++) { const u = x / (w - 1), a = Math.pow(1 - u, 1.4), hw = cy * (0.9 - 0.75 * u) * Math.min(1, Math.sqrt(u * 9)); const g = c.createLinearGradient(0, cy - hw, 0, cy + hw); g.addColorStop(0, W(0)); g.addColorStop(0.35, W(a * 0.8)); g.addColorStop(0.5, W(a)); g.addColorStop(0.65, W(a * 0.8)); g.addColorStop(1, W(0)); c.fillStyle = g; c.fillRect(x, cy - hw, 1.2, hw * 2); } break; }
    case 'drop': { const g = c.createLinearGradient(0, h * 0.05, 0, h * 0.95); g.addColorStop(0, W(0.5)); g.addColorStop(0.6, W(1)); g.addColorStop(1, W(0.9)); c.fillStyle = g; c.beginPath(); c.moveTo(cx, h * 0.04); c.bezierCurveTo(cx + w * 0.06, h * 0.34, cx + w * 0.32, h * 0.46, cx + w * 0.3, h * 0.68); c.arc(cx, h * 0.67, w * 0.3, 0, Math.PI); c.bezierCurveTo(cx - w * 0.32, h * 0.46, cx - w * 0.06, h * 0.34, cx, h * 0.04); c.closePath(); c.fill(); break; }
    case 'hex': { const path = (r: number) => { c.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; c[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); }; path(R * 0.9); c.fillStyle = W(0.16); c.fill(); for (const [l, a] of [[0.2, 0.18], [0.1, 0.4], [0.045, 1]] as const) { path(R * 0.88); c.strokeStyle = W(a); c.lineWidth = R * l; c.stroke(); } break; }
    case 'flake': { c.strokeStyle = W(1); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, dx = Math.cos(a), dy = Math.sin(a); c.lineWidth = R * 0.11; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + dx * R * 0.88, cy + dy * R * 0.88); c.stroke(); c.lineWidth = R * 0.08; for (const s of [-1, 1]) { const b = a + s * Math.PI / 3; c.beginPath(); c.moveTo(cx + dx * R * 0.52, cy + dy * R * 0.52); c.lineTo(cx + dx * R * 0.52 + Math.cos(b) * R * 0.28, cy + dy * R * 0.52 + Math.sin(b) * R * 0.28); c.stroke(); } } break; }
    case 'tendril': { for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * 4.2, r = R * 0.86 * (1 - u * 0.82), x = cx + Math.cos(a - 1.2) * r, y = cy + Math.sin(a - 1.2) * r; radial([[0, 1], [0.6, 0.85], [1, 0]], R * (0.05 + 0.13 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.06))), x, y); } break; }
    case 'chip': spike(w * 0.04, cy, 0, w * 0.92, h * 0.2, 0.9, 1, 0.62); break;
    case 'fang': { c.fillStyle = W(1); c.beginPath(); c.moveTo(cx, h * 0.03); c.quadraticCurveTo(cx + w * 0.1, h * 0.5, cx + w * 0.3, h * 0.96); c.lineTo(cx, h * 0.74); c.lineTo(cx - w * 0.3, h * 0.96); c.quadraticCurveTo(cx - w * 0.1, h * 0.5, cx, h * 0.03); c.closePath(); c.fill(); break; }
    case 'tongue': {   // fire that stands on the ground: as wide as the cell at its foot, so a row of them joins, running up into one bent tip with a smaller lick beside it
      for (const [k, a] of [[1, 0.6], [0.72, 0.8], [0.42, 1]] as const) {
        const y = (v: number): number => h * (1 - v * k), x = (v: number): number => cx + (v - 0.5) * w * (0.35 + 0.65 * k), g = c.createLinearGradient(0, h, 0, y(1)); g.addColorStop(0, W(0)); g.addColorStop(0.1, W(a)); g.addColorStop(0.7, W(a * 0.9)); g.addColorStop(1, W(a * 0.25)); c.fillStyle = g;
        c.beginPath(); c.moveTo(x(0.0), h); c.bezierCurveTo(x(0.12), y(0.3), x(0.1), y(0.42), x(0.2), y(0.58)); c.quadraticCurveTo(x(0.27), y(0.4), x(0.33), y(0.36)); c.bezierCurveTo(x(0.36), y(0.62), x(0.52), y(0.72), x(0.62), y(0.97)); c.bezierCurveTo(x(0.68), y(0.7), x(0.86), y(0.5), x(0.8), y(0.32)); c.quadraticCurveTo(x(0.92), y(0.16), x(1), h); c.closePath(); c.fill();
      }
      break;
    }
    case 'leaf': { c.fillStyle = W(1); c.beginPath(); c.moveTo(w * 0.06, cy); c.quadraticCurveTo(cx, h * 0.12, w * 0.94, cy); c.quadraticCurveTo(cx, h * 0.72, w * 0.06, cy); c.closePath(); c.fill(); break; }
    case 'energy': case 'foam': {   // a torn ribbon: long strands that end at different lengths; `foam` ends in beads
      const r = rng(t === 'energy' ? 77 : 31), n = t === 'energy' ? 26 : 16;
      for (let i = 0; i < n; i++) { const y = cy + (r() - 0.5) * h * 0.74, l = w * (0.4 + r() * 0.58), hw = h * (0.02 + r() * 0.06), a = 0.45 + r() * 0.55, x0 = w * r() * 0.06; const g = c.createLinearGradient(x0, 0, x0 + l, 0); g.addColorStop(0, W(a)); g.addColorStop(0.6, W(a * 0.7)); g.addColorStop(1, W(0)); c.fillStyle = g; c.beginPath(); c.moveTo(x0, y - hw); c.quadraticCurveTo(x0 + l * 0.5, y - hw * 0.7 + (r() - 0.5) * h * 0.1, x0 + l, y); c.quadraticCurveTo(x0 + l * 0.5, y + hw * 0.7, x0, y + hw); c.closePath(); c.fill(); if (t === 'foam') radial([[0, 1], [0.5, 0.9], [1, 0]], h * (0.03 + r() * 0.05), x0 + l * (0.7 + r() * 0.28), y); }
      break;
    }
    case 'crack': case 'scorch': {
      const r = rng(t === 'crack' ? 3 : 12);
      if (t === 'scorch') { for (let i = 0; i < 9; i++) radial([[0, 0.5], [0.6, 0.3], [1, 0]], R * (0.3 + r() * 0.3), cx + (r() - 0.5) * R * 0.7, cy + (r() - 0.5) * R * 0.7); for (let k = 0; k < 18; k++) { const a = r() * TAU; spike(cx + Math.cos(a) * R * 0.4, cy + Math.sin(a) * R * 0.4, a, R * (0.25 + r() * 0.3), R * 0.05, 0.6, 0); } break; }
      const branch = (x: number, y: number, ang: number, len: number, wd: number, dep: number): void => { let px = x, py = y, a = ang; const n = 5; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.9; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; c.strokeStyle = W(1); c.lineWidth = Math.max(0.7, wd * (1 - i / n * 0.8)); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke(); if (dep > 0 && r() < 0.45) branch(nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), len * 0.45, wd * 0.6, dep - 1); px = nx; py = ny; } };
      for (let k = 0; k < 8; k++) branch(cx, cy, k / 8 * TAU + r() * 0.4, R * (0.62 + r() * 0.32), R * 0.055, 2); break;
    }
    case 'frost': {
      c.strokeStyle = W(1); const r = rng(8); radial([[0, 0.6], [0.5, 0.28], [1, 0]], R * 0.9);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; const fern = (x: number, y: number, b: number, l: number, wd: number, dep: number): void => { c.lineWidth = Math.max(0.6, wd); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); if (dep > 0) for (let i = 1; i < 5; i++) for (const s of [-1, 1]) fern(x + Math.cos(b) * l * i / 5, y + Math.sin(b) * l * i / 5, b + s * Math.PI / 3, l * (0.34 - i * 0.045) * (0.8 + r() * 0.4), wd * 0.55, dep - 1); }; fern(cx, cy, a, R * 0.94, R * 0.035, 2); }
      break;
    }
    case 'ripple': for (const [r, a] of [[0.9, 0.55], [0.66, 0.8], [0.42, 1], [0.2, 0.7]] as const) ringOf(R * r, R * 0.03, a); break;
    case 'swirl': { for (let k = 0; k < 5; k++) for (let i = 0; i <= 30; i++) { const u = i / 30, a = k / 5 * TAU + u * 2.6, r = R * (0.16 + 0.78 * u); radial([[0, 0.95 * Math.sin(Math.PI * u)], [1, 0]], R * (0.02 + 0.05 * Math.sin(Math.PI * u)), cx + Math.cos(a) * r, cy + Math.sin(a) * r); } break; }
    case 'sigil': { ringOf(R * 0.9, R * 0.022, 1); ringOf(R * 0.56, R * 0.02, 0.85); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; spike(cx + Math.cos(a) * R * 0.58, cy + Math.sin(a) * R * 0.58, a, R * (k % 2 ? 0.18 : 0.3), R * 0.035, 1, 0.5, 0.4); } radial([[0, 0.5], [1, 0]], R * 0.55); break; }
    case 'dial': { ringOf(R * 0.93, R * 0.016, 1); ringOf(R * 0.72, R * 0.01, 0.6); for (let k = 0; k < 48; k++) { const a = k / 48 * TAU, big = k % 12 === 0, mid = k % 4 === 0; c.strokeStyle = W(big ? 1 : mid ? 0.8 : 0.45); c.lineWidth = R * (big ? 0.03 : 0.013); c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9); c.lineTo(cx + Math.cos(a) * R * (big ? 0.74 : mid ? 0.8 : 0.85), cy + Math.sin(a) * R * (big ? 0.74 : mid ? 0.8 : 0.85)); c.stroke(); } break; }
    case 'pool': radial([[0, 0.9], [0.3, 0.42], [0.62, 0.12], [1, 0]]); break;
  }
}

/** The whole sheet on a square canvas `size` px wide. */
export function paintAtlas(c: Ctx, size: number): void {
  const k = size / GRID; c.clearRect(0, 0, size, size);
  for (const t of TILE_NAMES) { const [x, y, w, h] = CELLS[t]; c.save(); c.translate(x * k, y * k); c.beginPath(); c.rect(0, 0, w * k, h * k); c.clip(); paintTile(c, t, w * k, h * k); c.restore(); }
}

export function mountAtlas(scene: Scene, phone: boolean): Texture {
  // No canvas to paint on (a headless run: tests, the suites): one white dot, so the kit still runs and only its picture is missing. Every browser has one of the two.
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return RawTexture.CreateRGBATexture(new Uint8Array([255, 255, 255, 255]), 1, 1, scene, false);
  const size = phone ? 512 : 1024, tex = new DynamicTexture('fxkit_sheet', { width: size, height: size }, scene, true);
  paintAtlas(tex.getContext() as unknown as Ctx, size); tex.update(true); tex.hasAlpha = true; tex.wrapU = tex.wrapV = Texture.CLAMP_ADDRESSMODE; tex.anisotropicFilteringLevel = phone ? 1 : 4;
  return tex;
}
