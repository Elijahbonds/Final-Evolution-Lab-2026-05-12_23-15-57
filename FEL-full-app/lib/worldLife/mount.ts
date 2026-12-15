/**
 * WORLDS COME BACK TO LIFE — the life level, drawn (lane/env-restore, 2026-12-14). Babylon. The level comes from ./level.ts; the
 * per-world groups from ./worlds.ts. VIEW ONLY: nothing here is a collider, a trigger, a creature's brain, a path or a story beat.
 *
 * What a level below 1 does to a world (every part takes away from today's look; at 1 nothing is written):
 *   grade     the light rig's colour grade (the ColorCurves it mounted, A9.3): global saturation down, the highlights and shadows
 *             leaning a cool grey-blue                                                       (world.drainSaturation, world.drainCool)
 *   light     the sun's, the sky light's and the bounce's colours, and the haze, toward a cool grey of the same brightness (warmth out;
 *             no intensity, no direction: a phone's cached shadow map stays baked); glows (lanterns, lamp heads) dimmed
 *   people    the world's existing locals, creatures and wildlife thinned: whole bodies hidden, a flock's instances cut, a particle
 *             system's rate scaled — the drained end keeps `world.drainPeople` of them
 *   signs     the signs of play (nets, balls, chalk, the shootaround) gone below their level
 *   sound     the world's ambient bed down to `world.drainSound` of today's (where it has one and nothing else drives it); the cues a
 *             mode plays for the life around you scale by soundGain()
 *
 * OWN-OR-ADOPT. Other code writes the same fields (Stonerise blends its light by the camera every frame; a flock's owner moves its
 * matrices). Each field this touches is a slot: if the field no longer holds what this wrote last, someone else wrote it, and that is
 * the new base; this writes base × drain. Going back to life hands every field its base exactly once and then touches nothing, so a
 * world at life 1 — or with every switch at 0 — is today's frame, byte for byte (the mount test and the rig's on/off/on prove it).
 *
 * The level eases (world.lifeEaseSec): a camp cleared, and the colour floods back over a few seconds.
 */

import type { AbstractMesh, Color3, ColorCurves, Material, Node, ParticleSystem, Scene } from '@babylonjs/core';
import { movesByConstruction } from '@/lib/babylon/scene/ShadowCache';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import {
  ALIVE, ambientLevelFor, bedGain, drainLook, drainedColor, drainedGrade, easeToward, glowGain, keepCount, keepShare, signShown,
  type DrainLook, type GradeValues,
} from './level';

/** A group of a world's things matched by name. `people`: thinned toward `keep0`; `sign`: shown at or above `showAt`. */
export interface LifeGroup {
  id: string;
  /** Meshes and transform nodes whose name matches (re-matched while drained: the scenery lands late and some meshes are renamed). */
  match: RegExp;
  kind: 'people' | 'sign';
  /** people: the share kept at life 0 (default: the knob world.drainPeople). */
  keep0?: number;
  /** sign: the level at or above which it is there. */
  showAt?: number;
  /** people: a thin-instanced flock — cut its instance count instead of hiding the mesh. */
  thin?: boolean;
  /** Match transform nodes too (a body's root), not only meshes. */
  nodes?: boolean;
  /** Only things at the scene's top level (no parent): a body spawned on its own, not the player's. */
  topLevel?: boolean;
  /** thin: instances per individual (a butterfly's two wings), so a cut never splits one. Default 1. */
  per?: number;
}

export interface LifeBed {
  /** May the bed be scaled now (a bed is playing and nothing else drives its level)? */
  free(): boolean;
  /** SoundKit.setAmbientLevel. */
  setLevel(level01: number): void;
}

export interface WorldLifeSpec {
  /** A short id for the logs and the probe ('stonerise', 'venice'…). */
  id: string;
  /** The target level, read every frame (cheap: the caller caches what it reads of the save). */
  level(): number;
  /** How much of the frame this world fills (Stonerise: by the camera's z; the hub across the void stays alive). Default 1. */
  weight?(): number;
  groups?: LifeGroup[];
  /** Materials whose glow dims with the drain (by name). */
  glows?: RegExp;
  /** Particle systems whose rate is thinned like people (by name). */
  particles?: RegExp;
  bed?: LifeBed | null;
}

