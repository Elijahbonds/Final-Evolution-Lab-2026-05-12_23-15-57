/**
 * lane/combat-hud (owner 2026-12-17: "health bars/energy bars"): the adventure family's fight readouts for the shared
 * bars, read from the host's world without touching it.
 *
 *   - `bossHudOf`: the boss you are fighting (the one you lock, else the nearest live one within BOSS_HUD_RANGE_M) as
 *     the big bar's HUD keys — its name, HP, max, its phase thresholds (`fromHp01`, a comma list) and its 1-based phase.
 *   - `OverheadFeed`: the small bars over monsters' and rivals' heads. It remembers each body's last HP, so "recently
 *     hit" is seen here (a drop in HP), not a new field on an actor another system owns.
 *
 * View-side only: both read A0's actors and A2's boss record; neither writes a field (ACTOR_FIELD_OWNERS stands).
 */
import type { DefaultRenderingPipeline, Scene, TargetCamera } from '@babylonjs/core';
import type { SuperEvent } from '../adventure/combat';
import { mountPresentation, type Presentation } from './presentation';
import { worldSees } from './superCut';
import { mountSuperDirector, type SuperDirector, type SuperJuice } from './superDirector';
import { mountOverheadBars, type OverheadBars, type OverheadIn } from './overheadBars';
import { combatBars2On, combatUltimatesOn, superById, type SuperMode } from './supers';
import { combatBarsOn, OVERHEAD_BARS_POOL_MAX, OVERHEAD_BARS_UNTOUCHED_RANGE_M } from '../adventure/combat/barsTuning';

/** A boss farther than this, and not locked, is not your fight yet: no big bar. */
export const BOSS_HUD_RANGE_M = 30;

interface Pool { cur: number; max: number }
interface Body {
  id: string; kind: string; team: number;
  pos: { x: number; y: number; z: number };
  height: number;
  stats: { hp: Pool };
  stunSec?: number;
}
interface BossRec { name: string; phases: readonly { fromHp01: number }[] }
/** The slice of the adventure host this reads (AdventureHost satisfies it). */
export interface FightHudHost {
  readonly playerId: string | null;
  readonly partnerId?: string | null;
  readonly world: { actors: { values(): IterableIterator<Body>; get(id: string): Body | undefined } };
  readonly combat: { bossPhaseOf(id: string): number; bossDefOf?(id: string): BossRec | null };
  /** null: no local player (a spectated BR) — nothing to draw. */
  readonly player: (Body & { lock?: { actorId: string; hard?: boolean } | null }) | null;
}

export interface BossHud { bossName: string; bossHp: number; bossHpMax: number; bossPhases: string; bossPhase: number }

const alive = (a: Body): boolean => a.stats.hp.cur > 0;

/** The big bar's keys, or null (no boss in the fight). `name` lets the story mode pass its draft-tag filter. Pure. */
export function bossHudOf(h: FightHudHost, name: (s: string) => string = (s) => s): BossHud | null {
  const me = h.player;
  if (!me) return null;
  let best: Body | null = null, bestD = BOSS_HUD_RANGE_M * BOSS_HUD_RANGE_M;
  const locked = me.lock ? h.world.actors.get(me.lock.actorId) : undefined;
  if (locked && locked.kind === 'boss' && alive(locked)) best = locked;
  else {
    for (const a of h.world.actors.values()) {
      if (a.kind !== 'boss' || !alive(a)) continue;
      const dx = a.pos.x - me.pos.x, dz = a.pos.z - me.pos.z, d = dx * dx + dz * dz;
      if (d <= bestD) { bestD = d; best = a; }
    }
  }
  if (!best) return null;
  const def = h.combat.bossDefOf?.(best.id) ?? null;
  return {
    bossName: name(def?.name ?? 'BOSS'),
    bossHp: Math.max(0, Math.round(best.stats.hp.cur)),
    bossHpMax: Math.max(1, Math.round(best.stats.hp.max)),
    bossPhases: def ? def.phases.map((p) => p.fromHp01).filter((x) => x > 0 && x < 1).join(',') : '',
    bossPhase: h.combat.bossPhaseOf(best.id),
  };
}

