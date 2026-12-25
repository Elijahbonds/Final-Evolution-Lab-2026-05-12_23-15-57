// GROUND DECALS (vis-foundation-2 A9.14, routed from vis-combat 2026-10-13) — scuffs and footprints, pooled.
//
// The audit (A4): "Missing: decals (scuffs, tyre marks, footprints)". A planted cut, a slide, a fighter's pivot leaves
// nothing on the floor, so a hard-fought round looks exactly like the first second of it. This is one shared pool per
// scene: a flat quad per kind (scuff, foot), every live mark a THIN INSTANCE of it — one draw per kind however many marks
// are down — in a ring buffer (the oldest mark is reused when the pool is full), each fading out over its life through a
// per-instance colour. The textures are painted in code. Modes stamp through `scene.metadata.felDecals` (mounted by the
// rig after load on the wave-2 modes): `felDecals.stamp('scuff', x, z, yaw)`.
//
// Lying a hair over the floor with a depth offset (no z-fight), unlit-ish (a dark multiply read), never casting, never
// pickable. Phones get a smaller pool and shorter lives.

import { Color3, DynamicTexture, Matrix, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';
import type { Mesh, Observer, Scene, TransformNode } from '@babylonjs/core';
import type { QualityTier } from '../scene/QualityTier';
import { sceneModeId, wave2Look } from '../scene/lookPolicy';

export type DecalKind = 'scuff' | 'foot' | 'carve' | 'tyre';
export const DECAL_KINDS: readonly DecalKind[] = ['scuff', 'foot', 'carve', 'tyre'];
/** Live marks per kind, per tier. */
export function decalCap(tier: QualityTier): number { return tier === 'mobile' ? 24 : 64; }
/** Seconds a mark lasts (fully visible for the first 60 %, then fading). */
export function decalLife(tier: QualityTier): number { return tier === 'mobile' ? 8 : 18; }
/** Default footprint of each kind, metres (width, length). */
/** `tyre` (vis-race, wave 2): a pair of rubber streaks the width of a kart's rear track (1.32 m between tyre centres), 2.2 m long,
 *  stamped end to end along a slide or a burnout. */
export const DECAL_SIZE: Record<DecalKind, [number, number]> = { scuff: [0.5, 1.1], foot: [0.13, 0.3], carve: [0.46, 1.6], tyre: [1.62, 2.2] };
/** vis-board (wave 2): the colour a `carve` mark takes on a surface — the texture is a neutral grey and the instance colour tints
 *  it: a wheel's rubber on concrete, an edge's groove in snow. The other kinds paint their own colour and take no tint. */
export const CARVE_TINT = { concrete: [0.2, 0.18, 0.16], snow: [0.5, 0.64, 0.9] } as const satisfies Record<string, readonly [number, number, number]>;

/** Pure: a mark's opacity `age` seconds into a `life`-second life. */
export function decalAlpha(age: number, life: number): number {
  if (age < 0 || age >= life) return 0;
  const k = age / life;
  return k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
}

/** Pure: the ring buffer — the slot the next stamp takes. */
export function nextSlot(cursor: number, cap: number): number { return (cursor + 1) % cap; }

/** NEXUS STUDIO (docs/NEXUS-STUDIO.md §8): a `persist` stamp's birth time. A kept mark never fades and never ages out. */
export const KEPT_MARK = Number.POSITIVE_INFINITY;
/** Pure: a slot's opacity — a kept mark is always 1, any other mark follows decalAlpha. */
export function markAlpha(born: number, clock: number, life: number): number {
  return born === KEPT_MARK ? 1 : decalAlpha(clock - born, life);
}
/** Pure: the slot a stamp takes. The ring as before, stepping over kept marks, so a mode's transient marks never wipe a placed
 *  one. A full pool of kept marks: a kept stamp takes the ring's next slot (the oldest goes) and a transient one is dropped (-1). */
export function slotFor(cursor: number, cap: number, born: ArrayLike<number>, persist: boolean): number {
  let c = cursor;
  for (let i = 0; i < cap; i++) { c = nextSlot(c, cap); if (born[c] !== KEPT_MARK) return c; }
  return persist ? nextSlot(cursor, cap) : -1;
}

function paint(scene: Scene, kind: DecalKind): DynamicTexture {
  const S = 128;
  const tex = new DynamicTexture(`fel_decal_${kind}`, { width: S, height: S }, scene, true);
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.clearRect(0, 0, S, S);
  if (kind === 'tyre') {
    // two tyre tracks: dark rubber, ragged edges, and the ends faded so stamps laid end to end read as
    // one unbroken streak (the pair sits at u = 0.093 and 0.907 of a 1.62 m quad: 1.32 m apart, a kart's rear tyres)
    for (const cx of [S * 0.093, S * 0.907]) {
      // a pale rubber-dust shoulder either side (a skid on dark asphalt reads by its edge: the core alone is black on near-black)
      const sh = g.createLinearGradient(0, 0, 0, S);
      sh.addColorStop(0, 'rgba(150,140,128,0)'); sh.addColorStop(0.2, 'rgba(150,140,128,0.12)'); sh.addColorStop(0.8, 'rgba(150,140,128,0.12)'); sh.addColorStop(1, 'rgba(150,140,128,0)');
      g.fillStyle = sh; g.fillRect(cx - 17, 0, 34, S);
      const gr = g.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, 'rgba(6,5,5,0)'); gr.addColorStop(0.18, 'rgba(6,5,5,0.85)'); gr.addColorStop(0.82, 'rgba(6,5,5,0.85)'); gr.addColorStop(1, 'rgba(6,5,5,0)');
      g.fillStyle = gr; g.fillRect(cx - 10, 0, 20, S);
      // rubber laid down unevenly: ragged notches out of the core (no regular tread ladder — it read as a tank track)
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 38; i++) {
        const y = (i * 37) % S, w = 3 + ((i * 7) % 6), x = cx - 10 + ((i * 13) % 17);
        g.fillStyle = `rgba(0,0,0,${0.18 + ((i * 5) % 4) * 0.08})`; g.fillRect(x, y, w, 2 + (i % 4));
      }
      g.globalCompositeOperation = 'source-over';
    }
  } else if (kind === 'scuff') {
    // a dragged smear: a soft dark streak, ragged at the ends
    for (let i = 0; i < 14; i++) {
      const x = S * (0.35 + 0.3 * Math.sin(i * 1.7)), w = 6 + (i % 4) * 3;
      const gr = g.createLinearGradient(0, 8, 0, S - 8);
      gr.addColorStop(0, 'rgba(20,16,12,0)'); gr.addColorStop(0.25, 'rgba(20,16,12,0.22)'); gr.addColorStop(0.8, 'rgba(20,16,12,0.3)'); gr.addColorStop(1, 'rgba(20,16,12,0)');
      g.fillStyle = gr; g.fillRect(x, 8 + (i % 3) * 4, w, S - 20);
    }
  } else if (kind === 'carve') {
    // a pair of grooves — a wheel pair's or an edge's line, ragged where it starts and where it lifts. Neutral grey: the stamp tints it.
    for (const cx of [S * 0.3, S * 0.7]) {
      const gr = g.createLinearGradient(0, 4, 0, S - 4);
      gr.addColorStop(0, 'rgba(200,200,200,0)'); gr.addColorStop(0.12, 'rgba(200,200,200,0.55)'); gr.addColorStop(0.85, 'rgba(200,200,200,0.5)'); gr.addColorStop(1, 'rgba(200,200,200,0)');
      g.fillStyle = gr; g.fillRect(cx - 5, 4, 10, S - 8);
      g.fillStyle = 'rgba(200,200,200,0.14)'; g.fillRect(cx - 9, 10, 18, S - 24);   // the soft shoulder either side of the line
    }
  } else {
    // a shoe print: the sole and the heel, with tread bars
    g.fillStyle = 'rgba(18,14,12,0.42)';
    g.beginPath(); g.ellipse(S / 2, S * 0.33, S * 0.2, S * 0.27, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(S / 2, S * 0.78, S * 0.15, S * 0.16, 0, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.5)';
    for (let y = S * 0.12; y < S * 0.58; y += 9) g.fillRect(S * 0.3, y, S * 0.4, 3);
    g.globalCompositeOperation = 'source-over';
  }
  tex.update(false);
  tex.hasAlpha = true;
  return tex;
}

