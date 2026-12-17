// VENUE STRUCTURES, built (venue pass, 2026-12-17). venueStructures.ts says what stands where; this draws each kind from a few
// primitives. Everything one venue builds is merged per material, so a whole venue is about ten draws; the painted boards (signs,
// screens, scoreboards) are one plane each on up to four shared textures. No collider, nothing pickable, no lights.
import { Color3, Mesh, MeshBuilder, PBRMaterial, Quaternion, Ray, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { DynamicTexture, Scene } from '@babylonjs/core';
import { boxUv2, dressMaterial, kitSurfaceOn, type SurfaceKind } from './kitSurfaces';
import { signTexture } from './groundTextures';
import { VENUE_STRUCTURES, structuresOn, type StructureSpot } from './venueStructures';

/** Every colour the structures use: hex, the surface it wears, how metallic, how much it glows. */
const MATS = {
  steel: ['#6d7580', 'metal', 0.35, 0], dark: ['#262a33', 'metal', 0.3, 0], white: ['#dfe3e6', 'metal', 0.05, 0], red: ['#b3382c', 'metal', 0.1, 0], blue: ['#2f6db3', 'metal', 0.1, 0],
  yellow: ['#d9a21f', 'metal', 0.1, 0], green: ['#3f8a5a', 'metal', 0.1, 0], rust: ['#8a5a3a', 'metal', 0.2, 0], wood: ['#8a6242', 'wood', 0, 0], plank: ['#b98d5c', 'wood', 0, 0], lacquer: ['#b5392a', 'wood', 0, 0],
  bamboo: ['#a7a05a', 'wood', 0, 0], bark: ['#5d4532', 'bark', 0, 0], stone: ['#8d8b84', 'stone', 0, 0], sandstone: ['#b98a5e', 'stone', 0, 0], moss: ['#5d7a45', 'leaf', 0, 0], plaster: ['#e2d9c6', 'concrete', 0, 0],
  concrete: ['#8f9296', 'concrete', 0, 0], brick: ['#96543f', 'brick', 0, 0], roof: ['#3f4650', 'roofTile', 0, 0], canvasA: ['#e0503f', 'canvas', 0, 0], canvasB: ['#f3ead8', 'canvas', 0, 0], canvasC: ['#2d8fa8', 'canvas', 0, 0],
  mat: ['#2d5fa0', 'canvas', 0, 0], snow: ['#f1f6fb', 'concrete', 0, 0], cactus: ['#4f7a46', 'needle', 0, 0],
  lit: ['#ffd79a', null, 0, 1], cyan: ['#22d3ee', null, 0, 1], pink: ['#f472b6', null, 0, 1], ember: ['#ff7b2d', null, 0, 1.2], lampW: ['#f4f7ff', null, 0, 1],
} as const satisfies Record<string, readonly [string, SurfaceKind | null, number, number]>;
type Mat = keyof typeof MATS;

const BOARDS: ReadonlyArray<{ lines: string[]; bg: string; fg: string; accent: string }> = [
  { lines: ['FEL', 'FINAL EVOLUTION LAB'], bg: '#101a33', fg: '#ffffff', accent: '#22d3ee' },
  { lines: ['GAME DAY', 'PLAY YOUR GAME'], bg: '#2a0f2e', fg: '#ffe7f5', accent: '#f472b6' },
  { lines: ['EVOLVE', 'TRAIN · PLAY · REPEAT'], bg: '#12301f', fg: '#f1ffe9', accent: '#8be36a' },
  { lines: ['OPEN LATE', 'COME AND PLAY'], bg: '#33210b', fg: '#fff3d6', accent: '#ffb347' },
];

/** The pen one piece is drawn with: metres in the piece's own frame, front +z, floor y 0. */
interface Pen {
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number): void;
  tube(m: Mat, top: number, bottom: number, h: number, x: number, y: number, z: number, sides?: number, rx?: number, rz?: number): void;
  ball(m: Mat, d: number, x: number, y: number, z: number, sy?: number, rough?: number): void;
  board(v: number, w: number, h: number, x: number, y: number, z: number): void;
}

const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
/** A pitched roof: two slabs meeting at a ridge along x. */
function gable(p: Pen, m: Mat, w: number, d: number, y: number, rise: number): void {
  const run = d / 2 + 0.35, len = Math.hypot(run, rise), a = Math.atan2(rise, run);
  for (const s of [-1, 1]) p.box(m, w + 0.7, 0.14, len, 0, y + rise / 2, (s * run) / 2, s * a);
  p.box(m, w + 0.8, 0.18, 0.3, 0, y + rise + 0.04, 0);
}
function windows(p: Pen, v: number, w: number, h: number, z: number, cols: number, rows: number, y0: number): void {
  for (const r of steps(rows)) for (const c of steps(cols)) {
    const x = ((c + 0.5) / cols - 0.5) * w * 0.9, y = y0 + (r + 0.5) * (h / rows);
    p.box('dark', (w / cols) * 0.56, (h / rows) * 0.56, 0.06, x, y, z);
    p.box((c * 7 + r * 5 + v) % 3 ? 'steel' : 'lit', (w / cols) * 0.46, (h / rows) * 0.46, 0.08, x, y, z);
  }
}

