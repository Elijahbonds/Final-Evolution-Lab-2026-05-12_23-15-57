// courtPhysical — THE NET MOVES (lane/hoops-anim, owner queue 2026-12-08 item 3 "game-physical": "a real moving net (cloth or verlet;
// phones may keep a cheap version inside budget)").
//
// Every hoop in the 1v1 / 3v3 drew a STILL net: the court's net mesh (VenueKit's cylinder, or the venue hoop's own net faces) never moved,
// and on a make HoopJuice laid a wireframe sock over it that squashed and swayed for the beat. Here the net's OWN vertices move: a small
// verlet cloth (NET_RINGS rings × NET_SEGS around, the top ring pinned to the iron) under gravity, held to its rest shape by springs along
// the cords and round the rings, pushed by the ball (a sphere the particles cannot enter) — so a swish whips the bottom of the net through
// and it swings and settles, a ball dropping through the side drags it, a rim roll brushes it, and a still ball leaves it hanging still.
//
// NO NEW DRAW: the layer finds the net among the court's meshes (the vertices of any mesh that sit inside the net's volume under the play
// rim: under the ring, inside its radius, above its bottom) and moves those vertices on the mesh's own (now updatable) buffer. A mesh is
// made geometry-unique first, so a hoop that shares its geometry with another (the far court's) moves alone. When the cloth is at rest the
// buffer is not touched (no upload). Phones: `hoops.movingNet` 1 runs it on desktop / TV only (the phone keeps the make's sock, today's
// cheap net); 2 on phones too.
//
// Visual only: nothing here reads or writes the ball, a score, a timer or a random number; the ball is read, never moved.
import { Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Mesh, Observer, Scene } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

/** 0 = the still net, as before; 1 = the moving net on desktop and TV (phones keep today's net); 2 = phones too. Knob `hoops.movingNet`. */
export const MOVING_NET = 1;
/** The cloth: rings from the iron down, particles round each ring. (new) */
export const NET_RINGS = 5, NET_SEGS = 12;
/** The net's volume under the rim (m): its depth, its radius at the top and at the bottom (VenueKit's 0.44 / 0.30 m cylinder, a little
 *  slack so a venue net's knots are inside), and a band under the iron kept out (the ring itself never moves). */
export const NET_DEPTH_M = 0.5, NET_TOP_R_M = 0.27, NET_BOTTOM_R_M = 0.2, NET_IRON_BAND_M = 0.025;
/** Gravity (m/s²), the velocity kept a 60 Hz step (damping), the springs' stiffness (share of the error closed an iteration), the
 *  pull back toward the rest shape (share a step: a net's knots are stiff), and the iterations a step. (new) */
export const NET_G = 9.8, NET_KEEP = 0.94, NET_STIFF = 0.8, NET_REST_PULL = 0.04, NET_ITER = 3;
/** The cloth's bottom ring radius (m): a real net tapers to a mouth NARROWER than the ball (0.11 < 0.125), so every make — a swish
 *  dead centre too — pushes the bottom out and down as the ball goes through. The mesh's own shape is not changed (offsets only). */
export const NET_CLOTH_BOTTOM_R_M = 0.11;
/** The ball's radius (m) plus the cords' thickness: no particle inside it. */
export const NET_BALL_R = 0.125;
/** The cloth is at rest (no buffer update) when no particle is further than this from its rest spot (m) and none moves faster (m/s). */
export const NET_REST_M = 0.002, NET_REST_MPS = 0.02;
/** The court's net is looked for every SCAN_EVERY frames, SCAN_TRIES times (a venue hoop loads after the mode mounts). */
export const SCAN_EVERY = 30, SCAN_TRIES = 40;
/** A mesh with more vertices than this is never the net. (Measured on the 1v1 rig: the court's visible hoop is ONE generated mesh — pole,
 *  board, iron and net, 77,699 vertices, `meshy_hoop_0_Mesh_0`; VenueKit's own `hoopnet` is hidden under it. Only the net's span of its
 *  position buffer is uploaded when the cloth moves: see `range` below.) */
export const SCAN_MAX_VERTS = 250000;

export function movingNetOn(phone: boolean): boolean {
  const k = feel('hoops.movingNet', MOVING_NET);
  return phone ? k >= 1.5 : k >= 0.5;
}

