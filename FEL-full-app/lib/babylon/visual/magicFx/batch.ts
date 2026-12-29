/**
 * THE KIT'S PEN (lane/magic-fx): quads written straight into one buffer a layer and drawn in one call each. Two layers: `body` (blended: the coloured shape,
 * which reads in full daylight, where light added to a bright ground shows nothing) and `glow` (added on top: the hot core). So a whole fight's effects cost at
 * most two draws, and a frame allocates nothing: the arrays, the views into them and the meshes are made once.
 *
 * They are drawn before every see-through thing that has no place of its own (alphaIndex), so a warning ring or a wind-up is always painted over them, never under.
 */
import { BoundingInfo, Buffer, Color3, Material, Mesh, StandardMaterial, Vector3, VertexBuffer, type Camera, type Scene, type SubMesh, type Texture } from '@babylonjs/core';
import { UV, type Tile } from './atlas';

export type RGB = readonly [number, number, number];
export type Layer = 0 | 1;
export const BODY: Layer = 0, GLOW: Layer = 1;
/** Its place among the see-through things: over every sea and floor that has a place of its own (Venice 10, the Coast 1000 and 1001), under all that has none: the warnings. */
export const ORDER = 1e6;
const STRIDE = 9, CHUNK = 32;
/** Where the light on a stone or a crystal comes from (its faces are lit by hand: one constant sun, high and to the side). */
const SUN: RGB = [0.42, 0.82, -0.39];

class Quads {
  readonly mesh: Mesh; readonly data: Float32Array; private readonly buf: Buffer; private readonly views: Float32Array[] = []; private readonly sub: SubMesh; n = 0; at = 0; dropped = 0;
  constructor(scene: Scene, name: string, readonly cap: number, readonly mat: StandardMaterial, order: number) {
    this.data = new Float32Array(cap * 4 * STRIDE); const engine = scene.getEngine();
    for (let q = CHUNK; q <= cap; q += CHUNK) this.views.push(this.data.subarray(0, q * 4 * STRIDE)); if (cap % CHUNK) this.views.push(this.data);
    const idx = cap * 4 > 65535 ? new Uint32Array(cap * 6) : new Uint16Array(cap * 6); for (let q = 0; q < cap; q++) { const v = q * 4, i = q * 6; idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3; }
    this.mesh = new Mesh(name, scene); this.buf = new Buffer(engine, this.data, true, STRIDE);
    this.mesh.setVerticesBuffer(this.buf.createVertexBuffer(VertexBuffer.PositionKind, 0, 3)); this.mesh.setVerticesBuffer(this.buf.createVertexBuffer(VertexBuffer.ColorKind, 3, 4)); this.mesh.setVerticesBuffer(this.buf.createVertexBuffer(VertexBuffer.UVKind, 7, 2));
    this.mesh.setIndices(idx, cap * 4); this.sub = this.mesh.subMeshes[0]; this.sub.indexCount = 0; this.sub.setBoundingInfo(new BoundingInfo(new Vector3(-1, -1, -1), new Vector3(1, 1, 1)));   // (a part of a mesh sorts by bounds of its own)
    const m = this.mesh; /* (the light rig casts no shadow from a name that starts with __) */ m.material = mat; m.hasVertexAlpha = true; m.useVertexColors = true; m.isPickable = false; m.receiveShadows = false; m.applyFog = false; m.alwaysSelectAsActiveMesh = true; m.doNotSyncBoundingInfo = true; m.alphaIndex = order; m.setEnabled(false);
    (m.metadata ??= {}).felFx = true;
  }
  end(): void {
    this.sub.indexCount = this.n * 6; if (!this.n) return;
    const v = this.views[Math.min(this.views.length - 1, Math.ceil(this.n / CHUNK) - 1)]; this.buf.updateDirectly(v, 0);
  }
  dispose(): void { this.mesh.dispose(); this.buf.dispose(); this.mat.dispose(); }
}