export interface GroundDecalsHandle {
  /** Leave a mark at (x, z) on the floor at height `y`, turned `yaw` radians, scaled ×`scale`. `pitch` tips it onto a slope (a
   *  piste's rise, radians about the mark's own x axis); `tint` colours a `carve` mark (CARVE_TINT). `persist` keeps the mark at
   *  full strength for the life of the pool (a placed mark: Nexus Studio's ground marks) — it never fades, and a transient
   *  stamp never takes its slot; `cap` kept marks per kind at most. */
  stamp(kind: DecalKind, x: number, z: number, yaw?: number, opts?: { y?: number; scale?: number; pitch?: number; tint?: readonly [number, number, number]; persist?: boolean }): void;
  /** Draw a kind's mesh empty for its first frames (behind the splash), then hide it until a mark lands (WARM_FRAMES). */
  warm(kind: DecalKind): void;
  /** Live marks of a kind (for probes and tests). */
  live(kind: DecalKind): number;
  /** The newest mark of a kind, for probes and tests: its instance colour and how far its face tips from level (1 = flat). */
  peek(kind: DecalKind): { rgb: [number, number, number]; normalY: number } | null;
  dispose(): void;
}

interface Pool { mesh: Mesh; mats: Float32Array; cols: Float32Array; born: Float32Array; cursor: number; count: number; warm: number }
/** lane/swap-in: a mark's shader was built at the first mark, in the middle of play: the worst frame of a 3v3 run on a phone. The modes that scuff a court draw the
 *  empty mesh for this many frames as they open (the lights settle in the first dozen, and a changed light is another shader); it is then out of the draw list again. */