export interface WorldLife {
  readonly id: string;
  /** The level drawn now (eased, weighted): 1 = today's look. */
  readonly drawn: number;
  /** × for the cues a mode plays for the life around it (far games, cheers): the people share at the drawn level. */
  soundGain(): number;
  update(dt: number): void;
  /** Probe: hold a level (null = the spec's own). `snap` jumps the ease. */
  force(level: number | null, snap?: boolean): void;
  state(): { id: string; target: number; drawn: number; weight: number; written: number; groups: Record<string, number> };
  dispose(): void;
}

// ── slots ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

interface Slot { restore(): void; written(): boolean }

class NumSlot implements Slot {
  private base = 0;
  private wrote: number | null = null;
  constructor(private readonly get: () => number, private readonly set: (v: number) => void) {}
  /** The base: the field as found, unless it still holds what this wrote last (then the base found before). */
  adopt(): number {
    const cur = this.get();
    if (this.wrote === null || Math.abs(cur - this.wrote) > 1e-6) { this.base = cur; if (this.wrote !== null) this.wrote = null; }
    return this.base;
  }
  /** Write `v` (skipped when the field already holds it). Call adopt() first. */
  write(v: number): void {
    if (this.wrote !== null && Math.abs(v - this.wrote) <= 1e-6) return;
    if (this.wrote === null && Math.abs(v - this.get()) <= 1e-9) { this.wrote = v; return; }
    this.set(v); this.wrote = v;
  }
  apply(f: (base: number) => number): void { this.write(f(this.adopt())); }
  restore(): void {
    if (this.wrote === null) return;
    if (Math.abs(this.get() - this.wrote) <= 1e-6 && Math.abs(this.base - this.wrote) > 1e-9) this.set(this.base);
    this.wrote = null;
  }
  written(): boolean { return this.wrote !== null && Math.abs(this.wrote - this.base) > 1e-9; }
}

class ColorSlot implements Slot {
  private readonly base: [number, number, number] = [0, 0, 0];
  private wrote: [number, number, number] | null = null;
  constructor(private readonly c: Color3) {}
  private same(a: readonly number[]): boolean { return Math.abs(this.c.r - a[0]) <= 1e-6 && Math.abs(this.c.g - a[1]) <= 1e-6 && Math.abs(this.c.b - a[2]) <= 1e-6; }
  apply(f: (base: readonly [number, number, number]) => [number, number, number]): void {
    if (this.wrote === null || !this.same(this.wrote)) { this.base[0] = this.c.r; this.base[1] = this.c.g; this.base[2] = this.c.b; }
    const v = f(this.base);
    if (this.wrote && this.same(this.wrote) && Math.abs(v[0] - this.wrote[0]) <= 1e-6 && Math.abs(v[1] - this.wrote[1]) <= 1e-6 && Math.abs(v[2] - this.wrote[2]) <= 1e-6) return;
    this.c.set(v[0], v[1], v[2]); this.wrote = v;
  }
  restore(): void {
    if (!this.wrote) return;
    if (this.same(this.wrote)) this.c.set(this.base[0], this.base[1], this.base[2]);
    this.wrote = null;
  }
  written(): boolean { return this.wrote !== null; }
}

/** A node's enabled flag: hidden while this wants it hidden, its own state otherwise. */
class EnabledSlot implements Slot {
  private base = true;
  private wrote: boolean | null = null;
  constructor(readonly node: Node) {}
  apply(show: boolean): void {
    if (this.node.isDisposed()) return;
    const cur = this.node.isEnabled(false);
    if (this.wrote === null || cur !== this.wrote) this.base = cur;
    const v = this.base && show;
    if (v === cur && this.wrote !== null) return;
    if (v !== cur) this.node.setEnabled(v);
    this.wrote = v;
  }
  restore(): void {
    if (this.wrote === null) return;
    if (!this.node.isDisposed() && this.node.isEnabled(false) === this.wrote && this.wrote !== this.base) this.node.setEnabled(this.base);
    this.wrote = null;
  }
  written(): boolean { return this.wrote !== null; }
}

const GRADE_KEYS = ['globalSaturation', 'highlightsHue', 'highlightsDensity', 'highlightsSaturation', 'shadowsHue', 'shadowsDensity', 'shadowsSaturation'] as const;

/** How often the groups are matched again while drained (s): the scenery and the life land after the first frames. */
const RESCAN_SEC = 1;