/** An unlit material whose colour and strength are the vertices' and whose shape is the sheet's. Never a plugin: nothing to register, both shader languages Babylon's own. */
function fxMat(scene: Scene, name: string, tex: Texture, add: boolean): StandardMaterial {
  const m = new StandardMaterial(name, scene); m.disableLighting = true; m.emissiveColor = Color3.White(); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.opacityTexture = tex; m.backFaceCulling = false; m.disableDepthWrite = true;
  // It keeps the SCENE's image processing. Turning it off here was tried and measured: fire went to pale peach, because the tone curve is laid over the whole picture afterwards and waits for the colour this gives it.
  m.transparencyMode = Material.MATERIAL_ALPHABLEND; m.alphaMode = add ? 1 : 2; return m;   // (1 = ALPHA_ADD, 2 = ALPHA_COMBINE)
}

export class Pen {
  private readonly q: [Quads, Quads];
  /** The camera: right, up, forward, eye. */
  /** Everything written is this strong (an effect is held back where a foe is winding up). */
  gain = 1; glowGain = 1;
  /** Above 0 the glow is painted into the body at this strength, not added on top: one mesh and one draw for both. For a phone's fight modes, whose rows are full. */
  fold = 0;
  readonly R = [1, 0, 0]; readonly U = [0, 1, 0]; readonly F = [0, 0, 1]; readonly E = [0, 0, 0];
  constructor(scene: Scene, tex: Texture, caps: readonly [number, number]) { this.q = [new Quads(scene, '__fxkit_body', caps[0], fxMat(scene, 'fxkit_body_m', tex, false), ORDER), new Quads(scene, '__fxkit_add', caps[1], fxMat(scene, 'fxkit_add_m', tex, true), ORDER + 1)]; }
  get meshes(): readonly Mesh[] { return [this.q[0].mesh, this.q[1].mesh]; }
  /** Quads drawn in the last frame, body and glow, and how many found no room. */
  get counts(): { body: number; glow: number; dropped: number } { return { body: this.q[0].n, glow: this.q[1].n, dropped: this.q[0].dropped + this.q[1].dropped }; }

  begin(cam: Camera | null): void {
    for (const b of this.q) { b.n = 0; b.at = 0; b.dropped = 0; }
    if (!cam) return; const m = cam.getWorldMatrix().m; for (let i = 0; i < 3; i++) { this.R[i] = m[i]; this.U[i] = m[4 + i]; this.F[i] = m[8 + i]; this.E[i] = m[12 + i]; }
  }
  /** Sends the frame's quads. A layer with nothing in it is off, which is no draw at all. */
  end(): void { for (const b of this.q) { b.end(); if (b.mesh.isEnabled() !== b.n > 0) b.mesh.setEnabled(b.n > 0); } }