export const WARM_FRAMES = 60;
export const WARM_SCUFFS: ReadonlySet<string> = new Set(['onevone', 'threevthree', 'threepoint', 'dunk', 'dunkduel']);

export function mountGroundDecals(scene: Scene, tier: QualityTier): GroundDecalsHandle {
  const cap = decalCap(tier), life = decalLife(tier);
  let clock = 0;
  const pools = new Map<DecalKind, Pool>();
  const pool = (kind: DecalKind): Pool => {
    let p = pools.get(kind);
    if (p) return p;
    const mesh = MeshBuilder.CreateGround(`fel_decal_${kind}`, { width: 1, height: 1 }, scene);
    const mat = new StandardMaterial(`fel_decal_${kind}_m`, scene);
    try { mat.diffuseTexture = paint(scene, kind); mat.useAlphaFromDiffuseTexture = true; }
    catch { mat.diffuseColor = new Color3(0.08, 0.07, 0.06); mat.alpha = 0.3; }   // a canvas-less runtime (headless): a plain dark mark
    if (mat.diffuseTexture) mat.diffuseColor = Color3.White();
    mat.specularColor = Color3.Black();
    mat.zOffset = -2; mat.backFaceCulling = true;
    mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true; mesh.alwaysSelectAsActiveMesh = true;
    mesh.hasVertexAlpha = true;
    const mats = new Float32Array(cap * 16), cols = new Float32Array(cap * 4), born = new Float32Array(cap).fill(-1e9);
    for (let i = 0; i < cap; i++) Matrix.Scaling(0, 0, 0).copyToArray(mats, i * 16);
    mesh.thinInstanceSetBuffer('matrix', mats, 16, false);
    mesh.thinInstanceSetBuffer('color', cols, 4, false);
    p = { mesh, mats, cols, born, cursor: -1, count: 0, warm: 0 };
    mesh.onAfterRenderObservable.add(() => { if (p!.warm > 0 && --p!.warm === 0 && !p!.count) mesh.isVisible = false; });
    pools.set(kind, p);
    return p;
  };
  const tmp = new Matrix(), q = new Quaternion(), s = new Vector3(), t = new Vector3();
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    clock += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    for (const p of pools.values()) {
      if (!p.count) continue;
      let alive = 0;
      for (let i = 0; i < cap; i++) {
        const a = markAlpha(p.born[i], clock, life);
        if (a > 0) alive++;
        if (p.cols[i * 4 + 3] !== a) p.cols[i * 4 + 3] = a;
      }
      p.count = alive;
      p.mesh.thinInstanceBufferUpdated('color');
    }
  });
  return {
    stamp(kind, x, z, yaw = 0, opts = {}) {
      const p = pool(kind); if (!p.mesh.isVisible) p.mesh.isVisible = true;
      const slot = slotFor(p.cursor, cap, p.born, opts.persist === true);
      if (slot < 0) return;   // every slot holds a kept mark: a transient mark has nowhere to go
      p.cursor = slot;
      const [w, l] = DECAL_SIZE[kind]; const k = opts.scale ?? 1;
      s.set(w * k, 1, l * k); t.set(x, (opts.y ?? 0) + 0.012, z);
      Quaternion.RotationYawPitchRollToRef(yaw, opts.pitch ?? 0, 0, q);
      Matrix.ComposeToRef(s, q, t, tmp);
      tmp.copyToArray(p.mats, p.cursor * 16);
      const tn = opts.tint;
      p.cols.set([tn?.[0] ?? 1, tn?.[1] ?? 1, tn?.[2] ?? 1, 1], p.cursor * 4);
      p.born[p.cursor] = opts.persist ? KEPT_MARK : clock;
      p.count = Math.min(cap, p.count + 1);
      p.mesh.thinInstanceBufferUpdated('matrix'); p.mesh.thinInstanceBufferUpdated('color');
    },
    warm(kind) { const p = pool(kind); if (!p.count) p.warm = WARM_FRAMES; },
    peek(kind) {
      const p = pools.get(kind);
      if (!p || p.cursor < 0) return null;
      const c = p.cursor;
      return { rgb: [p.cols[c * 4], p.cols[c * 4 + 1], p.cols[c * 4 + 2]], normalY: p.mats[c * 16 + 5] };   // the matrix's local-y column, y term: the face's tilt
    },
    live(kind) { const p = pools.get(kind); if (!p) return 0; let n = 0; for (let i = 0; i < cap; i++) if (markAlpha(p.born[i], clock, life) > 0) n++; return n; },
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      for (const p of pools.values()) { p.mesh.material?.dispose(true, true); p.mesh.dispose(); }
      pools.clear();
    },
  };
}