/** THE CLOTH (pure; no scene). Particle (r, s): ring r (0 = the iron, pinned) and segment s round it, in rim-local metres (+y up). */
export class NetCloth {
  readonly n = NET_RINGS * NET_SEGS;
  readonly rest = new Float32Array(this.n * 3);
  readonly p = new Float32Array(this.n * 3);
  readonly prev = new Float32Array(this.n * 3);
  private readonly links: [number, number, number][] = [];
  constructor(readonly depth = NET_DEPTH_M * 0.84, readonly topR = 0.22, readonly bottomR = NET_CLOTH_BOTTOM_R_M) {
    for (let r = 0; r < NET_RINGS; r++) for (let s = 0; s < NET_SEGS; s++) {
      const h = r / (NET_RINGS - 1), rad = topR + (bottomR - topR) * h, a = (s / NET_SEGS) * Math.PI * 2, i = (r * NET_SEGS + s) * 3;
      this.rest[i] = Math.cos(a) * rad; this.rest[i + 1] = -h * depth; this.rest[i + 2] = Math.sin(a) * rad;
    }
    this.p.set(this.rest); this.prev.set(this.rest);
    const d = (a: number, b: number) => Math.hypot(this.rest[a * 3] - this.rest[b * 3], this.rest[a * 3 + 1] - this.rest[b * 3 + 1], this.rest[a * 3 + 2] - this.rest[b * 3 + 2]);
    for (let r = 0; r < NET_RINGS; r++) for (let s = 0; s < NET_SEGS; s++) {
      const a = r * NET_SEGS + s;
      const round = r * NET_SEGS + ((s + 1) % NET_SEGS); this.links.push([a, round, d(a, round)]);
      if (r + 1 < NET_RINGS) {   // the cords: straight down and the diamond's two diagonals
        for (const ds of [0, 1, NET_SEGS - 1]) { const b = (r + 1) * NET_SEGS + ((s + ds) % NET_SEGS); this.links.push([a, b, d(a, b)]); }
      }
    }
  }
  /** One step (dt s) with the ball's centre in rim-local metres (null: no ball near). Returns whether the cloth is moving. */
  step(dt: number, ball: { x: number; y: number; z: number } | null): boolean {
    if (!(dt > 0)) return this.moving();
    const keep = Math.pow(NET_KEEP, dt * 60), g = NET_G * dt * dt, pull = 1 - Math.pow(1 - NET_REST_PULL, dt * 60);
    const { p, prev, rest } = this;
    for (let i = NET_SEGS; i < this.n; i++) {
      const o = i * 3;
      for (let k = 0; k < 3; k++) { const v = (p[o + k] - prev[o + k]) * keep; prev[o + k] = p[o + k]; p[o + k] += v; }
      if (p[o + 1] > rest[o + 1]) p[o + 1] -= g * 0.5;   // (the rest shape is the net hanging: gravity only brings a lifted knot back down)
      for (let k = 0; k < 3; k++) p[o + k] += (rest[o + k] - p[o + k]) * pull;
    }
    for (let it = 0; it < NET_ITER; it++) {
      for (const [a, b, L] of this.links) {
        const ao = a * 3, bo = b * 3; const dx = p[bo] - p[ao], dy = p[bo + 1] - p[ao + 1], dz = p[bo + 2] - p[ao + 2];
        const l = Math.hypot(dx, dy, dz) || 1e-6; const e = ((l - L) / l) * 0.5 * NET_STIFF;
        const ap = a >= NET_SEGS, bp = b >= NET_SEGS; const wa = ap ? (bp ? 1 : 2) : 0, wb = bp ? (ap ? 1 : 2) : 0;
        p[ao] += dx * e * wa; p[ao + 1] += dy * e * wa; p[ao + 2] += dz * e * wa;
        p[bo] -= dx * e * wb; p[bo + 1] -= dy * e * wb; p[bo + 2] -= dz * e * wb;
      }
      if (ball) for (let i = NET_SEGS; i < this.n; i++) {
        const o = i * 3; const dx = p[o] - ball.x, dy = p[o + 1] - ball.y, dz = p[o + 2] - ball.z; const l = Math.hypot(dx, dy, dz);
        if (l < NET_BALL_R && l > 1e-6) { const k = NET_BALL_R / l; p[o] = ball.x + dx * k; p[o + 1] = ball.y + dy * k; p[o + 2] = ball.z + dz * k; }
      }
    }
    return this.moving(dt);
  }
  /** Any particle off its rest spot or moving. */
  moving(dt = 1 / 60): boolean {
    for (let i = NET_SEGS * 3; i < this.n * 3; i++) if (Math.abs(this.p[i] - this.rest[i]) > NET_REST_M || Math.abs(this.p[i] - this.prev[i]) > NET_REST_MPS * dt) return true;
    return false;
  }
  /** The offset of the cloth from rest at a point of the net's surface: `h` 0 (the iron) .. 1 (the bottom), angle `a` (rad); into `out`. */
  offsetAt(h: number, a: number, out: { x: number; y: number; z: number }): void {
    const rf = Math.min(NET_RINGS - 1, Math.max(0, h * (NET_RINGS - 1))), r0 = Math.min(NET_RINGS - 2, Math.floor(rf)), tr = rf - r0;
    const sf = ((a / (Math.PI * 2)) % 1 + 1) % 1 * NET_SEGS, s0 = Math.floor(sf) % NET_SEGS, s1 = (s0 + 1) % NET_SEGS, ts = sf - Math.floor(sf);
    out.x = out.y = out.z = 0;
    for (const [r, wr] of [[r0, 1 - tr], [r0 + 1, tr]] as const) for (const [s, ws] of [[s0, 1 - ts], [s1, ts]] as const) {
      const o = (r * NET_SEGS + s) * 3, w = wr * ws;
      out.x += (this.p[o] - this.rest[o]) * w; out.y += (this.p[o + 1] - this.rest[o + 1]) * w; out.z += (this.p[o + 2] - this.rest[o + 2]) * w;
    }
  }
}