/** Draw one piece. */
function draw(p: Pen, s: StructureSpot): void {
  const v = s.v;
  switch (s.kind) {
    case 'tank':
      for (const x of [-1, 1]) for (const z of [-1, 1]) p.box('dark', 0.18, 2.6, 0.18, x * 1.05, 1.3, z * 1.05);
      for (const y of [0.9, 2]) for (const z of [-1, 1]) { p.box('dark', 2.2, 0.1, 0.1, 0, y, z * 1.05); p.box('dark', 0.1, 0.1, 2.2, z * 1.05, y, 0); }
      p.box('wood', 2.8, 0.16, 2.8, 0, 2.7, 0); p.tube('wood', 3, 3.1, 3, 0, 4.3, 0, 18);
      for (const y of [3.2, 4.2, 5.3]) p.tube('steel', 3.14, 3.14, 0.09, 0, y, 0, 18);
      p.tube('roof', 0.1, 3.5, 1.2, 0, 6.4, 0, 18); p.box('steel', 0.05, 5.4, 0.05, 0.25, 2.9, 1.7); p.box('steel', 0.05, 5.4, 0.05, -0.25, 2.9, 1.7);
      for (const i of steps(12)) p.box('steel', 0.5, 0.04, 0.04, 0, 0.5 + i * 0.44, 1.7);
      break;
    case 'hvac':
      p.box('concrete', 2.8, 0.25, 2, 0, 0.12, 0); p.box('white', 2.5, 1.5, 1.7, 0, 1, 0);
      for (const x of [-0.6, 0.6]) { p.tube('dark', 1, 1, 0.2, x, 1.84, 0, 16); p.box('steel', 0.9, 0.04, 0.12, x, 1.96, 0); p.box('steel', 0.12, 0.04, 0.9, x, 1.96, 0); }
      for (const i of steps(6)) p.box('dark', 2.1, 0.07, 0.05, 0, 0.5 + i * 0.2, 0.87);
      p.box('steel', 0.5, 0.5, 2.4, 1.4, 0.6, -1.4); p.tube('steel', 0.14, 0.14, 1.4, -1.35, 0.7, 0.7);
      break;
    case 'stairhouse':
      p.box('brick', 3.6, 3, 3.2, 0, 1.5, 0); p.box('concrete', 4, 0.22, 3.6, 0, 3.1, 0); p.box('dark', 1.2, 2.2, 0.1, -0.5, 1.1, 1.62); p.box('steel', 1.4, 2.4, 0.06, -0.5, 1.2, 1.6);
      p.box('lit', 0.4, 0.16, 0.18, -0.5, 2.6, 1.7); p.box('steel', 0.06, 0.5, 0.06, 0.1, 1.1, 1.72); p.tube('steel', 0.22, 0.22, 1.3, 1.2, 3.8, -0.8); p.tube('dark', 0.4, 0.4, 0.2, 1.2, 4.5, -0.8);
      p.box('yellow', 1.6, 0.06, 0.6, -0.5, 0.03, 2);
      break;
    case 'neon':
      for (const x of [-2, 2]) { p.box('dark', 0.16, 3.4, 0.16, x, 1.7, 0); p.box('dark', 0.1, 3.4, 0.1, x, 1.6, -0.8, 0.42); }
      p.box('dark', 5.6, 2.1, 0.22, 0, 4.2, 0); p.board(v, 5.3, 1.8, 0, 4.2, 0.13);
      { const g: Mat = v % 2 ? 'pink' : 'cyan'; for (const y of [3.1, 5.3]) p.box(g, 5.7, 0.07, 0.1, 0, y, 0.14); for (const x of [-2.85, 2.85]) p.box(g, 0.07, 2.2, 0.1, x, 4.2, 0.14); }
      break;
    case 'mast':
      for (const [x, z] of [[-0.35, 0.2], [0.35, 0.2], [0, -0.4]]) p.tube('steel', 0.05, 0.07, 8, x * 0.8, 4, z * 0.8, 6);
      for (const i of steps(8)) p.box('steel', 0.62, 0.04, 0.04, 0, 0.6 + i, 0.16, 0, 0, i % 2 ? 0.5 : -0.5);
      p.tube('white', 1.2, 0.3, 0.35, 0.5, 5.4, 0.4, 14, 1.2); p.tube('red', 0.08, 0.08, 1.4, 0, 8.6, 0, 6); p.box('ember', 0.16, 0.16, 0.16, 0, 9.35, 0);
      break;
    case 'building': {
      const h = 8 + v * 2.2; p.box(v % 2 ? 'brick' : 'plaster', 10, h, 7, 0, h / 2, 0); p.box('concrete', 10.4, 0.4, 7.4, 0, h + 0.2, 0);
      windows(p, v, 10, h - 3.6, 3.5, 5, Math.max(2, Math.round((h - 3.6) / 2.2)), 3.4);
      p.box('dark', 2.6, 2.4, 0.1, -2.8, 1.2, 3.52); p.box('steel', 4.4, 1.7, 0.1, 1.8, 1.4, 3.52); p.box(v % 2 ? 'canvasC' : 'canvasA', 8.6, 0.08, 1.3, 0, 2.9, 4.1, 0.28);
      for (const i of steps(Math.floor(h / 3) - 1)) { p.box('dark', 2.6, 0.07, 1.1, 3.3, 4 + i * 2.6, 4.05); p.box('dark', 2.6, 0.05, 0.05, 3.3, 4.9 + i * 2.6, 4.6); }
      p.box('white', 1.6, 0.9, 1.2, -2.5, h + 0.8, 0);
      break;
    }
    case 'lantern':
      p.tube('stone', 0.9, 1.1, 0.24, 0, 0.12, 0, 6); p.tube('stone', 0.34, 0.42, 1.1, 0, 0.78, 0, 10); p.tube('stone', 0.85, 0.5, 0.2, 0, 1.4, 0, 6);
      for (const x of [-1, 1]) for (const z of [-1, 1]) p.box('stone', 0.1, 0.42, 0.1, x * 0.22, 1.7, z * 0.22);
      p.box('lit', 0.32, 0.32, 0.32, 0, 1.7, 0); p.tube('stone', 0.3, 1.2, 0.36, 0, 2.08, 0, 6); p.ball('stone', 0.24, 0, 2.34, 0); p.box('moss', 0.5, 0.05, 0.4, 0.2, 2.16, 0.25, 0.5);
      break;
    case 'torii':
      for (const x of [-1.9, 1.9]) { p.tube('lacquer', 0.34, 0.42, 4.2, x, 2.1, 0, 14); p.tube('stone', 0.62, 0.76, 0.36, x, 0.18, 0, 14); }
      p.box('lacquer', 4.8, 0.26, 0.26, 0, 3.3, 0); p.box('lacquer', 5.6, 0.28, 0.36, 0, 4.2, 0); p.box('dark', 6, 0.16, 0.5, 0, 4.42, 0); p.box('lacquer', 0.4, 0.66, 0.16, 0, 3.75, 0);
      for (const s of [-1, 1]) p.box('dark', 0.9, 0.15, 0.5, s * 3.2, 4.52, 0, 0, 0, s * 0.2);
      for (const i of steps(6)) { p.box('plank', 0.5, 0.07, 0.07, -1.25 + i * 0.5, 3.1, 0, 0, 0, i % 2 ? 0.15 : -0.15); p.box('canvasB', 0.16, 0.34, 0.02, -1.25 + i * 0.5, 2.85, 0.05); }
      break;
    case 'storehouse':
      p.box('stone', 5.2, 0.5, 4, 0, 0.25, 0); p.box('plaster', 4.6, 2.4, 3.4, 0, 1.7, 0);
      for (const x of [-2.3, -0.8, 0.8, 2.3]) p.box('bark', 0.16, 2.5, 0.16, x, 1.75, 1.7);
      p.box('bark', 4.7, 0.16, 0.16, 0, 2.9, 1.7); p.box('wood', 1.5, 1.9, 0.08, 0, 1.45, 1.72);
      for (const x of [-1.55, 1.55]) { p.box(v ? 'dark' : 'lit', 1, 0.9, 0.06, x, 1.9, 1.72); for (const i of steps(4)) p.box('bark', 0.05, 0.9, 0.05, x - 0.36 + i * 0.24, 1.9, 1.77); }
      gable(p, 'roof', 5.4, 4.6, 2.95, 1.5); p.box('stone', 1.8, 0.24, 0.8, 0, 0.12, 2.4);
      break;
    case 'bamboo':
      for (const i of steps(15)) p.tube('bamboo', 0.11, 0.12, 1.9 + (i % 3) * 0.06, -1.82 + i * 0.26, 0.95, 0, 7);
      for (const y of [0.5, 1.45]) p.tube('bark', 0.08, 0.08, 3.9, 0, y, 0.09, 6, 0, Math.PI / 2);
      break;
    case 'boulder':
      p.ball('stone', 2.2, 0, 0.5, 0, 0.75, 0.34); p.ball('stone', 1.3, 1.1, 0.25, 0.5, 0.7, 0.34); p.ball('stone', 0.8, -1.1, 0.15, 0.7, 0.7, 0.34); if (v % 2) p.ball('moss', 1.3, -0.1, 1.05, -0.1, 0.35, 0.2);
      break;
    case 'log':
      p.tube('bark', 0.6, 0.72, 3.4, 0, 0.34, 0, 12, 0, Math.PI / 2 + 0.04); p.tube('plank', 0.5, 0.5, 0.04, 1.72, 0.38, 0, 12, 0, Math.PI / 2); p.tube('bark', 0.1, 0.2, 0.9, -0.5, 0.8, 0.1, 7, 0.3);
      p.tube('bark', 0.5, 0.8, 0.55, 2.3, 0.27, 0.9, 12); p.tube('plank', 0.46, 0.46, 0.03, 2.3, 0.56, 0.9, 12); p.ball('moss', 0.9, 0.4, 0.62, 0, 0.3, 0.2); p.ball('canvasA', 0.22, 0.9, 0.78, 0.2, 0.6); p.tube('canvasB', 0.07, 0.07, 0.2, 0.9, 0.68, 0.2, 7);
      break;
    case 'bell':
      p.box('stone', 3, 0.4, 3, 0, 0.2, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) p.box('bark', 0.22, 2.8, 0.22, x * 1.1, 1.8, z * 1.1, z * -0.05, 0, x * 0.05);
      p.box('bark', 2.6, 0.2, 0.2, 0, 3, 0); p.tube('green', 0.7, 1, 1.2, 0, 2.2, 0, 16); p.tube('plank', 0.16, 0.16, 1.6, 0, 2, 1.1, 8, Math.PI / 2); gable(p, 'roof', 3.2, 3.2, 3.2, 1.2);
      break;
    case 'screen':
      for (const x of [-2.9, 2.9]) { p.box('dark', 0.3, 5.6, 0.3, x, 2.8, -0.2); p.box('dark', 1.2, 0.12, 1.6, x, 0.06, -0.2); }
      p.box('dark', 7.4, 3.6, 0.4, 0, 4, 0); p.board(v, 7, 3.2, 0, 4, 0.22); for (const i of steps(7)) p.box('lampW', 0.3, 0.14, 0.24, -3 + i, 5.95, 0.2);
      break;
    case 'truss':
      for (const x of [-4, 4]) for (const dx of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) p.box('steel', 0.07, 5.6, 0.07, x + dx, 2.8, z);
      for (const y of [5.4, 5.8]) for (const z of [-0.2, 0.2]) p.box('steel', 8.6, 0.07, 0.07, 0, y, z);
      for (const i of steps(16)) p.box('steel', 0.05, 0.62, 0.05, -4 + i * 0.53, 5.6, 0.2, 0, 0, i % 2 ? 0.9 : -0.9);
      for (const i of steps(12)) for (const x of [-4, 4]) p.box('steel', 0.5, 0.05, 0.05, x, 0.4 + i * 0.44, 0.2, 0, 0, i % 2 ? 0.6 : -0.6);
      for (const i of steps(6)) { const x = -3.2 + i * 1.28; p.tube('dark', 0.36, 0.26, 0.42, x, 5.1, 0.1, 12, -0.5); p.box(i % 2 ? 'cyan' : 'pink', 0.24, 0.05, 0.24, x, 4.92, 0.2, -0.5); }
      break;
    case 'speakers':
      for (const i of steps(3)) { p.box('dark', 1.5, 1.05, 1.1, 0, 0.55 + i * 1.08, 0); p.tube('steel', 0.74, 0.74, 0.06, -0.32, 0.55 + i * 1.08, 0.56, 16, Math.PI / 2); p.tube('dark', 0.5, 0.5, 0.08, -0.32, 0.55 + i * 1.08, 0.58, 16, Math.PI / 2); p.tube('steel', 0.34, 0.34, 0.06, 0.45, 0.72 + i * 1.08, 0.56, 12, Math.PI / 2); }
      break;
    case 'crates':
      for (const [x, y, z, r, k] of [[-0.6, 0.5, 0, 0.1, 1], [0.6, 0.45, 0.1, -0.2, 0.9], [-0.1, 1.4, 0, 0.35, 0.8], [1.5, 0.35, 0.6, 0.6, 0.7]]) {
        p.box('plank', k, k, k, x, y, z, 0, r); for (const e of [-1, 1]) { p.box('wood', k * 1.06, k * 0.12, k * 1.06, x, y + e * k * 0.44, z, 0, r); }
      }
      break;
    case 'container':
      for (const i of steps(1 + (v % 2))) {
        const m = (['red', 'blue', 'green', 'yellow'] as const)[(v + i) % 4], y = 1.3 + i * 2.62; p.box(m, 6, 2.5, 2.4, 0, y, 0);
        for (const n of steps(14)) p.box(m, 0.16, 2.2, 0.1, -2.75 + n * 0.42, y, 1.23); for (const x of [-3, 3]) for (const z of [-1.2, 1.2]) p.box('dark', 0.14, 2.6, 0.14, x, y, z);
        for (const e of [-1, 1]) p.box('dark', 6.1, 0.14, 0.14, 0, y + e * 1.24, 1.2);
      }
      break;
    case 'furnace':
      p.box('brick', 5, 3.6, 3, 0, 1.8, 0); p.box('dark', 2.6, 2, 0.3, 0, 1.2, 1.5); p.box('ember', 2.1, 1.5, 0.12, 0, 1.1, 1.64); for (const i of steps(6)) p.box('dark', 0.09, 1.7, 0.08, -0.95 + i * 0.38, 1.1, 1.74);
      p.box('steel', 5.3, 0.3, 3.3, 0, 3.7, 0); p.tube('dark', 1, 1.5, 4.4, 1.2, 6, 0, 14); for (const y of [4.8, 6.6]) p.tube('rust', 1.45, 1.45, 0.14, 1.2, y, 0, 14); p.tube('steel', 0.5, 0.5, 4, -1.6, 4.4, 0.4, 12, 0, Math.PI / 2);
      break;
    case 'chimney':
      p.tube('brick', 1.5, 2.5, 13, 0, 6.5, 0, 16); p.tube('concrete', 1.8, 1.8, 0.5, 0, 13.1, 0, 16); for (const y of [3, 6, 9, 12]) p.tube('rust', 2.5 - y * 0.076, 2.5 - y * 0.076, 0.14, 0, y, 0, 16); p.box('ember', 0.22, 0.22, 0.22, 0.7, 13.45, 0);
      break;
    case 'pipes':
      for (const i of steps(3)) { p.tube(i === 1 ? 'rust' : 'steel', 0.6, 0.6, 8, 0, 0.9 + i * 0.85, 0, 14, 0, Math.PI / 2); for (const x of [-3, 0, 3]) p.tube('dark', 0.72, 0.72, 0.16, x, 0.9 + i * 0.85, 0, 14, 0, Math.PI / 2); }
      for (const x of [-3.4, 0, 3.4]) { p.box('dark', 0.16, 3.2, 0.16, x, 1.6, -0.5); p.box('dark', 0.1, 0.1, 1, x, 3.1, 0); } p.tube('red', 0.8, 0.8, 0.09, 1.5, 1.75, 0.6, 16, Math.PI / 2); p.tube('steel', 0.1, 0.1, 0.5, 1.5, 1.75, 0.35, 8, Math.PI / 2);
      break;
    case 'barrels':
      for (const [x, z, m] of [[-0.6, 0, 'blue'], [0.15, 0.35, 'rust'], [0.7, -0.3, 'red']] as const) { p.tube(m, 0.62, 0.62, 0.95, x, 0.48, z, 16); for (const y of [0.05, 0.34, 0.64, 0.93]) p.tube('dark', 0.66, 0.66, 0.05, x, y, z, 16); }
      p.tube('green', 0.62, 0.62, 0.95, 0.2, 0.31, 1.1, 16, 0, Math.PI / 2);
      break;
    case 'arcade': {
      const m = (['blue', 'red', 'dark', 'green'] as const)[v]; p.box(m, 0.8, 1.1, 0.85, 0, 0.55, 0); p.box(m, 0.8, 0.9, 0.6, 0, 1.5, -0.12); p.box('dark', 0.8, 0.12, 0.42, 0, 1.1, 0.34, 0.22);
      p.box(v % 2 ? 'cyan' : 'pink', 0.62, 0.5, 0.04, 0, 1.5, 0.2, -0.22); p.box('lit', 0.76, 0.2, 0.1, 0, 2, 0.16); p.ball('red', 0.1, -0.2, 1.24, 0.36); for (const i of steps(3)) p.ball('yellow', 0.07, 0.05 + i * 0.12, 1.19, 0.36);
      break;
    }
    case 'wallbars':
      for (const x of [-1.4, 0, 1.4]) p.box('wood', 0.1, 2.8, 0.2, x, 1.4, 0); for (const i of steps(13)) p.tube('plank', 0.07, 0.07, 2.8, 0, 0.2 + i * 0.2, 0.1, 7, 0, Math.PI / 2); p.box('wood', 3, 0.1, 0.3, 0, 2.85, 0);
      break;
    case 'mats':
      for (const i of steps(5)) p.box(i % 2 ? 'canvasA' : 'mat', 2.4, 0.22, 1.5, (i % 3) * 0.04, 0.12 + i * 0.23, 0, 0, (i % 2) * 0.05); if (v % 2) { p.box('plank', 1.2, 1, 0.6, 0.1, 1.75, 0); p.box('canvasB', 1.24, 0.2, 0.66, 0.1, 2.3, 0); }
      break;
    case 'highbar':
      for (const x of [-1.3, 1.3]) { p.tube('steel', 0.08, 0.1, v ? 3.4 : 2.7, x, v ? 1.7 : 1.35, 0, 8); p.box('dark', 0.5, 0.08, 1.6, x, 0.04, 0); } p.tube('steel', 0.05, 0.05, 2.6, 0, v ? 3.4 : 2.7, 0, 8, 0, Math.PI / 2);
      if (v) for (const x of [-0.28, 0.28]) { p.box('canvasB', 0.04, 1, 0.02, x, 2.9, 0); p.box('plank', 0.2, 0.2, 0.04, x, 2.32, 0); } p.box('mat', 2.4, 0.24, 2.4, 0, 0.12, 0);
      break;
    case 'hallwall':
      p.box('brick', 24, 1.6, 0.4, 0, 0.8, 0); p.box('plaster', 24, 3.6, 0.3, 0, 3.4, 0); for (const i of steps(7)) { p.box('concrete', 0.4, 5.4, 0.6, -12 + i * 4, 2.7, 0); if (i < 6) { p.box('dark', 2.8, 1.5, 0.36, -10 + i * 4, 4.1, 0); p.box('lit', 2.6, 1.3, 0.4, -10 + i * 4, 4.1, 0); p.box('dark', 0.07, 1.4, 0.44, -10 + i * 4, 4.1, 0); } } p.box('steel', 24.4, 0.3, 0.7, 0, 5.4, 0);
      break;
    case 'scoreboard':
      for (const x of [-3, 3]) p.box('steel', 0.3, 4, 0.3, x, 2, -0.2); p.box('dark', 8.4, 3.2, 0.5, 0, 5, 0); p.board(v, 7.9, 2.7, 0, 5, 0.27); for (const i of steps(6)) { p.box('steel', 0.06, 0.5, 0.06, -3.2 + i * 1.28, 6.8, 0.1); p.box('lampW', 0.5, 0.26, 0.16, -3.2 + i * 1.28, 7.1, 0.2); }
      break;
    case 'bench':
      p.box('plank', 3.4, 0.1, 0.5, 0, 0.48, 0); p.box('plank', 3.4, 0.5, 0.08, 0, 0.9, -0.28, 0.14); for (const x of [-1.5, 0, 1.5]) p.box('dark', 0.1, 0.48, 0.5, x, 0.24, 0);
      p.box('steel', 3.8, 0.1, 1.5, 0, 2.3, 0, -0.12); p.box('white', 3.6, 1.2, 0.06, 0, 1.6, -0.6); for (const x of [-1.8, 1.8]) p.box('steel', 0.09, 2.3, 0.09, x, 1.15, -0.6); p.box(v % 2 ? 'blue' : 'red', 0.6, 0.4, 0.4, 1.2, 0.2, 0.6); p.box('white', 0.6, 0.08, 0.42, 1.2, 0.43, 0.6);
      break;
    case 'flood':
      for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) p.box('steel', 0.14, 12, 0.14, x, 6, z, z * -0.03, 0, x * 0.03); for (const i of steps(11)) { p.box('steel', 1.3, 0.07, 0.07, 0, 0.8 + i * 1.08, 0.5, 0, 0, i % 2 ? 0.75 : -0.75); p.box('steel', 0.07, 0.07, 1.3, 0.5, 0.8 + i * 1.08, 0, i % 2 ? 0.75 : -0.75); }
      p.box('concrete', 1.8, 0.5, 1.8, 0, 0.25, 0); p.box('dark', 3.6, 2, 0.2, 0, 12.9, 0.1, 0.25); for (const r of steps(3)) for (const c of steps(5)) p.box('lampW', 0.5, 0.42, 0.14, -1.36 + c * 0.68, 12.3 + r * 0.6, 0.36 - r * 0.15, 0.25);
      break;
    case 'adboard':
      p.box('dark', 4.8, 1, 0.16, 0, 0.6, 0); p.board(v, 4.6, 0.84, 0, 0.6, 0.09); for (const x of [-2, 2]) p.box('steel', 0.08, 0.9, 0.08, x, 0.4, -0.35, 0.7);
      break;
    case 'kiosk':
      p.box('plank', 3, 1.1, 2, 0, 0.55, 0); p.box('white', 3.2, 0.1, 0.5, 0, 1.15, 1); p.box('plank', 3, 2.4, 0.1, 0, 1.2, -1); for (const x of [-1.45, 1.45]) { p.box('wood', 0.12, 2.5, 0.12, x, 1.25, 0.95); p.box('plank', 0.08, 1.4, 1.9, x, 1.8, 0); }
      for (const i of steps(8)) p.box(i % 2 ? 'canvasB' : v % 2 ? 'canvasC' : 'canvasA', 0.42, 0.07, 2.9, -1.47 + i * 0.42, 2.62, 0.25, 0.16); p.board(v, 2.6, 0.5, 0, 2.2, 1.04); p.box('lit', 2.2, 0.06, 0.1, 0, 2.4, 0.6); for (const i of steps(5)) p.tube(i % 2 ? 'red' : 'yellow', 0.16, 0.16, 0.3, -0.9 + i * 0.45, 1.35, 0.9, 10);
      break;
    case 'cage':
      for (const x of [-3, 3]) for (const z of [-5, 0, 5]) p.tube('steel', 0.09, 0.09, 3.2, x, 1.6, z, 7); for (const x of [-3, 3]) for (const y of [0.1, 1.6, 3.2]) p.box('steel', 0.05, 0.05, 10, x, y, 0); for (const z of [-5, 0, 5]) p.box('steel', 6, 0.05, 0.05, 0, 3.2, z);
      for (const i of steps(15)) for (const x of [-3, 3]) p.box('dark', 0.02, 3.2, 0.02, x, 1.6, -4.9 + i * 0.7); p.box('mat', 1.4, 0.06, 2, 0, 0.03, -3.6); p.box('canvasB', 1, 1.6, 0.06, 0, 0.9, 3.8, -0.1);
      break;
    case 'meshfence':
      for (const x of [-2.5, 0, 2.5]) p.tube('steel', 0.09, 0.09, 3.4, x, 1.7, 0, 7); for (const y of [0.1, 1.7, 3.35]) p.box('steel', 5.1, 0.05, 0.05, 0, y, 0); for (const i of steps(20)) for (const s of [-1, 1]) p.box('steel', 0.02, 4.4, 0.02, -2.4 + i * 0.253, 1.7, 0.01 * s, 0, 0, s * 0.08);
      break;
    case 'lifeguard':
      for (const x of [-1, 1]) for (const z of [-0.8, 0.8]) p.box('plank', 0.14, 2.2, 0.14, x, 1.1, z, z * 0.1, 0, -x * 0.1); p.box('plank', 2.8, 0.12, 2.6, 0, 2.2, 0.2); p.box('canvasC', 2, 1.7, 1.6, 0, 3.1, -0.2); p.box('dark', 1.3, 0.8, 0.06, 0, 3.3, 0.62); gable(p, 'white', 2.3, 2, 3.95, 0.5);
      p.box('plank', 0.9, 0.08, 3.4, 0, 1.1, 2.9, 0.66); for (const x of [-1.35, 1.35]) { p.box('white', 0.06, 0.06, 2.4, x, 3, 0.3); p.box('white', 0.06, 0.9, 0.06, x, 2.6, 1.4); } p.tube('red', 0.6, 0.6, 0.1, 0.7, 2.7, 0.66, 14, Math.PI / 2); p.tube('white', 0.05, 0.05, 1.6, 0.8, 5, -0.6, 6); p.box('yellow', 0.7, 0.4, 0.03, 1.15, 5.5, -0.6);
      break;
    case 'umbrella': {
      const m = (['canvasA', 'canvasC', 'canvasB', 'mat'] as const)[v]; p.tube('white', 0.06, 0.06, 2.3, 0, 1.15, 0, 8, 0, 0.08); p.tube(m, 0.06, 2.5, 0.6, -0.16, 2.25, 0, 12, 0, 0.08); p.tube('canvasB', 2.54, 2.54, 0.06, -0.14, 1.96, 0, 12, 0, 0.08);
      p.box(v % 2 ? 'canvasA' : 'canvasC', 0.8, 0.04, 1.8, 0.9, 0.04, 0.4, 0, 0.2); p.box('plank', 0.6, 0.06, 0.9, -0.8, 0.34, 0.3); p.box(m, 0.6, 0.8, 0.05, -0.8, 0.7, -0.2, -0.4); p.box('blue', 0.5, 0.34, 0.34, 0.1, 0.17, 0.9); p.ball('canvasA', 0.36, 1.6, 0.18, 0.9);
      break;
    }
    case 'boardrack':
      for (const x of [-1.3, 1.3]) p.box('plank', 0.12, 1.4, 0.12, x, 0.7, 0); for (const y of [0.4, 1.2]) p.box('plank', 2.8, 0.1, 0.1, 0, y, 0); for (const i of steps(5)) { const m = (['canvasA', 'canvasC', 'canvasB', 'yellow', 'mat'] as const)[i]; p.ball(m, 0.5, -1.1 + i * 0.55, 1.15, 0.16, 4.2); p.box('dark', 0.03, 1.8, 0.03, -1.1 + i * 0.55, 1.15, 0.42); }
      break;
    case 'lighthouse':
      p.tube('stone', 4.4, 5, 1, 0, 0.5, 0, 18); for (const i of steps(5)) p.tube(i % 2 ? 'red' : 'white', 2.9 - i * 0.22, 3.1 - i * 0.22, 2.2, 0, 2.1 + i * 2.2, 0, 18); p.tube('dark', 3, 2.6, 0.24, 0, 12.1, 0, 18); p.tube('lit', 1.4, 1.4, 1.3, 0, 12.9, 0, 12); for (const i of steps(8)) p.box('dark', 0.06, 1.3, 0.06, Math.sin(i * 0.785) * 0.74, 12.9, Math.cos(i * 0.785) * 0.74);
      p.tube('red', 0.1, 2, 0.9, 0, 14, 0, 18); p.box('dark', 0.8, 1.6, 0.1, 0, 1.7, 1.5); p.box('plaster', 3.4, 2.2, 2.6, 3.4, 1.1, 0); gable(p, 'roof', 10, 2.8, 2.2, 0.9);
      break;
    case 'clubhouse':
      p.box('stone', 10.4, 0.6, 6.4, 0, 0.3, 0); p.box(v ? 'sandstone' : 'plaster', 9.6, 3, 5.4, 0, 2, 0); windows(p, 1, 9, 1.8, 2.74, 5, 1, 1.4); p.box('wood', 1.4, 2.2, 0.1, 0, 1.6, 2.76); gable(p, 'roof', 10.2, 6.4, 3.4, 2.2);
      p.box('plank', 10.4, 0.14, 2.6, 0, 0.6, 4.3); for (const i of steps(6)) p.box('white', 0.14, 2.4, 0.14, -4.9 + i * 1.96, 1.8, 5.4); p.box('roof', 10.8, 0.12, 3, 0, 3.1, 4.3, 0.16); p.box('brick', 1, 3, 1, 3.4, 5, -1); p.tube('white', 0.07, 0.07, 7, -6.2, 3.5, 4, 8); p.box('canvasA', 1.3, 0.8, 0.03, -5.5, 6.4, 4);
      break;
    case 'cactus':
      p.tube('cactus', 0.46, 0.56, 3.2, 0, 1.6, 0, 10); p.ball('cactus', 0.47, 0, 3.2, 0); p.tube('cactus', 0.3, 0.3, 0.9, 0.5, 1.6, 0, 9, 0, Math.PI / 2); p.tube('cactus', 0.28, 0.3, 1.3, 0.9, 2.2, 0, 9); p.ball('cactus', 0.29, 0.9, 2.85, 0); p.tube('cactus', 0.28, 0.28, 0.8, -0.45, 2, 0, 9, 0, Math.PI / 2); p.tube('cactus', 0.26, 0.28, 0.9, -0.8, 2.4, 0, 9); p.ball('cactus', 0.27, -0.8, 2.85, 0); if (v % 2) p.ball('pink', 0.16, 0.06, 3.46, 0.05); p.ball('sandstone', 0.6, 0.9, 0.12, 0.6, 0.6, 0.2);
      break;
    case 'ferris':
      for (const z of [-0.8, 0.8]) for (const s of [-1, 1]) p.box('white', 0.26, 9.2, 0.26, s * 1.7, 4.4, z, 0, 0, s * 0.37); p.tube('steel', 0.5, 0.5, 2.2, 0, 8.6, 0, 12, Math.PI / 2);
      for (const i of steps(12)) { const a = (i / 12) * Math.PI * 2, b = ((i + 0.5) / 12) * Math.PI * 2, x = Math.sin(a) * 7, y = 8.6 + Math.cos(a) * 7; for (const z of [-0.7, 0.7]) { p.box('steel', 0.08, 7, 0.08, x / 2, (y + 8.6) / 2, z, 0, 0, -a); p.box(i % 2 ? 'cyan' : 'pink', 3.66, 0.1, 0.1, Math.sin(b) * 6.8, 8.6 + Math.cos(b) * 6.8, z, 0, 0, -b); } p.box((['red', 'yellow', 'blue', 'green'] as const)[i % 4], 1.1, 0.8, 1.1, x, y - 0.7, 0); p.box('canvasB', 1.3, 0.1, 1.3, x, y + 0.2, 0); }
      p.box('plank', 5.4, 0.4, 3.4, 0, 0.2, 0);
      break;
    case 'lift':
      p.box('concrete', 1.5, 1.2, 1.5, 0, 0.2, 0); p.tube('steel', 0.42, 0.6, 8.4, 0, 4.2, 0, 12); p.box('steel', 4, 0.3, 0.3, 0, 8.4, 0); for (const x of [-1.8, 1.8]) { p.box('dark', 0.16, 0.3, 1.8, x, 8.15, 0); for (const z of [-0.7, 0, 0.7]) p.tube('yellow', 0.34, 0.34, 0.1, x, 8.05, z, 12, 0, Math.PI / 2); } for (const i of steps(14)) p.box('yellow', 0.5, 0.05, 0.05, 0, 1 + i * 0.5, 0.36);
      break;
    case 'cabin':
      p.box('stone', 6, 1, 4.6, 0, 0.3, 0); for (const i of steps(7)) { p.tube('wood', 0.36, 0.36, 5.8, 0, 1 + i * 0.35, 2, 9, 0, Math.PI / 2); p.tube('wood', 0.36, 0.36, 5.8, 0, 1 + i * 0.35, -2, 9, 0, Math.PI / 2); } for (const x of [-2.7, 2.7]) p.box('wood', 0.3, 2.5, 4, x, 2, 0); p.box('dark', 1.1, 2, 0.1, v ? 1.4 : 0, 1.9, 2.2); for (const x of v ? [-1.2] : [-1.7, 1.7]) { p.box('lit', 1, 0.8, 0.1, x, 2.2, 2.18); p.box('plank', 1.2, 0.1, 0.12, x, 2.2, 2.22); p.box('plank', 0.1, 0.9, 0.12, x, 2.2, 2.22); }
      gable(p, 'wood', 6.2, 5, 3.3, 2); gable(p, 'snow', 6.3, 5.1, 3.5, 2); p.box('brick', 0.8, 2.4, 0.8, 1.8, 5, -0.8); p.box('snow', 0.9, 0.2, 0.9, 1.8, 6.25, -0.8); p.box('plank', 6, 0.14, 1.8, 0, 0.8, 3.1); for (const i of steps(3)) p.box(i % 2 ? 'blue' : 'red', 0.12, 1.7, 0.06, 2.1 + i * 0.22, 1.7, 2.4, -0.1);
      break;
    case 'catchnet':
      for (const i of steps(5)) p.tube(i % 2 ? 'red' : 'yellow', 0.07, 0.08, 2, -3.6 + i * 1.8, 0.95, 0, 7); for (const y of steps(6)) p.box('red', 7.2, 0.03, 0.03, 0, 0.25 + y * 0.3, 0); for (const i of steps(18)) p.box('red', 0.02, 1.5, 0.02, -3.5 + i * 0.41, 1, 0);
      break;
  }
}