// ── DEPTH PASS phase 5 (lane depth-sets, 2026-11-25; docs/DEPTH-PASS-AUDIT.md finding 2): baked footprints ────────────────────
// "Props on the Venice set float": lamp posts, palm trunks, stalls and the row's shop fronts met the paving with no shadow and no
// contact darkening on any tier (the merged boardwalk row is kept out of the shadow map, and a phone's one 512 map is spread over
// the whole venue). A footprint is the soft dark pool of sky light a standing thing blocks at its base: laid once at load under
// every static prop the caller names, sized from the prop's measured base, never moved again. One quad per footprint, every
// footprint a thin instance of ONE mesh — one draw for the whole set, whatever the count — unlit black with the pool in its alpha
// (the floor under it is darkened, never tinted), a hair over the floor, never casting (`fel_decal_`), never pickable.

/** One footprint: centre (x, z) in world metres, the base it darkens (`w` across, `d` along, before `yaw`), how dark at its core
 *  (0..1 of the floor's light taken away) and the floor height under it. */
export interface Footprint { x: number; z: number; w: number; d: number; yaw?: number; dark?: number; y?: number }
/** The soft margin a pool spreads past its base, metres (a pole's halo, a wall's foot), and the smallest base a pool is drawn at. */
export const FOOTPRINT_PAD = 0.32, FOOTPRINT_MIN_M = 0.5;
/** The painted pool: full strength inside this fraction of the quad's half-size, then a smooth fall to nothing at its edge. */
export const FOOTPRINT_CORE = 0.42;
/** The core darkness a footprint takes when its caller names none. */
export const FOOTPRINT_DARK = 0.45;

/** Pure: the quad a footprint is drawn on — its base (at least FOOTPRINT_MIN_M) grown so the core covers the base and the soft
 *  fall reaches at least FOOTPRINT_PAD past it. */
export function footprintQuad(f: Pick<Footprint, 'w' | 'd'>): [number, number] {
  const grow = (b: number) => { const base = Math.max(FOOTPRINT_MIN_M, b); return Math.max(base / FOOTPRINT_CORE, base + 2 * FOOTPRINT_PAD); };
  return [grow(f.w), grow(f.d)];
}