/** The small bars' feed: every live body that is not you or your partner, with "seconds since its HP last fell". */
export class OverheadFeed {
  private readonly last = new Map<string, { hp: number; at: number }>();
  private readonly out: OverheadIn[] = [];
  /** Bodies farther than this are never listed (the pool is small; a far bar is noise). */
  constructor(private readonly rangeM = 40) {}

  /** Foes: any other team (monsters in the story, every rival in the BR), never an npc. */
  list(h: FightHudHost, tSec: number, opts?: { untouchedRangeM?: number; maxCount?: number }): readonly OverheadIn[] {
    const out = this.out; out.length = 0;
    const me = h.player;
    if (!me) return out;
    const lockId = me.lock?.hard ? me.lock.actorId : null, r2 = this.rangeM * this.rangeM;
    const u2 = opts?.untouchedRangeM && opts.untouchedRangeM > 0 ? opts.untouchedRangeM * opts.untouchedRangeM : 0;
    const distById = opts?.maxCount ? new Map<string, number>() : null;
    for (const a of h.world.actors.values()) {
      if (a.id === h.playerId || a.id === h.partnerId || a.team === me.team || a.kind === 'npc') continue;
      const rec = this.last.get(a.id);
      if (!rec) this.last.set(a.id, { hp: a.stats.hp.cur, at: -Infinity });
      else if (a.stats.hp.cur < rec.hp) { rec.hp = a.stats.hp.cur; rec.at = tSec; }
      else rec.hp = a.stats.hp.cur;
      if (!alive(a)) continue;
      const dx = a.pos.x - me.pos.x, dz = a.pos.z - me.pos.z, dSq = dx * dx + dz * dz;
      if (dSq > r2 && a.id !== lockId) continue;
      if (distById) distById.set(a.id, dSq);
      const at = this.last.get(a.id)!.at;
      let sinceHitSec = Number.isFinite(at) ? tSec - at : Infinity;
      if (u2 > 0 && a.kind !== 'boss' && dSq <= u2 && !Number.isFinite(at)) sinceHitSec = 0;
      out.push({ id: a.id, x: a.pos.x, y: a.pos.y + a.height + 0.25, z: a.pos.z, hp: a.stats.hp.cur, hpMax: a.stats.hp.max,
        sinceHitSec, locked: a.id === lockId, boss: a.kind === 'boss' });
    }
    if (opts?.maxCount && opts.maxCount > 0 && out.length > opts.maxCount) {
      out.sort((a, b) => {
        if (a.locked !== b.locked) return a.locked ? -1 : 1;
        return (distById?.get(a.id) ?? 0) - (distById?.get(b.id) ?? 0);
      });
      out.length = opts.maxCount;
    }
    return out;
  }

  forget(id: string): void { this.last.delete(id); }
}

// ── the mode hooks: one line each in a mode, nothing at all with combat.bars2 at 0 ─────────────────────────────────
interface Mounted { bars: OverheadBars; feed: OverheadFeed }
type AdvMode = Extract<SuperMode, 'adventure' | 'adventure_br'>;   // lane/fight-b: whose per-mode gate is read (supers.ts)
const MOUNTED = new WeakMap<Scene, Mounted>();

function mountedFor(scene: Scene, mode: AdvMode): Mounted | null {
  if (!combatBars2On(mode) && !(mode === 'adventure' && combatBarsOn())) return null;
  let m = MOUNTED.get(scene);
  if (!m) {
    const made: Mounted = { bars: mountOverheadBars(scene), feed: new OverheadFeed() };
    m = made;
    MOUNTED.set(scene, made);
    scene.onDisposeObservable.addOnce(() => { made.bars.dispose(); MOUNTED.delete(scene); });
  }
  return m;
}