  /** Four corners in order round the quad; (u0,v0) is the first corner, (u1,v1) the third. `a2`, `s2`: the strength and shade of the third and fourth corners. */
  private put(l: Layer, t: Tile, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, c: RGB, a: number, a2: number, c2: RGB = c, u0 = 0, u1 = 1): void {
    const g = l === GLOW ? this.gain * this.glowGain * (this.fold || 1) : this.gain, b = this.q[this.fold ? BODY : l]; a *= g; a2 *= g; if (!(a > 0.004) && !(a2 > 0.004)) return; if (b.n >= b.cap) { b.dropped++; return; }
    const d = b.data, uv = UV[t], U0 = uv[0] + (uv[2] - uv[0]) * u0, U1 = uv[0] + (uv[2] - uv[0]) * u1; let i = b.at;
    d[i++] = ax; d[i++] = ay; d[i++] = az; d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i++] = a; d[i++] = U0; d[i++] = uv[1];
    d[i++] = bx; d[i++] = by; d[i++] = bz; d[i++] = c[0]; d[i++] = c[1]; d[i++] = c[2]; d[i++] = a; d[i++] = U0; d[i++] = uv[3];
    d[i++] = cx; d[i++] = cy; d[i++] = cz; d[i++] = c2[0]; d[i++] = c2[1]; d[i++] = c2[2]; d[i++] = a2; d[i++] = U1; d[i++] = uv[3];
    d[i++] = dx; d[i++] = dy; d[i++] = dz; d[i++] = c2[0]; d[i++] = c2[1]; d[i++] = c2[2]; d[i++] = a2; d[i++] = U1; d[i++] = uv[1];
    b.at = i; b.n++;
  }

  /** One piece of a swept body: `p` and `q` are neighbouring slices of it, `i` and `j` the same place in both; the next point of each slice is its far edge. */
  quad(l: Layer, t: Tile, p: Float32Array, i: number, q: Float32Array, j: number, c: RGB, a: number, c2: RGB, a2: number): void { this.put(l, t, p[i], p[i + 1], p[i + 2], q[j], q[j + 1], q[j + 2], q[j + 3], q[j + 4], q[j + 5], p[i + 3], p[i + 4], p[i + 5], c, a, a2, c2); }
  /** A picture facing the camera, w × h metres, turned by `rot`. */
  sprite(l: Layer, t: Tile, x: number, y: number, z: number, w: number, h: number, rot: number, c: RGB, a: number): void {
    const s = Math.sin(rot), k = Math.cos(rot), R = this.R, U = this.U, hw = w / 2, hh = h / 2;
    const rx = (R[0] * k + U[0] * s) * hw, ry = (R[1] * k + U[1] * s) * hw, rz = (R[2] * k + U[2] * s) * hw, ux = (U[0] * k - R[0] * s) * hh, uy = (U[1] * k - R[1] * s) * hh, uz = (U[2] * k - R[2] * s) * hh;
    this.put(l, t, x - rx - ux, y - ry - uy, z - rz - uz, x - rx + ux, y - ry + uy, z - rz + uz, x + rx + ux, y + ry + uy, z + rz + uz, x + rx - ux, y + ry - uy, z + rz - uz, c, a, a);
  }
  /** A picture lying on the ground, `size` metres across. */
  flat(l: Layer, t: Tile, x: number, y: number, z: number, size: number, rot: number, c: RGB, a: number): void {
    const s = Math.sin(rot) * size / 2, k = Math.cos(rot) * size / 2; this.put(l, t, x - k + s, y, z - s - k, x - k - s, y, z - s + k, x + k - s, y, z + s + k, x + k + s, y, z + s - k, c, a, a);
  }
  /** A picture on any plane: `r` and `u` are its half-width and half-height as vectors. */
  plane(l: Layer, t: Tile, x: number, y: number, z: number, rx: number, ry: number, rz: number, ux: number, uy: number, uz: number, c: RGB, a: number): void {
    this.put(l, t, x - rx - ux, y - ry - uy, z - rz - uz, x - rx + ux, y - ry + uy, z - rz + uz, x + rx + ux, y + ry + uy, z + rz + uz, x + rx - ux, y + ry - uy, z + rz - uz, c, a, a);
  }
  /** A stroke from A to B, `wa` wide at A and `wb` at B, always broadside to the camera; the picture's left end is A. */
  stroke(l: Layer, t: Tile, ax: number, ay: number, az: number, bx: number, by: number, bz: number, wa: number, wb: number, c: RGB, a: number, a2 = a, c2: RGB = c, u0 = 0, u1 = 1): void {
    const dx = bx - ax, dy = by - ay, dz = bz - az, ex = this.E[0] - (ax + bx) / 2, ey = this.E[1] - (ay + by) / 2, ez = this.E[2] - (az + bz) / 2;
    let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const k = Math.hypot(sx, sy, sz); if (!(k > 1e-6)) return; sx /= 2 * k; sy /= 2 * k; sz /= 2 * k;
    this.put(l, t, ax - sx * wa, ay - sy * wa, az - sz * wa, ax + sx * wa, ay + sy * wa, az + sz * wa, bx + sx * wb, by + sy * wb, bz + sz * wb, bx - sx * wb, by - sy * wb, bz - sz * wb, c, a, a2, c2, u0, u1);
  }
  /** A flame, a petal, a fang: the picture stands on `x,y,z` and points along (dx,dy,dz) (its own length), `w` wide, broadside to the camera. */
  stand(l: Layer, t: Tile, x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number, c: RGB, a: number): void {
    const ex = this.E[0] - x, ey = this.E[1] - y, ez = this.E[2] - z; let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const k = Math.hypot(sx, sy, sz); if (!(k > 1e-6)) return; const h = w / 2 / k; sx *= h; sy *= h; sz *= h;
    this.put(l, t, x + sx, y + sy, z + sz, x + sx + dx, y + sy + dy, z + sz + dz, x - sx + dx, y - sy + dy, z - sz + dz, x - sx, y - sy, z - sz, c, a, a);
  }
  /**
   * A ribbon through `n` points of `p` (x, y, z after each other), `w0` wide at the first and `w1` at the last, strength `a0` to `a1`, the picture stretched once
   * along it. The joints share their sides, so it bends without a gap.
   */
  ribbon(l: Layer, t: Tile, p: Float32Array, n: number, w0: number, w1: number, c0: RGB, a0: number, c1: RGB, a1: number, belly = 0): void {
    if (n < 2) return; let ox = 0, oy = 0, oz = 0, oa = 0, pc: RGB = c0;
    for (let i = 0; i < n; i++) {
      const k = i * 3, u = i / (n - 1), a = i > 0 ? k - 3 : k, b = i < n - 1 ? k + 3 : k, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], ex = this.E[0] - p[k], ey = this.E[1] - p[k + 1], ez = this.E[2] - p[k + 2];
      let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex; const m = Math.hypot(sx, sy, sz), w = (w0 + (w1 - w0) * u + belly * Math.sin(Math.PI * u)) / 2 / (m > 1e-6 ? m : 1); sx *= w; sy *= w; sz *= w;
      const al = a0 + (a1 - a0) * u, cc: RGB = u < 0.5 ? c0 : c1;
      if (i > 0) { const x0 = p[k - 3], y0 = p[k - 2], z0 = p[k - 1]; this.put(l, t, x0 - ox, y0 - oy, z0 - oz, x0 + ox, y0 + oy, z0 + oz, p[k] + sx, p[k + 1] + sy, p[k + 2] + sz, p[k] - sx, p[k + 1] - sy, p[k + 2] - sz, pc, oa, al, cc, (i - 1) / (n - 1), u); }
      ox = sx; oy = sy; oz = sz; oa = al; pc = cc;
    }
  }

  /** The sheet a blade cuts: `n` places of its tip and of its foot (x, y, z after each other, newest first), strongest at the newest, bright along the tip's side. */
  web(l: Layer, t: Tile, tip: Float32Array, foot: Float32Array, n: number, c0: RGB, c1: RGB, a: number, from = 0): void {
    for (let i = 1; i < n; i++) { const u0 = (i - 1) / (n - 1), u1 = i / (n - 1), k = i * 3, j = k - 3, m = (p: Float32Array, q: Float32Array, o: number) => q[o] + (p[o] - q[o]) * from; this.put(l, t, m(tip, foot, j), m(tip, foot, j + 1), m(tip, foot, j + 2), tip[j], tip[j + 1], tip[j + 2], tip[k], tip[k + 1], tip[k + 2], m(tip, foot, k), m(tip, foot, k + 1), m(tip, foot, k + 2), u0 < 0.4 ? c0 : c1, a * (1 - u0) * (1 - u0), a * (1 - u1) * (1 - u1), u1 < 0.4 ? c0 : c1, u0, u1); }
  }

  private readonly tone: [number, number, number] = [0, 0, 0];
  /** One face of a solid: lit by the hand-set sun, left out when it looks away. Corners in order, `k` its own shade. */
  private face(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, mx: number, my: number, mz: number, c: RGB, a: number): void {
    let nx = (cy - ay) * (dz - bz) - (cz - az) * (dy - by), ny = (cz - az) * (dx - bx) - (cx - ax) * (dz - bz), nz = (cx - ax) * (dy - by) - (cy - ay) * (dx - bx); const L = Math.hypot(nx, ny, nz); if (!(L > 1e-9)) return; nx /= L; ny /= L; nz /= L;
    const gx = (ax + bx + cx + dx) / 4, gy = (ay + by + cy + dy) / 4, gz = (az + bz + cz + dz) / 4; if (nx * (gx - mx) + ny * (gy - my) + nz * (gz - mz) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (nx * (this.E[0] - gx) + ny * (this.E[1] - gy) + nz * (this.E[2] - gz) <= 0) return;
    const lit = 0.62 + 0.62 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]), T = this.tone; T[0] = c[0] * lit; T[1] = c[1] * lit; T[2] = c[2] * lit; this.put(BODY, 'solid', ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, T, a, a);
  }
  /** A crystal (or a splinter of stone): four long faces from the foot to the point, widest at `belly` of its length. */
  shard(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number, roll: number, c: RGB, a: number, belly = 0.3): void {
    const L = Math.hypot(dx, dy, dz); if (!(L > 1e-4) || !(w > 1e-4)) return; const fx = dx / L, fy = dy / L, fz = dz / L; let px = Math.abs(fy) < 0.9 ? -fz : 1, py = 0, pz = Math.abs(fy) < 0.9 ? fx : 0; const pd = px * fx + py * fy + pz * fz; px -= fx * pd; py -= fy * pd; pz -= fz * pd; const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
    const qx = fy * pz - fz * py, qy = fz * px - fx * pz, qz = fx * py - fy * px, bx = x + dx * belly, by = y + dy * belly, bz = z + dz * belly, h = w / 2; let lx = 0, ly = 0, lz = 0;
    for (let k = 0; k <= 4; k++) { const g = roll + k * Math.PI / 2, s = Math.sin(g) * h, o = Math.cos(g) * h * (k % 2 ? 0.72 : 1), vx = bx + px * o + qx * s, vy = by + py * o + qy * s, vz = bz + pz * o + qz * s; if (k) this.face(x, y, z, lx, ly, lz, x + dx, y + dy, z + dz, vx, vy, vz, bx, by, bz, c, a); lx = vx; ly = vy; lz = vz; }
  }
  private readonly box = new Float32Array(24);
  /** A stone: a cube with its corners knocked about (the same ones for the same `seed`), turned by two angles. */
  rock(x: number, y: number, z: number, size: number, ra: number, rb: number, seed: number, c: RGB, a: number): void {
    const B = this.box, sa = Math.sin(ra), ca = Math.cos(ra), sb = Math.sin(rb), cb = Math.cos(rb), h = size / 2;
    for (let i = 0; i < 8; i++) { const j = (k: number) => 0.68 + 0.42 * Math.abs(Math.sin(seed * 12.9 + i * 7.3 + k * 3.7)); const lx = (i & 1 ? h : -h) * j(1), ly = (i & 2 ? h : -h) * j(2), lz = (i & 4 ? h : -h) * j(3), mx = lx * ca - lz * sa, mz = lx * sa + lz * ca; B[i * 3] = x + mx; B[i * 3 + 1] = y + ly * cb - mz * sb; B[i * 3 + 2] = z + ly * sb + mz * cb; }
    for (let f = 0; f < 6; f++) { const o = ROCK[f], A = o[0] * 3, D = o[1] * 3, C = o[2] * 3, G = o[3] * 3; this.face(B[A], B[A + 1], B[A + 2], B[D], B[D + 1], B[D + 2], B[C], B[C + 1], B[C + 2], B[G], B[G + 1], B[G + 2], x, y, z, c, a); }
  }
  dispose(): void { for (const b of this.q) b.dispose(); }
}
const ROCK = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]] as const;