/** Pure: the pool's strength (0..1, before its darkness) at (u, v) in [-1, 1]² of its quad — a rounded box (superellipse, exponent
 *  3), flat to FOOTPRINT_CORE, then a smoothstep to 0 at the edge. */
export function footprintFalloff(u: number, v: number): number {
  const r = Math.cbrt(Math.abs(u) ** 3 + Math.abs(v) ** 3);
  if (r <= FOOTPRINT_CORE) return 1;
  if (r >= 1) return 0;
  const k = (r - FOOTPRINT_CORE) / (1 - FOOTPRINT_CORE);
  return 1 - k * k * (3 - 2 * k);
}

function paintFootprint(scene: Scene): DynamicTexture {
  const S = 64;
  const tex = new DynamicTexture('fel_decal_footprint_tex', { width: S, height: S }, scene, true);
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  const img = g.getImageData?.(0, 0, S, S);
  if (img) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4;
      img.data[o] = 0; img.data[o + 1] = 0; img.data[o + 2] = 0;
      img.data[o + 3] = Math.round(footprintFalloff(((x + 0.5) / S) * 2 - 1, ((y + 0.5) / S) * 2 - 1) * 255);
    }
    g.putImageData(img, 0, 0);
  }
  tex.update(false);
  tex.hasAlpha = true;
  tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

/** Lay `feet` on the floor: one mesh (`fel_decal_footprint`, thin-instanced: one draw), each pool's darkness in its instance
 *  colour's alpha. Null for an empty list. Disposing the mesh takes them all away (its material and texture go with it). */
export function mountFootprints(scene: Scene, feet: readonly Footprint[], parent?: TransformNode | null): Mesh | null {
  if (!feet.length) return null;
  const mesh = MeshBuilder.CreateGround('fel_decal_footprint', { width: 1, height: 1 }, scene);
  const mat = new StandardMaterial('fel_decal_footprint_m', scene);
  try { mat.diffuseTexture = paintFootprint(scene); mat.useAlphaFromDiffuseTexture = true; }
  catch { mat.alpha = 0.3; }   // a canvas-less runtime (headless): a plain dark quad
  mat.diffuseColor = Color3.Black(); mat.emissiveColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.disableLighting = true;
  mat.zOffset = -2; mat.backFaceCulling = true;
  mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = false; mesh.alwaysSelectAsActiveMesh = true; mesh.hasVertexAlpha = true;
  if (parent) mesh.parent = parent;
  const mats = new Float32Array(feet.length * 16), cols = new Float32Array(feet.length * 4);
  const m = new Matrix(), q = new Quaternion(), s = new Vector3(), t = new Vector3();
  feet.forEach((f, i) => {
    const [qw, qd] = footprintQuad(f);
    s.set(qw, 1, qd); t.set(f.x, (f.y ?? 0) + 0.03, f.z);
    Quaternion.RotationYawPitchRollToRef(f.yaw ?? 0, 0, 0, q);
    Matrix.ComposeToRef(s, q, t, m); m.copyToArray(mats, i * 16);
    cols.set([1, 1, 1, Math.max(0, Math.min(1, f.dark ?? FOOTPRINT_DARK))], i * 4);
  });
  mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
  mesh.thinInstanceSetBuffer('color', cols, 4, true);
  mesh.onDisposeObservable.add(() => mat.dispose(true, true));
  return mesh;
}

/** The rig's mount: the pool on the scene for the modes to stamp into (wave-2 modes only; every tier). */
export function mountSceneDecals(scene: Scene, tier: QualityTier): GroundDecalsHandle | null {
  if (!wave2Look(sceneModeId(scene))) return null;
  const h = mountGroundDecals(scene, tier);
  (scene.metadata ??= {}).felDecals = h;
  if (WARM_SCUFFS.has(sceneModeId(scene) ?? '')) h.warm('scuff');
  return {
    ...h,
    stamp: h.stamp, live: h.live,
    dispose() { h.dispose(); if ((scene.metadata as { felDecals?: unknown } | null)?.felDecals === h) delete scene.metadata.felDecals; },
  };
}
