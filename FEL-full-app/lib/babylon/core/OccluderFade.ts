// OccluderFade — nothing stands between the camera and the hero (lane/gameplay-clean, 2026-10-28).
//
// Owner: "Gameplay needs to be really clean." The gameplay-clean audit (docs/GAMEPLAY-CLEAN-AUDIT.md) cast three rays from
// the camera to the hero — head, chest, hips — on every 4th frame of every mode, and found modes where a prop, a tree, a
// pole or a storefront sat on that line for a large share of play. Every chase camera has this problem, and the answer
// every console game gives is the same one: whatever blocks the view of the player goes see-through while it blocks it.
//
// HOW: while the mode is PLAYING, every OCCLUDER_CHECK_FRAMES frames, the same three rays (scene.multiPickWithRay) collect
// the meshes on the line of sight. Each one fades to OCCLUDER_FADE_ALPHA over OCCLUDER_FADE_SEC, and fades back once it
// has been off the line for OCCLUDER_HOLD_SEC (so a pole the camera sweeps past does not flicker). What is never faded:
//   - the hero's own meshes (and anything parented to it: the ball in hand, a board, a kart);
//   - any skinned mesh — a rival, a horde fighter, a teammate, their kit: a body in front of the hero is the game, not
//     scenery (the karate audit's rays met enemy bodies and their jerseys as well as the arena wall);
//   - anything smaller than OCCLUDER_MIN_RADIUS_M (a ball, a cone, a bottle: it cannot hide a body) or larger than
//     OCCLUDER_MAX_RADIUS_M (the ground, the sky, an arena shell: fading those would fade the world);
//   - the ground, floor, court, water, terrain and sky by name, a mesh that opts out (`metadata.felNoFade`), a mesh already
//     see-through, and a thin-instanced mesh (one fade would fade every copy). An instanced copy (a row of trees) is
//     hidden on its own instead, because an instance cannot have its own alpha.
// Off the playing phase (a replay, a pause, the end card) everything it touched is put back exactly as it was.
//
// Presentation only: nothing it does reaches a mode's rules, its physics or its clock. The numbers are feel knobs
// (lib/feel-panel/knobs.ts, group "Camera · occluders"); the owner tunes them on a playtest run.
//
// THE HOOPS MODES ARE NOT ON IT (OCCLUDER_FADE_OFF): dunk, 1v1 and 3v3 have their own 10-phase lanes; the finding is routed
// to them rather than changed under them.
import { Ray, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

// ── A HERO BEHIND A FOE NEVER STAYS HIDDEN (lane/fight-moves, 2026-12-28) ─────────────────────────────────────────────────────────────────
// A big foe between the camera and the hero could stay solid: it was not looked at for up to a second after it arrived (the candidate list), never
// while it stood within 1 m of the hero (OCCLUDER_NEAR_HERO_M), and never when it was a skinned body. A mode that registers its foes' roots here
// gets each of them faded WHOLE, however near, as soon as it covers the hero's chest or two of head, chest and hips.
const foeRoots = new WeakMap<Scene, Set<TransformNode>>();
/** A foe's body: it goes see-through as one while it hides the hero. Forgotten when the root is disposed. */
export function registerFoeBody(root: TransformNode): void {
  const scene = root.getScene(); let s = foeRoots.get(scene);
  if (!s) foeRoots.set(scene, s = new Set());
  const set = s; set.add(root); root.onDisposeObservable.addOnce(() => { set.delete(root); });
}
/** How close to the hero's own middle a foe still counts as in front of them (m). */
export const FOE_NEAR_HERO_M = 0.15;
/** TUNED (new): a foe clears faster than scenery (0.18 s): the hero is in a fight behind it. */
export const FOE_FADE_SEC = 0.08;
/** The soonest the candidate list is rebuilt when meshes come or go (checks). */
export const OCCLUDER_CAND_SOONEST = 4;

/** TUNED (new, gameplay-clean): the faded occluder's alpha (mesh.visibility). Low enough to read the hero through. */
export const OCCLUDER_FADE_ALPHA = 0.25;
/** TUNED (new): seconds to fade out and back in. */
export const OCCLUDER_FADE_SEC = 0.18;
/** TUNED (new): seconds an occluder stays faded after it last blocked the view (no flicker as the camera sweeps). */
export const OCCLUDER_HOLD_SEC = 0.4;
/** Frames between line-of-sight checks (3 rays each). */
export const OCCLUDER_CHECK_FRAMES = 3;
/** A mesh whose bounding sphere is smaller than this cannot hide a body (m). */
export const OCCLUDER_MIN_RADIUS_M = 0.3;
/** A mesh whose bounding sphere is larger than this is the world, not a prop (m). */
export const OCCLUDER_MAX_RADIUS_M = 30;
/** The rays stop this far short of the hero's head, chest and hips (m): what is that close is the hero's own gear or ride. */
export const OCCLUDER_NEAR_HERO_M = 1;
/** GAMEPLAY-CLEAN P2 #9 (2026-11-03): a mesh with more vertices than this is never TRIANGLE-tested. The start profile caught this file
 *  as Penalty's top CPU cost — 1.05 s of a 4.4 s window in Babylon's _intersectTriangles (multiPickWithRay), the rays walking every
 *  triangle of the dense meshes whose bounding boxes they cross. A dense PROP (a Meshy hoop, a scanned tree: radius up to
 *  OCCLUDER_BOX_MAX_RADIUS_M) is tested by its bounding box instead — the dunk duel's hoop is one, and the first cut of this cap,
 *  which skipped them, let it hide the hero again; a dense mesh larger than that (a stand, a crowd block, a venue shell) is skipped:
 *  a fade would only smear it. Perf guard, not feel. */
export const OCCLUDER_MAX_VERTS = 12_000;
/** The largest dense mesh still tested (by its box) and faded: a prop, not a stand (m, bounding-sphere radius). */
export const OCCLUDER_BOX_MAX_RADIUS_M = 4;
/** Line-of-sight checks between rebuilds of the candidate list (the static half of fadeCandidate, read once, not per ray). */
export const OCCLUDER_CAND_REFRESH = 20;
/** Modes held by their own lanes: the finding is routed, not applied (docs/GAMEPLAY-CLEAN-AUDIT.md). */
export const OCCLUDER_FADE_OFF: ReadonlySet<string> = new Set(['dunk', 'onevone', 'threevthree']);
/** Never faded, by name: the floor the hero stands on and the sky behind it. */
const WORLD_NAME = /ground|floor|terrain|court(?!side)|water|ocean|sea\b|sky|backdrop|dome|horizon/i;

interface Faded { mesh: AbstractMesh; orig: number; origVisible: boolean; instance: boolean; lastSeen: number; level: number; foe: boolean }

/** The three points of the hero that must stay in sight, by their nodes' names. A spawned body's nodes carry a suffix (`Head_c86`): matched at the end
 *  only, a hero in a match was never found and three points over his root stood in, wherever his body was. */
export const AIM_RE = [/(^|[:_])Head(_|$)/, /(^|[:_])Spine2(_|$)/, /(^|[:_])Hips(_|$)/] as const;
/** Pure: may this mesh be faded, given what we know of it. Exported for the test. */
export function fadeCandidate(m: {
  name: string; radius: number; visibility: number; enabled: boolean; visible: boolean; hero: boolean; optOut: boolean;
  thinInstances: number; materialAlpha: number; skinned?: boolean; verts?: number;
}): boolean {
  if (!m.enabled || !m.visible || m.hero || m.optOut || m.skinned) return false;
  if (m.verts !== undefined && (m.verts <= 0 || (m.verts > OCCLUDER_MAX_VERTS && m.radius > OCCLUDER_BOX_MAX_RADIUS_M))) return false;
  if (m.thinInstances > 1) return false;
  if (m.radius < OCCLUDER_MIN_RADIUS_M || m.radius > OCCLUDER_MAX_RADIUS_M) return false;
  if (m.visibility < 0.5 || m.materialAlpha < 0.5) return false;   // already see-through: leave it to its owner
  return !WORLD_NAME.test(m.name);
}

/** Is the face the ray met one the player sees? A single-sided wall seen from behind is culled, so it is already
 *  see-through: the combat rings' walls between an outside camera and the fighters are drawn through, and fading them would
 *  only change the far side of the ring. A double-sided material is always seen. */
export function facesCamera(hit: { pickedMesh: AbstractMesh | null; getNormal(useWorld?: boolean, useVerticesNormals?: boolean): Vector3 | null },
  dir: Vector3): boolean {
  const mat = hit.pickedMesh?.material;
  if (mat && mat.backFaceCulling === false) return true;
  const n = hit.getNormal(true, true);
  return !n || Vector3.Dot(n, dir) < 0;
}

/** Pure: the next fade level (1 = solid, 0 = fully faded) moving toward `want` at 1/fadeSec per second. */
export function stepLevel(level: number, want: 0 | 1, dt: number, fadeSec: number): number {
  const rate = fadeSec > 0 ? dt / fadeSec : 1;
  return want === 0 ? Math.max(0, level - rate) : Math.min(1, level + rate);
}

export class OccluderFade {
  private faded = new Map<number, Faded>();
  private obs: Observer<Scene> | null = null;
  private frame = 0;
  private t = 0;
  private heroNode: TransformNode | null = null;
  private heroMeshes = new Set<AbstractMesh>();
  private aims: (TransformNode | null)[] = [];
  private readonly ray = new Ray(Vector3.Zero(), Vector3.Forward(), 1);
  /** The meshes that may be faded (fadeCandidate), rebuilt every OCCLUDER_CAND_REFRESH checks — the rays only test these. */
  private cand = new Set<number>();
  /** The dense props (over OCCLUDER_MAX_VERTS, at most OCCLUDER_BOX_MAX_RADIUS_M): tested by their bounding box. */
  private boxed: AbstractMesh[] = [];
  private checks = 0;
  private candAt = -OCCLUDER_CAND_REFRESH;
  private candCount = -1;
  private foeMeshes = new Set<number>();
  private foeParts: [TransformNode, AbstractMesh[]][] = [];

  constructor(private scene: Scene, private hero: () => TransformNode | null, private modeId: string) {}

  get active(): boolean { return this.obs !== null; }
  /** How many meshes it is fading (or hiding) right now: the probes read it. */
  get count(): number { return this.faded.size; }

  start(): void {
    if (this.obs || OCCLUDER_FADE_OFF.has(this.modeId)) return;
    this.obs = this.scene.onBeforeRenderObservable.add(() => this.tick());
  }

  /** Stop and put back everything it touched, exactly as it was. */
  stop(): void {
    if (this.obs) { this.scene.onBeforeRenderObservable.remove(this.obs); this.obs = null; }
    for (const f of this.faded.values()) this.restore(f);
    this.faded.clear();
  }

  dispose(): void { this.stop(); this.heroNode = null; this.heroMeshes.clear(); this.aims = []; }

  private restore(f: Faded): void {
    if (f.mesh.isDisposed()) return;
    if (f.instance) f.mesh.isVisible = f.origVisible;
    else f.mesh.visibility = f.orig;
  }

  private bindHero(h: TransformNode | null): void {
    this.heroNode = h; this.heroMeshes.clear(); this.aims = [];
    if (!h) return;
    for (const m of h.getChildMeshes(false)) this.heroMeshes.add(m);
    if ((h as AbstractMesh).getTotalVertices) this.heroMeshes.add(h as AbstractMesh);
    const nodes = h.getChildTransformNodes(false);
    const find = (re: RegExp) => nodes.find((n) => re.test(n.name)) ?? null;
    this.aims = AIM_RE.map(find);
  }

  private tick(): void {
    const dt = Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
    this.t += dt;
    const fadeSec = feel('camera.occluderFadeSec', OCCLUDER_FADE_SEC);
    const alpha = feel('camera.occluderFadeAlpha', OCCLUDER_FADE_ALPHA);
    const holdSec = feel('camera.occluderHoldSec', OCCLUDER_HOLD_SEC);
    if (this.frame++ % OCCLUDER_CHECK_FRAMES === 0) this.check();
    for (const [id, f] of this.faded) {
      if (f.mesh.isDisposed()) { this.faded.delete(id); continue; }
      const want: 0 | 1 = this.t - f.lastSeen < holdSec ? 0 : 1;
      f.level = stepLevel(f.level, want, dt, f.foe && want === 0 ? Math.min(FOE_FADE_SEC, fadeSec) : fadeSec);
      if (f.instance) f.mesh.isVisible = f.level >= 0.5 ? f.origVisible : false;
      else f.mesh.visibility = f.orig * (alpha + (1 - alpha) * f.level);
      if (want === 1 && f.level >= 1) { this.restore(f); this.faded.delete(id); }
    }
  }

  private check(): void {
    const cam = this.scene.activeCamera;
    const h = this.hero();
    if (h !== this.heroNode) this.bindHero(h);
    if (!cam || !h) return;
    const count = this.scene.meshes.length, since = this.checks++ - this.candAt;
    if (since >= OCCLUDER_CAND_REFRESH || (count !== this.candCount && since >= OCCLUDER_CAND_SOONEST)) {
      this.candAt = this.checks - 1; this.candCount = count;
      this.cand.clear(); this.boxed = []; this.foeMeshes.clear(); this.foeParts = [];
      for (const f of foeRoots.get(this.scene) ?? []) { const parts = f.getChildMeshes(false); this.foeParts.push([f, parts]); for (const m of parts) this.foeMeshes.add(m.uniqueId); }
      for (const m of this.scene.meshes) {
        if (this.foeMeshes.has(m.uniqueId)) continue;   // a foe fades whole (checkFoes), never a part at a time
        if (!this.faded.has(m.uniqueId) && !this.pickable(m)) continue;   // a faded mesh stays a candidate (it reads see-through now)
        if (m.getTotalVertices() > OCCLUDER_MAX_VERTS) this.boxed.push(m); else this.cand.add(m.uniqueId);
      }
    }
    const eye = cam.globalPosition;
    const root = h.getAbsolutePosition();
    const pts = this.aims.some(Boolean)
      ? this.aims.map((n) => (n ? n.getAbsolutePosition() : null))
      : [root.add(new Vector3(0, 1.6, 0)), root.add(new Vector3(0, 1.1, 0)), root.add(new Vector3(0, 0.9, 0))];
    this.checkFoes(eye, pts);
    for (const p of pts) {
      if (!p) continue;
      const d = p.subtract(eye); const len = d.length(); if (len < OCCLUDER_NEAR_HERO_M + 0.2) continue;
      // stop short of the body: the hero's own gear and ride (a kart's shell, a plane's wing, a scarf) is not in the way
      this.ray.origin.copyFrom(eye); this.ray.direction.copyFrom(d.scaleInPlace(1 / len)); this.ray.length = len - OCCLUDER_NEAR_HERO_M;
      const hits = this.scene.multiPickWithRay(this.ray, (m) => this.cand.has(m.uniqueId) && (this.faded.has(m.uniqueId) || (m.isVisible && m.isEnabled()))) ?? [];
      for (const hit of hits) {
        const m = hit.pickedMesh; if (!m) continue;
        if (!facesCamera(hit, this.ray.direction)) continue;   // a culled back face is already see-through
        this.mark(m);
      }
      // the dense props: their bounding box, on the line and in front of the hero (no triangle walk)
      for (const m of this.boxed) {
        if (m.isDisposed() || !m.isEnabled() || (!m.isVisible && !this.faded.has(m.uniqueId))) continue;
        const bb = m.getBoundingInfo().boundingBox;
        if (!this.ray.intersectsBoxMinMax(bb.minimumWorld, bb.maximumWorld)) continue;   // (intersectsBox reads the LOCAL box)
        const along = Vector3.Dot(bb.centerWorld.subtract(this.ray.origin), this.ray.direction);
        if (along > 0 && along < this.ray.length) this.mark(m);
      }
    }
  }

  /** Every registered foe that covers the hero's chest, or two of the three points, is marked whole. */
  private checkFoes(eye: Vector3, pts: readonly (Vector3 | null)[]): void {
    for (const [root, all] of this.foeParts) {
      if (root.isDisposed() || !root.isEnabled()) continue;
      const parts = all.filter((m) => !m.isDisposed() && m.isEnabled() && m.getTotalVertices() > 0 && (m.isVisible || this.faded.has(m.uniqueId)));
      let covered = 0, chest = false;
      pts.forEach((p, i) => {
        if (!p) return;
        const d = p.subtract(eye), len = d.length(); if (len < 0.5) return;
        this.ray.origin.copyFrom(eye); this.ray.direction.copyFrom(d.scaleInPlace(1 / len)); this.ray.length = Math.max(0.1, len - FOE_NEAR_HERO_M);
        const hit = parts.some((m) => {
          const bb = m.getBoundingInfo().boundingBox;
          if (!this.ray.intersectsBoxMinMax(bb.minimumWorld, bb.maximumWorld)) return false;
          const along = Vector3.Dot(bb.centerWorld.subtract(this.ray.origin), this.ray.direction);
          if (m.skeleton || m.getTotalVertices() > OCCLUDER_MAX_VERTS) return along > 0 && along < this.ray.length;   // a body that bends is judged by its box
          const pick = this.ray.intersectsMesh(m, false);   // (mesh.intersects wants the ray in the mesh's own space)
          return pick.hit && pick.distance < this.ray.length;
        });
        if (hit) { covered++; if (i === 1) chest = true; }
      });
      if (chest || covered >= 2) for (const m of parts) if (this.faded.has(m.uniqueId) || (m.visibility >= 0.5 && (m.material?.alpha ?? 1) >= 0.5)) this.mark(m, true);
    }
  }

  private mark(m: AbstractMesh, foe = false): void {
    const f = this.faded.get(m.uniqueId);
    if (f) { f.lastSeen = this.t; return; }
    const instance = m.getClassName() === 'InstancedMesh';
    this.faded.set(m.uniqueId, { mesh: m, orig: m.visibility, origVisible: m.isVisible, instance, lastSeen: this.t, level: 1, foe });
  }

  private pickable(m: AbstractMesh): boolean {
    const mat = m.material as { alpha?: number } | null;
    return fadeCandidate({
      name: m.name, radius: m.getBoundingInfo().boundingSphere.radiusWorld, visibility: m.visibility,
      enabled: m.isEnabled(), visible: m.isVisible, hero: this.heroMeshes.has(m) || (this.heroNode ? m.isDescendantOf(this.heroNode) : false),
      optOut: Boolean((m.metadata as { felNoFade?: boolean } | null)?.felNoFade),
      thinInstances: (m as { thinInstanceCount?: number }).thinInstanceCount ?? 0,
      materialAlpha: mat?.alpha ?? 1,
      skinned: Boolean(m.skeleton), verts: m.getTotalVertices(),
    });
  }
}