/** Which of a mesh's vertices are the net's (world positions, the rim's centre): inside the volume under the iron. Pure. */
export function netVertexPicks(world: Float32Array, rim: { x: number; y: number; z: number }): { idx: number; h: number; a: number }[] {
  const out: { idx: number; h: number; a: number }[] = [];
  for (let i = 0; i < world.length / 3; i++) {
    const x = world[i * 3] - rim.x, y = world[i * 3 + 1] - rim.y, z = world[i * 3 + 2] - rim.z;
    if (y > -NET_IRON_BAND_M || y < -NET_DEPTH_M) continue;
    const h = -y / NET_DEPTH_M, rMax = NET_TOP_R_M + (NET_BOTTOM_R_M - NET_TOP_R_M) * h;
    if (Math.hypot(x, z) > rMax) continue;
    out.push({ idx: i, h: Math.min(1, -y / (NET_DEPTH_M * 0.84)), a: Math.atan2(z, x) });
  }
  return out;
}

export interface MovingNetHandle { dispose(): void; readonly debug: { meshes: string[]; verts: number; span: number; moving: boolean; uploads: number } }

/** Mount the moving net on the court's net under `rim`. `ball` is read every frame. Returns a handle (inert when nothing was found or the
 *  knob is off on this device). */
export function mountMovingNet(scene: Scene, rim: Vector3, ball: () => AbstractMesh | null, phone: boolean): MovingNetHandle {
  const debug = { meshes: [] as string[], verts: 0, span: 0, moving: false, uploads: 0 };
  const inert: MovingNetHandle = { dispose() {}, debug };
  if (!movingNetOn(phone)) return inert;
  const work: Float32Array[] = [];
  const targets: { mesh: Mesh; base: Float32Array; picks: { idx: number; h: number; a: number }[]; inv: import('@babylonjs/core').Matrix; range: { from: number; count: number } }[] = [];
  // the court can finish loading after the mode mounts (a venue's hoop arrives late): look again every SCAN_EVERY frames, SCAN_TRIES times
  const scan = (): void => {
    for (const m of scene.meshes) {
      if (!m.isEnabled() || !m.isVisible || /^juice_|netglow|ball|shadow|ring/i.test(m.name) || targets.some((t) => t.mesh === m)) continue;
      if (m.getTotalVertices() > SCAN_MAX_VERTS) continue;   // (a whole venue in one mesh: not re-uploaded a frame for a net)
      const mesh = m as Mesh; if (typeof mesh.getVerticesData !== 'function' || (mesh as { hasThinInstances?: boolean }).hasThinInstances || (mesh as { isAnInstance?: boolean }).isAnInstance) continue;
      const bb = m.getBoundingInfo?.().boundingBox; if (!bb) continue;
      const lo = bb.minimumWorld, hi = bb.maximumWorld;
      if (hi.y < rim.y - NET_DEPTH_M || lo.y > rim.y || hi.x < rim.x - 0.3 || lo.x > rim.x + 0.3 || hi.z < rim.z - 0.3 || lo.z > rim.z + 0.3) continue;
      const local = mesh.getVerticesData(VertexBuffer.PositionKind); if (!local || mesh.skeleton) continue;
      m.computeWorldMatrix(true); const W = m.getWorldMatrix();
      const world = new Float32Array(local.length); const v = new Vector3();
      for (let i = 0; i < local.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(local[i], local[i + 1], local[i + 2], W, v); world[i] = v.x; world[i + 1] = v.y; world[i + 2] = v.z; }
      const picks = netVertexPicks(world, rim);
      if (picks.length < 6) continue;
      if (mesh.geometry && mesh.geometry.meshes.length > 1) mesh.makeGeometryUnique();
      mesh.setVerticesData(VertexBuffer.PositionKind, Float32Array.from(local), true);
      // the span of the buffer the net's vertices sit in: only it is uploaded (a whole hoop in one mesh is not re-sent for its net)
      let first = Infinity, last = -1; for (const pk of picks) { if (pk.idx < first) first = pk.idx; if (pk.idx > last) last = pk.idx; }
      const range = { from: first, count: last - first + 1 };
      targets.push({ mesh, base: Float32Array.from(local.subarray(first * 3, (last + 1) * 3)), picks: picks.map((pk) => ({ ...pk, idx: pk.idx - first })), inv: W.clone().invert(), range });
      work.push(new Float32Array(range.count * 3));
      debug.meshes.push(m.name); debug.verts += picks.length; debug.span += range.count;
    }
  };
  /** The net's span of the position buffer, straight to the GPU (bufferSubData) — or the whole buffer where a span cannot be sent. */
  const upload = (t: (typeof targets)[number], span: Float32Array): void => {
    const vb = t.mesh.getVertexBuffer(VertexBuffer.PositionKind);
    if (vb && vb.isUpdatable() && typeof vb.updateDirectly === 'function') { vb.updateDirectly(span, t.range.from * 3, false); return; }
    const all = t.mesh.getVerticesData(VertexBuffer.PositionKind); if (!all) return;
    const full = Float32Array.from(all); full.set(span, t.range.from * 3); t.mesh.updateVerticesData(VertexBuffer.PositionKind, full, false, false);
  };
  let tries = 0, sinceScan = SCAN_EVERY;
  const cloth = new NetCloth();
  const off = { x: 0, y: 0, z: 0 }, bl = { x: 0, y: 0, z: 0 }, d = new Vector3(), d2 = new Vector3();
  let wasMoving = false;
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    if (tries < SCAN_TRIES && ++sinceScan >= SCAN_EVERY) { sinceScan = 0; tries++; scan(); }
    if (!targets.length) return;
    const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
    const b = ball();
    let near: typeof bl | null = null;
    if (b && b.isEnabled()) { const q = b.getAbsolutePosition(); bl.x = q.x - rim.x; bl.y = q.y - rim.y; bl.z = q.z - rim.z; if (Math.hypot(bl.x, bl.z) < 0.6 && bl.y > -0.9 && bl.y < 0.4) near = bl; }
    if (!near && !wasMoving) return;   // still, and no ball near: nothing to do (no upload)
    const moving = cloth.step(dt, near);
    debug.moving = moving;
    if (!moving && !wasMoving) return;
    wasMoving = moving;
    targets.forEach((t, k) => {
      const out = work[k]; out.set(t.base);
      for (const pk of t.picks) {
        cloth.offsetAt(pk.h, pk.a, off);
        d.set(off.x, off.y, off.z); Vector3.TransformNormalToRef(d, t.inv, d2);   // the world offset into the mesh's own frame
        const o = pk.idx * 3; out[o] += d2.x; out[o + 1] += d2.y; out[o + 2] += d2.z;
      }
      upload(t, out);
    });
    debug.uploads++;
  });
  const handle: MovingNetHandle = {
    dispose() { scene.onBeforeRenderObservable.remove(obs); for (const t of targets) if (!t.mesh.isDisposed()) upload(t, t.base); },
    debug,
  };
  if (process.env.NODE_ENV === 'development') ((scene.metadata ??= {}) as { movingNet?: MovingNetHandle }).movingNet = handle;   // the rig probe's seam
  return handle;
}