export interface StructuresHandle { readonly pieces: number; readonly draws: number; dispose(): void }
export interface StructureMountOpts { snapToGround?: boolean; lateralShift?: number; spread?: number; parent?: TransformNode }

/** Seeded dents so a boulder is not a ball: a pure function of the vertex's own direction, so shared corners stay shared. */
export function dent(mesh: Mesh, amount: number, seed: number): void {
  const p = mesh.getVerticesData(VertexBuffer.PositionKind); if (!p) return;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], n = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 - seed * 1.3) * 0.6 + Math.sin(y * 4.3 + x * 1.7 + seed * 2.1) * 0.4, k = 1 + n * amount;
    p[i] = x * k; p[i + 1] = y * k; p[i + 2] = z * k;
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, p, false);
  mesh.convertToFlatShadedMesh();
}

/** Build every structure of `keys` (venueStructures). Null when the knob is off or there is nothing to build. */
export function mountStructures(scene: Scene, keys: readonly string[], opts: StructureMountOpts = {}): StructuresHandle | null {
  if (!structuresOn()) return null;
  const phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';
  const spots = keys.flatMap((k) => VENUE_STRUCTURES[k] ?? []).filter((s) => !(phone && s.far));
  if (!spots.length) return null;
  const root = new TransformNode('venue_structures', scene); if (opts.parent) root.parent = opts.parent;
  const groups = new Map<Mat, Mesh[]>(), owned: { dispose(): void }[] = [], boards: Mesh[] = [], boardMats = new Map<number, PBRMaterial>();
  const boardMat = (v: number): PBRMaterial => {
    const i = v % BOARDS.length; let m = boardMats.get(i);
    if (!m) {
      const b = BOARDS[i]; let tex: DynamicTexture | null = null;
      try { tex = signTexture(scene, b.lines, { bg: b.bg, fg: b.fg, accent: b.accent, w: 512, h: 200 }); } catch { /* headless canvas: the plain board */ }
      m = new PBRMaterial(`vs_board_${i}_m`, scene); m.metallic = 0; m.roughness = 0.6; m.albedoColor = Color3.Black();
      m.emissiveColor = tex ? Color3.White() : Color3.FromHexString(b.bg); if (tex) { m.emissiveTexture = tex; owned.push(tex); }
      boardMats.set(i, m); owned.push(m);
    }
    return m;
  };
  if (opts.snapToGround) for (const m of scene.meshes) if (m.isPickable && m.isEnabled() && m.isVisible) m.computeWorldMatrix(true);
  const groundY = (x: number, z: number): number => {
    if (!opts.snapToGround) return 0;
    const hit = scene.pickWithRay(new Ray(new Vector3(x, 400, z), Vector3.Down(), 800), (m) => m.isPickable && m.isEnabled() && m.isVisible);
    return hit?.hit && hit.pickedPoint ? hit.pickedPoint.y : 0;
  };
  const k = opts.spread ?? 1, shift = opts.lateralShift ?? 0, lifts: Vector3[] = [];
  for (const s of spots) {
    const x = (s.x === 0 ? 0 : s.x + Math.sign(s.x) * shift) * k, z = s.z * k, y = groundY(x, z);
    const frame = Quaternion.RotationYawPitchRoll(s.yaw, 0, 0), origin = new Vector3(x, y, z);
    const put = (mat: Mat, mesh: Mesh, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0): void => {
      place(mesh, px, py, pz, rx, ry, rz); const list = groups.get(mat) ?? []; list.push(mesh); groups.set(mat, list);
    };
    const place = (mesh: Mesh, px: number, py: number, pz: number, rx: number, ry: number, rz: number): void => {
      mesh.rotationQuaternion = frame.multiply(Quaternion.FromEulerAngles(rx, ry, rz));
      mesh.position = new Vector3(px, py, pz).scale(s.k).applyRotationQuaternion(frame).add(origin);
      mesh.scaling.scaleInPlace(s.k); mesh.isPickable = false;
    };
    draw({
      box: (m, w, h, d, px, py, pz, rx, ry, rz) => put(m, MeshBuilder.CreateBox('vs', { width: w, height: h, depth: d }, scene), px, py, pz, rx, ry, rz),
      tube: (m, top, bottom, h, px, py, pz, sides = 10, rx, rz) => put(m, MeshBuilder.CreateCylinder('vs', { diameterTop: top, diameterBottom: bottom, height: h, tessellation: sides }, scene), px, py, pz, rx, 0, rz),
      ball: (m, d, px, py, pz, sy = 1, rough = 0) => {
        const b = MeshBuilder.CreateSphere('vs', { diameter: d, segments: rough ? 5 : 6 }, scene); if (rough) dent(b, rough, x * 0.7 + z * 1.3 + px);
        b.scaling.y = sy; put(m, b, px, py, pz);
      },
      board: (v, w, h, px, py, pz) => {
        const b = MeshBuilder.CreatePlane(`vs_board_${boards.length}`, { width: w, height: h }, scene); place(b, px, py, pz, 0, Math.PI, 0);   // a plane's front looks down −z
        b.material = boardMat(v); b.parent = root; boards.push(b);
      },
    }, s);
    if (s.kind === 'lift') lifts.push(new Vector3(x, y + 8.2 * s.k, z));
  }
  // the lift's cables, tower to tower, with a chair hung on every span
  const chair = (a: Vector3, b: Vector3, side: number): void => {
    const d = b.subtract(a), len = d.length(), mid = a.add(b).scale(0.5); mid.x += side * 1.8;
    const rope = MeshBuilder.CreateCylinder('vs', { diameter: 0.07, height: len, tessellation: 5 }, scene); rope.position = mid; rope.rotation.x = Math.PI / 2 - Math.atan2(d.y, d.z);
    const add = (m: Mat, w: number, h: number, dp: number, dy: number, dz = 0): void => { const c = MeshBuilder.CreateBox('vs', { width: w, height: h, depth: dp }, scene); c.position.set(mid.x, mid.y + dy, mid.z + dz); groups.set(m, [...(groups.get(m) ?? []), c]); };
    groups.set('dark', [...(groups.get('dark') ?? []), rope]);
    add('steel', 0.07, 2, 0.07, -1); add('blue', 1.7, 0.1, 0.5, -2.2); add('blue', 1.7, 0.6, 0.08, -1.9, -0.25);
  };
  for (let i = 1; i < lifts.length; i++) for (const side of [-1, 1]) chair(lifts[i - 1], lifts[i], side);

  const merged: Mesh[] = [];
  for (const [name, parts] of groups) {
    const one = Mesh.MergeMeshes(parts, true, true); if (!one) continue;
    const [hex, surface, metal, glow] = MATS[name];
    const m = new PBRMaterial(`vs_${name}_m`, scene); m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.metallic = metal; m.roughness = glow ? 0.6 : 0.82;
    if (glow) m.emissiveColor = Color3.FromHexString(hex).toLinearSpace().scale(glow);
    one.name = `vs_${name}`; one.parent = root; one.isPickable = false; one.receiveShadows = !glow;
    if (surface && kitSurfaceOn() && boxUv2(one, surface)) dressMaterial(scene, m, surface);
    one.material = m; one.freezeWorldMatrix(); owned.push(m); merged.push(one);
  }
  console.info(`[FEL-PROPS] built ${spots.length} structures for ${keys.join(', ')} in ${merged.length + boards.length} draws`);
  return {
    pieces: spots.length, draws: merged.length + boards.length,
    dispose() { for (const m of [...merged, ...boards]) m.dispose(); for (const o of owned) o.dispose(); root.dispose(); owned.length = 0; },
  };
}