export function mountWorldLife(scene: Scene, lights: LightRigHandle | null | undefined, spec: WorldLifeSpec): WorldLife {
  let look: DrainLook = drainLook();
  let forced: number | null = null;
  let eased = clamp(spec.level());
  let drawn = 1, weight = 1;
  let active = false;
  let disposed = false;
  let scanSec = RESCAN_SEC;

  // the grade: the rig's ColorCurves, when it mounted them (not under ?look=legacy)
  const ip = lights?.pipeline?.imageProcessing;
  const curves: ColorCurves | null = ip && ip.colorCurvesEnabled ? ip.colorCurves : null;
  const grade = curves ? GRADE_KEYS.map((k) => new NumSlot(() => curves[k], (v) => { curves[k] = v; })) : [];
  // the light's colours, and the haze
  const colors: ColorSlot[] = [];
  if (lights) colors.push(new ColorSlot(lights.sun.diffuse), new ColorSlot(lights.hemi.diffuse), new ColorSlot(lights.hemi.groundColor));
  const fog = new ColorSlot(scene.fogColor);
  // the bed
  let bedWrote = false;
  let bedLast = -1;

  // the groups, matched by name
  const groupSlots = new Map<string, { g: LifeGroup; items: Map<Node, EnabledSlot>; thin: Map<AbstractMesh, NumSlot> }>();
  for (const g of spec.groups ?? []) groupSlots.set(g.id, { g, items: new Map(), thin: new Map() });
  const glowSlots = new Map<Material, NumSlot | ColorSlot>();
  const particleSlots = new Map<ParticleSystem, NumSlot>();

  // Phones keep the static scenery in a cached shadow map (ShadowCache.ts): a static thin-instance caster whose count changes
  // is judged as moved and drawn live from then on (measured on the Sanctuary phone: the flower heads and the tree's blossoms,
  // 164 -> 166 draws, still 166 after the hand-back). While cached, statics are out of the generator's render list, so the
  // cache's own rule decides: with the cache on, a thin flock the cache would hold as static (a static buffer, nothing that
  // moves it by construction) keeps its count and is only greyed. A name starting '__' is never a caster (LightRig's classify).
  const cachedStatic = (m: AbstractMesh): boolean =>
    !!lights?.shadowCache && !m.name.startsWith('__') && !movesByConstruction(m as unknown as Parameters<typeof movesByConstruction>[0]);

  const rescan = (): void => {
    for (const { g, items, thin } of groupSlots.values()) {
      const pool: Node[] = g.nodes ? [...scene.meshes, ...scene.transformNodes] : [...scene.meshes];
      for (const n of pool) {
        if (!g.match.test(n.name) || n.isDisposed() || (g.topLevel && n.parent)) continue;
        if (g.thin && g.kind === 'people') {
          const m = n as AbstractMesh & { thinInstanceCount?: number };
          if ((m.thinInstanceCount ?? 0) > 0 && !thin.has(m) && !cachedStatic(m)) thin.set(m, new NumSlot(() => m.thinInstanceCount ?? 0, (v) => { m.thinInstanceCount = v; }));
          continue;
        }
        // a node inside another matched node follows its parent: only the outermost is a slot
        let p = n.parent, inside = false;
        while (p) { if (g.match.test(p.name)) { inside = true; break; } p = p.parent; }
        if (!inside && !items.has(n)) items.set(n, new EnabledSlot(n));
      }
      for (const n of [...items.keys()]) if (n.isDisposed()) items.delete(n);
      for (const [m, slot] of thin) if (m.isDisposed()) thin.delete(m); else if (cachedStatic(m)) { slot.restore(); thin.delete(m); }
    }
    if (spec.glows) for (const m of scene.materials) {
      // a frozen material keeps its uniforms as they were: it is left as it is (never unfrozen here)
      if (glowSlots.has(m) || !spec.glows.test(m.name) || m.isFrozen) continue;
      const pm = m as Material & { emissiveIntensity?: number; emissiveColor?: Color3 };
      if (typeof pm.emissiveIntensity === 'number') glowSlots.set(m, new NumSlot(() => pm.emissiveIntensity ?? 1, (v) => { pm.emissiveIntensity = v; }));
      else if (pm.emissiveColor) glowSlots.set(m, new ColorSlot(pm.emissiveColor));
    }
    if (spec.particles) for (const ps of scene.particleSystems as ParticleSystem[]) {
      if (particleSlots.has(ps) || !spec.particles.test(ps.name)) continue;
      particleSlots.set(ps, new NumSlot(() => ps.emitRate, (v) => { ps.emitRate = v; }));
    }
  };

  const sortedByName = <T extends { name: string }>(xs: Iterable<T>): T[] => [...xs].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const apply = (life: number): void => {
    const k = 1 - life;
    if (curves) {
      const base = {} as GradeValues;
      // each key's slot adopts its own base; the grade is computed from the bases together
      const vals = drainedGradeFromSlots(grade, k, look, base);
      grade.forEach((s, i) => s.write(vals[i]));
    }
    for (const c of colors) c.apply((b) => drainedColor(b, k, look.cool));
    if (scene.fogMode !== 0) fog.apply((b) => drainedColor(b, k, look.cool));
    const share = keepShare(life, look.people);
    for (const { g, items, thin } of groupSlots.values()) {
      if (g.kind === 'sign') { const show = signShown(life, g.showAt ?? 0.5); for (const s of items.values()) s.apply(show); continue; }
      const gShare = keepShare(life, g.keep0 ?? look.people);
      const list = sortedByName([...items.keys()]);
      const keep = keepCount(list.length, gShare);
      list.forEach((n, i) => items.get(n)!.apply(i < keep));
      const per = Math.max(1, Math.round(g.per ?? 1));
      for (const s of thin.values()) s.apply((b) => keepCount(Math.floor(b / per), gShare) * per);
    }
    for (const s of glowSlots.values()) {
      const gk = glowGain(k);
      if (s instanceof NumSlot) s.apply((b) => b * gk); else s.apply((b) => [b[0] * gk, b[1] * gk, b[2] * gk]);
    }
    for (const s of particleSlots.values()) s.apply((b) => b * share);
    if (spec.bed && spec.bed.free()) {
      const m = bedGain(life, look.sound);
      if (Math.abs(m - bedLast) > 0.004) { spec.bed.setLevel(ambientLevelFor(m)); bedLast = m; bedWrote = true; }
    }
  };

  const restoreAll = (): void => {
    for (const s of grade) s.restore();
    for (const c of colors) c.restore();
    fog.restore();
    for (const { items, thin } of groupSlots.values()) { for (const s of items.values()) s.restore(); for (const s of thin.values()) s.restore(); }
    for (const s of glowSlots.values()) s.restore();
    for (const s of particleSlots.values()) s.restore();
    if (bedWrote && spec.bed && spec.bed.free()) spec.bed.setLevel(ambientLevelFor(1));
    bedWrote = false; bedLast = -1;
  };

  const handle: WorldLife = {
    id: spec.id,
    get drawn() { return drawn; },
    soundGain: () => keepShare(drawn, look.people),
    update(dt) {
      if (disposed) return;
      const target = forced ?? clamp(spec.level());
      eased = easeToward(eased, target, dt, look.easeSec);
      weight = clamp(spec.weight ? spec.weight() : 1);
      drawn = 1 - weight * (1 - eased);
      if (drawn >= ALIVE) {
        if (active) { restoreAll(); active = false; }
        return;
      }
      if (!active) { look = drainLook(); active = true; scanSec = RESCAN_SEC; }
      scanSec += dt;
      if (scanSec >= RESCAN_SEC) { scanSec = 0; rescan(); bedLast = -1; }   // a bed restarted since is scaled again
      apply(drawn);
    },
    force(level, snap = false) {
      forced = level === null ? null : clamp(level);
      if (snap) eased = forced ?? clamp(spec.level());
    },
    state() {
      const groups: Record<string, number> = {};
      for (const [id, { items, thin }] of groupSlots) groups[id] = items.size + thin.size;
      const written = [...grade, ...colors, fog].filter((s) => s.written()).length;
      return { id: spec.id, target: forced ?? clamp(spec.level()), drawn, weight, written, groups };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try { restoreAll(); } catch { /* the scene is gone */ }
      groupSlots.clear(); glowSlots.clear(); particleSlots.clear();
    },
  };
  return handle;
}

function clamp(v: number): number { return !(v > 0) ? 0 : v > 1 ? 1 : v; }

/** The grade from each slot's adopted base (the field, unless it still holds what this wrote last). */
function drainedGradeFromSlots(slots: NumSlot[], k: number, look: DrainLook, out: GradeValues): number[] {
  GRADE_KEYS.forEach((key, i) => { out[key] = slots[i].adopt(); });
  const g = drainedGrade(out, k, look);
  return GRADE_KEYS.map((key) => g[key]);
}