/** Per frame: the small bars over the foes' heads (DOM, 0 draw calls). No-op with the switch at 0. */
export function fightHudTick(scene: Scene, h: FightHudHost, tSec: number, mode: AdvMode = 'adventure'): void {
  const m = mountedFor(scene, mode);
  if (m) m.bars.sync(m.feed.list(h, tSec, mode === 'adventure' && combatBarsOn() ? { untouchedRangeM: OVERHEAD_BARS_UNTOUCHED_RANGE_M, maxCount: OVERHEAD_BARS_POOL_MAX } : undefined));
}

/** The HUD keys to merge in (the boss bar's; nulls when there is no boss), or an empty record with the switch at 0. */
export function fightHudKeys(h: FightHudHost, name?: (s: string) => string, mode: AdvMode = 'adventure'): Partial<BossHud> | typeof NO_BOSS {
  if (!combatBars2On(mode)) return {};
  return bossHudOf(h, name) ?? NO_BOSS;   // explicit nulls: a HUD that merges patches must drop the bar when the boss falls
}
const NO_BOSS = { bossName: null, bossHp: null, bossHpMax: null, bossPhases: null, bossPhase: null } as const;

// ── the supers' beat for the adventure family (combat.ultimates): A2 is headless, so the view drains its super events ──────────
interface SupersCtx {
  scene: Scene;
  camera: TargetCamera;
  juice: SuperJuice | null;
  lights?: { pipeline?: DefaultRenderingPipeline | null } | null;
}
interface SupersHost extends FightHudHost {
  readonly combat: FightHudHost['combat'] & { drainSupers?(out: SuperEvent[]): SuperEvent[] };
}
interface MountedSupers { dir: SuperDirector; pres: Presentation; ev: SuperEvent[] }
const SUPERS = new WeakMap<Scene, MountedSupers>();

/**
 * Per frame: play the local player's supers (the call, the camera swing, the grade, the lines, the hit-stop) and the beat of a
 * super that lands ON the local player (crimson). No-op with combat.ultimates at 0. `mode` picks the table the calls read.
 */
export function fightSupersTick(ctx: SupersCtx, h: SupersHost, mode: Extract<SuperMode, 'adventure' | 'adventure_br'>, dt: number): void {
  if (!combatUltimatesOn(mode) || !h.combat.drainSupers) return;
  let m = SUPERS.get(ctx.scene);
  if (!m) {
    const pres = mountPresentation(ctx.scene, ctx.lights?.pipeline ?? null);
    const made: MountedSupers = { pres, dir: mountSuperDirector({ mode, scene: ctx.scene, camera: ctx.camera, pres, juice: ctx.juice, stingers: false,
      floor: () => (h.playerId ? h.world.actors.get(h.playerId)?.pos.y : undefined) ?? 0, sees: worldSees(ctx.scene) }), ev: [] };   // lane/fight-b: the fight stands on ramps and roofs, between walls   // (no stinger: the sim does not hold for one)
    m = made;
    SUPERS.set(ctx.scene, made);
    ctx.scene.onDisposeObservable.addOnce(() => { made.dir.dispose(); made.pres.dispose(); SUPERS.delete(ctx.scene); });
  }
  m.dir.step(dt);
  const ev = h.combat.drainSupers(m.ev);
  const me = h.playerId;
  for (const e of ev) {
    const def = superById(e.id);
    if (!def) continue;
    if (e.actorId === me) {
      if (e.phase === 'start') {
        const atk = h.world.actors.get(e.actorId), tgt = e.targetId ? h.world.actors.get(e.targetId) : undefined;
        if (atk) m.dir.start(def, { mine: true, atk: () => ({ x: atk.pos.x, z: atk.pos.z }), def: () => (tgt ? { x: tgt.pos.x, z: tgt.pos.z } : { x: atk.pos.x, z: atk.pos.z + 1 }), windupSec: 0.3 }, undefined, `${e.actorId}>${e.targetId ?? '-'}`);
      } else if (e.phase === 'land') m.dir.land(def, true);
      else m.dir.abort();
    } else if (e.targetId === me && e.phase === 'land') m.dir.land(def, false);
  }
  ev.length = 0;
}
