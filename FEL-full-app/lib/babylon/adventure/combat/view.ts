/**
 * The combat VIEW binder (plan A2: "hit flashes and hit-stop through the harness's juice, pooled spell VFX within the
 * particle budget, the lock reticle, camera hints lock and boss"). The only file in combat/ that touches Babylon; A4
 * mounts it once and calls `sync()` once per rendered frame. It reads the sim, it never writes it.
 *
 *   LOCK RETICLE   one thin ring on the local player's hard lock (a weak point gets the warm colour).
 *   TELLS          a ground ring under each monster winding up, filling as the wind-up runs: the read, drawn. A pool
 *                  of TELL_POOL rings (the story's body budget is ten enemies plus a boss).
 *   PROJECTILES    a pool of small spheres mirroring the combat system's projectile pool, one draw call each at most.
 *   HITS           a pooled spark burst at the struck body (EffectsKit's pool, tinted by element), the harness's
 *                  hit-stop on the local player's heavy connects and on a parry, a shake when the local player is hit.
 *
 * Budget: EffectsKit keeps at most 4 pooled systems per burst kind (sparks ≤ 40, dust ≤ 52 particles each), so hits
 * add at most ~370 particles on top of the spell view's; the plan's phone ceiling is 900. Camera hints come from the
 * sim (combat/index.ts), not from here.
 */

import {Color3, MeshBuilder, StandardMaterial, Vector3, type AbstractMesh, Mesh, type Scene, VertexData } from '@babylonjs/core';
import { EffectsKit, type BurstKind } from '@/lib/babylon/visual/EffectsKit';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import type { ActorId, AdventureActor, AdventureBus, Element } from '../contracts';
import type { CombatSystem, Telegraph } from './index';
import { lockPoint } from './lock';
import { COMBAT_LOCK_RING_LOW, RING, layRing, markUnder } from '../host/lockRing';   // lane/monster-bar
import { feel } from '@/lib/feel-panel/feel';
import { classifyHitReaction } from './reactFx';
import { bindSwarmView, type SwarmSound } from '../host/swarmView';   // lane/lock-swarm
import { formatLockDistance, HitPopupPool, PerfectBlockTracker, ViewComboCounter } from './lockHud';
import {
  COMBAT_FEEL_BODY_FLASH_MIX,
  COMBAT_FEEL_BODY_FLASH_SEC,
  COMBAT_FEEL_REDUCED_SHELL_MIX,
  COMBAT_FEEL_TELL_COLORS,
  COMBAT_FEEL_TELL_FILL_ALPHA,
  COMBAT_FEEL_TELL_LANE_WIDTH_M,
  COMBAT_FEEL_TELL_RIM_ALPHA,
  COMBAT_FEEL_TELL_RIM_WIDTH_M,
  combatFeelOn,
  combatKoBurstOn,
  combatLockHudOn,
  combatReactOn,
  computeFeelHitStopMs,
  KO_STARLIGHT_HEX,
  isTellNow,
  tellShapeFor,
  type TellShapeKind,
} from './barsTuning';
import { FightView } from '@/lib/babylon/visual/magicFx/fightView';   // lane/magic-fx
import { hitsOneOn, magicOneOn } from '@/lib/babylon/visual/magicFx/switches';
import { ringOutOn, winResultOn, winStateOf, type RingDef } from './winConditions';
import { fightStateOf, hasFightState } from './fightState';
import { fightEnds } from './fightEnds';

/** The harness's juice, as much of it as the view uses (JuiceKit satisfies it). */
export interface CombatJuice {
  hitStop(ms?: number): void;
  shake(amp?: number, ms?: number): void;
}

export interface CombatViewOptions {
  scene: Scene;
  bus: AdventureBus;
  combat: CombatSystem;
  actors: ReadonlyMap<ActorId, AdventureActor>;
  localPlayerId: ActorId;
  juice?: CombatJuice | null;
  /** The burst effect (default EffectsKit.burst, pooled). Injectable for a headless test. */
  burst?: (scene: Scene, at: Vector3, kind: BurstKind, scale: number, tint?: string) => void;
  /** Optional server-flag override for fel.combat.feel (default reads combatFeelOn()). */
  combatFeel?: boolean;
  /** #14 Called once per foe windup->strike transition when fel.combat.feel is ON. */
  onTellRelease?: (actorId: ActorId) => void;
  /** Injectable real-time ms clock for deterministic tests. */
  nowMs?: () => number;
  /** #17 Optional callback fired when local player lands a perfect block while fel.combat.lockHud is ON. */
  onPerfectBlock?: (actorId: ActorId) => void;
  /** lane/lock-swarm: a crowd's call, a scatter, a leader down, or an enemy about to strike from outside the picture: for the sound. */
  onSwarmSound?: (kind: SwarmSound, actorId: ActorId) => void;
  /** Optional overrides for Slice 2 switches (default reads barsTuning). */
  combatReact?: boolean;
  combatLockHud?: boolean;
  combatKoBurst?: boolean;
  /** Injectable reduced-motion reader for deterministic tests. */
  reducedMotion?: () => boolean;
}

export interface CombatView { sync(): void; dispose(): void }

/** Generic element tints (no franchise palette). */
export const ELEMENT_TINT: Readonly<Record<Element, string>> = {
  fire: '#ff7a3d', water: '#3da5ff', earth: '#b98a4e', wind: '#9ef0c8', lightning: '#ffe45e', ice: '#bdf3ff',
  light: '#fff6d6', shadow: '#8b5cf6',
};

export const TELL_POOL = 12;
export const SHOT_POOL = 48;

function strip(name: string, scene: Scene, inner: readonly (readonly [number, number])[], outer: readonly (readonly [number, number])[]): Mesh {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (let i = 0; i < inner.length; i++) {
    positions.push(inner[i][0], 0, inner[i][1], outer[i][0], 0, outer[i][1]);
    normals.push(0, 1, 0, 0, 1, 0);
    if (i < inner.length - 1) indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions; vd.normals = normals; vd.indices = indices;
  vd.applyToMesh(m);
  m.isPickable = false;
  return m;
}
function arc(half: number, r: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const a = -half + (2 * half * i) / n; out.push([Math.sin(a) * r, Math.cos(a) * r]); }
  return out;
}

/** quality pass 30 (advWin.ringOut): the drawn ring. */
export const RING_LINE = {
  widthM: 0.3, liftM: 0.06, segments: 48,
  color: '#fde68a', alpha: 0.55, calmVisibility: 0.7,
  edgeColor: '#f87171', edgeAlpha: 0.95,
} as const;
/** The draw calls the drawn rings add: one per ring (one mesh, one shared material, no texture). */
export const ringDrawCalls = (rings: readonly RingDef[]): number => rings.length;

function ringOutline(ring: RingDef): { inner: [number, number][]; outer: [number, number][] } {
  const sh = ring.shape, w = RING_LINE.widthM;
  if (sh.kind === 'disc') {
    const cx = sh.x, cz = sh.z;
    const at = (r: number): [number, number][] => arc(Math.PI, r, RING_LINE.segments).map(([x, z]) => [cx + x, cz + z] as [number, number]);
    return { inner: at(Math.max(0, sh.r - w)), outer: at(sh.r) };
  }
  const box = (d: number): [number, number][] => {
    const x0 = Math.min(sh.minX + d, sh.maxX - d), x1 = Math.max(sh.maxX - d, sh.minX + d);
    const z0 = Math.min(sh.minZ + d, sh.maxZ - d), z1 = Math.max(sh.maxZ - d, sh.minZ + d);
    return [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  };
  return { inner: box(w), outer: box(0) };
}


interface TellSlotMeshes {
  fillMat: StandardMaterial;
  rimMat: StandardMaterial;
  coneFill: Mesh;
  coneRim: Mesh;
  fanFill: Mesh;
  fanRim: Mesh;
  laneFill: Mesh;
  laneRim: Mesh;
  discFill: Mesh;
  discRim: Mesh;
  ringFill: Mesh;
  ringRim: Mesh;
  all: Mesh[];
}

interface TellShapePool {
  updateSlot(slotIndex: number, actor: AdventureActor, t: Telegraph): void;
  hideFrom(startIndex: number): void;
  dispose(): void;
}

interface FoeTellState {
  phase: 'none' | 'windup' | 'strike';
  flashStartMs: number;
}

interface FoeTellCuePool {
  sync(
    actors: ReadonlyMap<ActorId, AdventureActor>,
    telegraphOf: (id: ActorId) => Telegraph | null,
    nowMs: number,
    reducedMotion: boolean,
    onRelease?: (actorId: ActorId) => void,
  ): void;
  hideAll(): void;
  dispose(): void;
}

function createTellShapePool(scene: Scene, poolSize: number): TellShapePool {
  const preFill = Color3.FromHexString(COMBAT_FEEL_TELL_COLORS.preFill);
  const preRim = Color3.FromHexString(COMBAT_FEEL_TELL_COLORS.preRim);
  const nowColor = Color3.FromHexString(COMBAT_FEEL_TELL_COLORS.now);
  const makeMat = (name: string, color: Color3, alpha: number): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.emissiveColor = color.clone();
    m.diffuseColor = Color3.Black();
    m.disableLighting = true;
    m.alpha = alpha;
    m.backFaceCulling = false;
    return m;
  };
  const slots: TellSlotMeshes[] = [];
  for (let k = 0; k < poolSize; k++) {
    const fillMat = makeMat(`adv_tell_feel_fill_${k}`, preFill, COMBAT_FEEL_TELL_FILL_ALPHA);
    const rimMat = makeMat(`adv_tell_feel_rim_${k}`, preRim, COMBAT_FEEL_TELL_RIM_ALPHA);

    const coneFill = MeshBuilder.CreateDisc(`adv_tell_cone_f_${k}`, { radius: 1, arc: 80 / 360, tessellation: 16 }, scene);
    coneFill.rotation.x = Math.PI / 2;
    coneFill.material = fillMat;
    const coneRim = MeshBuilder.CreateDisc(`adv_tell_cone_r_${k}`, { radius: 1 + COMBAT_FEEL_TELL_RIM_WIDTH_M, arc: 80 / 360, tessellation: 16 }, scene);
    coneRim.rotation.x = Math.PI / 2;
    coneRim.material = rimMat;

    const fanFill = MeshBuilder.CreateDisc(`adv_tell_fan_f_${k}`, { radius: 1, arc: 200 / 360, tessellation: 24 }, scene);
    fanFill.rotation.x = Math.PI / 2;
    fanFill.material = fillMat;
    const fanRim = MeshBuilder.CreateDisc(`adv_tell_fan_r_${k}`, { radius: 1 + COMBAT_FEEL_TELL_RIM_WIDTH_M, arc: 200 / 360, tessellation: 24 }, scene);
    fanRim.rotation.x = Math.PI / 2;
    fanRim.material = rimMat;

    const laneFill = MeshBuilder.CreateGround(`adv_tell_lane_f_${k}`, { width: 1, height: 1, subdivisions: 1 }, scene);
    laneFill.material = fillMat;
    const laneRim = MeshBuilder.CreateGround(`adv_tell_lane_r_${k}`, { width: 1 + COMBAT_FEEL_TELL_RIM_WIDTH_M * 2, height: 1 + COMBAT_FEEL_TELL_RIM_WIDTH_M * 2, subdivisions: 1 }, scene);
    laneRim.material = rimMat;

    const discFill = MeshBuilder.CreateDisc(`adv_tell_disc_f_${k}`, { radius: 1, tessellation: 28 }, scene);
    discFill.rotation.x = Math.PI / 2;
    discFill.material = fillMat;
    const discRim = MeshBuilder.CreateTorus(`adv_tell_disc_r_${k}`, { diameter: 2, thickness: COMBAT_FEEL_TELL_RIM_WIDTH_M, tessellation: 28 }, scene);
    discRim.material = rimMat;

    const ringFill = MeshBuilder.CreateTorus(`adv_tell_ring_f_${k}`, { diameter: 2, thickness: 0.22, tessellation: 32 }, scene);
    ringFill.material = fillMat;
    const ringRim = MeshBuilder.CreateTorus(`adv_tell_ring_r_${k}`, { diameter: 2.16, thickness: COMBAT_FEEL_TELL_RIM_WIDTH_M, tessellation: 32 }, scene);
    ringRim.material = rimMat;

    const all = [coneFill, coneRim, fanFill, fanRim, laneFill, laneRim, discFill, discRim, ringFill, ringRim];
    for (const m of all) {
      m.isPickable = false;
      m.setEnabled(false);
    }
    slots.push({ fillMat, rimMat, coneFill, coneRim, fanFill, fanRim, laneFill, laneRim, discFill, discRim, ringFill, ringRim, all });
  }
  const disableSlot = (s: TellSlotMeshes) => { for (const m of s.all) m.setEnabled(false); };
  return {
    updateSlot(slotIndex, actor, t) {
      const slot = slots[slotIndex];
      if (!slot) return;
      disableSlot(slot);
      const shape: TellShapeKind = tellShapeFor(t.kind, t.arcDeg);
      const now = isTellNow(t.tellSec, t.t01);
      slot.fillMat.emissiveColor = now ? nowColor : preFill;
      slot.rimMat.emissiveColor = now ? nowColor : preRim;
      const grow = 0.35 + 0.65 * t.t01;
      const baseRange = t.kind === 'nova' ? Math.max(0.4, t.range) : Math.max(0.4, Math.min(t.range, 4));
      const r = baseRange * grow;
      const yaw = Math.atan2(t.lineX, t.lineZ);
      const yFill = actor.pos.y + 0.035;
      const yRim = actor.pos.y + 0.025;

      if (shape === 'cone' || shape === 'wideFan') {
        const f = shape === 'wideFan' ? slot.fanFill : slot.coneFill;
        const rim = shape === 'wideFan' ? slot.fanRim : slot.coneRim;
        const halfArc = ((shape === 'wideFan' ? 200 : 80) * Math.PI) / 360;
        f.position.set(actor.pos.x, yFill, actor.pos.z);
        f.rotation.y = yaw - halfArc;
        f.scaling.set(r, r, 1);
        f.setEnabled(true);
        rim.position.set(actor.pos.x, yRim, actor.pos.z);
        rim.rotation.y = yaw - halfArc;
        rim.scaling.set(r, r, 1);
        rim.setEnabled(true);
        return;
      }
      if (shape === 'lane') {
        const cx = actor.pos.x + t.lineX * (r * 0.5);
        const cz = actor.pos.z + t.lineZ * (r * 0.5);
        slot.laneFill.position.set(cx, yFill, cz);
        slot.laneFill.rotation.y = yaw;
        slot.laneFill.scaling.set(COMBAT_FEEL_TELL_LANE_WIDTH_M, 1, r);
        slot.laneFill.setEnabled(true);
        slot.laneRim.position.set(cx, yRim, cz);
        slot.laneRim.rotation.y = yaw;
        slot.laneRim.scaling.set(COMBAT_FEEL_TELL_LANE_WIDTH_M, 1, r);
        slot.laneRim.setEnabled(true);
        return;
      }
      if (shape === 'landingDisc') {
        const spotDist = Math.min(t.range, 4);
        const cx = actor.pos.x + t.lineX * spotDist;
        const cz = actor.pos.z + t.lineZ * spotDist;
        const discR = Math.max(0.45, Math.min(1.6, baseRange * 0.55) * grow);
        slot.discFill.position.set(cx, yFill, cz);
        slot.discFill.scaling.set(discR, discR, 1);
        slot.discFill.setEnabled(true);
        slot.discRim.position.set(cx, yRim + 0.015, cz);
        slot.discRim.scaling.set(discR, 1, discR);
        slot.discRim.setEnabled(true);
        return;
      }
      slot.ringFill.position.set(actor.pos.x, yFill, actor.pos.z);
      slot.ringFill.scaling.set(r, 1, r);
      slot.ringFill.setEnabled(true);
      slot.ringRim.position.set(actor.pos.x, yRim + 0.01, actor.pos.z);
      slot.ringRim.scaling.set(r, 1, r);
      slot.ringRim.setEnabled(true);
    },
    hideFrom(startIndex) {
      for (let i = startIndex; i < slots.length; i++) disableSlot(slots[i]);
    },
    dispose() {
      for (const s of slots) {
        for (const m of s.all) m.dispose();
        s.fillMat.dispose();
        s.rimMat.dispose();
      }
      slots.length = 0;
    },
  };
}

function createFoeTellCuePool(scene: Scene, poolSize: number): FoeTellCuePool {
  const shellColor = Color3.FromHexString(COMBAT_FEEL_TELL_COLORS.preRim);
  const shells: { mesh: Mesh; mat: StandardMaterial }[] = [];
  for (let k = 0; k < poolSize; k++) {
    const mat = new StandardMaterial(`adv_foe_tell_shell_mat_${k}`, scene);
    mat.emissiveColor = shellColor.clone();
    mat.diffuseColor = Color3.Black();
    mat.disableLighting = true;
    mat.alpha = 0;
    const mesh = MeshBuilder.CreateSphere(`adv_foe_tell_shell_${k}`, { diameter: 1, segments: 8 }, scene);
    mesh.isPickable = false;
    mesh.material = mat;
    mesh.setEnabled(false);
    shells.push({ mesh, mat });
  }
  const states = new Map<ActorId, FoeTellState>();
  return {
    sync(actors, telegraphOf, nowMs, reducedMotion, onRelease) {
      let used = 0;
      const seen = new Set<ActorId>();
      for (const a of actors.values()) {
        if (a.kind !== 'monster' && a.kind !== 'boss') continue;
        seen.add(a.id);
        const alive = a.stats.hp.cur > 0 && a.state !== 'ko';
        const t = alive ? telegraphOf(a.id) : null;
        const nextPhase: 'none' | 'windup' | 'strike' = !t ? 'none' : t.phase;
        const prev = states.get(a.id) ?? { phase: 'none', flashStartMs: 0 };

        if (nextPhase === 'strike' && prev.phase === 'windup' && alive) {
          onRelease?.(a.id);
        }
        if (nextPhase === 'windup' && alive) {
          if (prev.phase !== 'windup') prev.flashStartMs = nowMs;
          prev.phase = 'windup';
          states.set(a.id, prev);
          let alpha = 0;
          if (reducedMotion) {
            alpha = COMBAT_FEEL_REDUCED_SHELL_MIX;
          } else {
            const elapsedSec = Math.max(0, (nowMs - prev.flashStartMs) / 1000);
            if (elapsedSec <= COMBAT_FEEL_BODY_FLASH_SEC) alpha = COMBAT_FEEL_BODY_FLASH_MIX;
          }
          if (alpha > 0 && used < shells.length) {
            const slot = shells[used++];
            slot.mat.alpha = alpha;
            slot.mesh.position.set(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z);
            const w = Math.max(0.7, a.radius * 2.2);
            const h = Math.max(0.9, a.height * 1.08);
            slot.mesh.scaling.set(w, h, w);
            slot.mesh.setEnabled(true);
          }
        } else {
          prev.phase = nextPhase;
          states.set(a.id, prev);
        }
      }
      for (const id of states.keys()) if (!seen.has(id)) states.delete(id);
      for (let i = used; i < shells.length; i++) {
        shells[i].mat.alpha = 0;
        shells[i].mesh.setEnabled(false);
      }
    },
    hideAll() {
      for (const s of shells) {
        s.mat.alpha = 0;
        s.mesh.setEnabled(false);
      }
    },
    dispose() {
      states.clear();
      for (const s of shells) {
        s.mesh.dispose();
        s.mat.dispose();
      }
      shells.length = 0;
    },
  };
}

export function bindCombatView(o: CombatViewOptions): CombatView {
  const { scene, combat, actors } = o;
  const paint = o.burst ?? ((s, at, kind, scale, tint) => EffectsKit.burst(s, at, kind, scale, tint));
  // lane/magic-fx (`fx.hitsOne`, `fx.magicOne`): hits, guards, falls and foes' shots drawn by the shared kit in place of the sparks and the yellow ball. 0 = as before.
  let fight: FightView | null = null, kitDraws = false;
  const one = (): boolean => { const on = hitsOneOn(); if (on) fight ??= new FightView({ scene, bus: o.bus, combat, actors, localPlayerId: o.localPlayerId }); return on; };
  one();
  const burst: typeof paint = (...a) => { if (!kitDraws) paint(...a); };
  const owned: { dispose(): void }[] = [];
  const mat = (name: string, hex: string, alpha = 1): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    m.emissiveColor = Color3.FromHexString(hex);
    m.diffuseColor = Color3.Black();
    m.disableLighting = true;
    m.alpha = alpha;
    owned.push(m);
    return m;
  };

  // ── the reticle ──
  const reticle = MeshBuilder.CreateTorus('adv_lock_reticle', { diameter: 0.9, thickness: 0.05, tessellation: 24 }, scene);
  reticle.isPickable = false;
  reticle.billboardMode = 7;   // Mesh.BILLBOARDMODE_ALL
  reticle.rotation.x = Math.PI / 2;
  const reticleBody = mat('adv_lock_body', '#e6fbff');
  const reticlePart = mat('adv_lock_part', '#ffb347');
  reticle.material = reticleBody;
  reticle.setEnabled(false);
  owned.push(reticle);

  // ── tells ──
  const tellMat = mat('adv_tell', '#ff3b3b', 0.45);
  const tells: Mesh[] = [];
  for (let k = 0; k < TELL_POOL; k++) {
    const d = MeshBuilder.CreateDisc(`adv_tell_${k}`, { radius: 1, tessellation: 32 }, scene);
    d.rotation.x = Math.PI / 2;
    d.isPickable = false;
    d.material = tellMat;
    d.setEnabled(false);
    tells.push(d);
    owned.push(d);
  }

  const mat2 = (name: string, hex: string, alpha = 1): StandardMaterial => { const m = mat(name, hex, alpha); m.backFaceCulling = false; return m; };
  // ── quality pass 30 (advWin.ringOut, read once for this mount; 0 = nothing built): the ring's edge, drawn ──
  const ringFx = ringOutOn();
  const win = winStateOf(o.bus);
  let ringMat: StandardMaterial | null = null;
  let ringsDrawn: readonly RingDef[] | null = null;
  let ringEdgeOn = false;
  const ringBands: { id: string; mesh: Mesh }[] = [];
  const calmRing = Color3.FromHexString(RING_LINE.color), edgeRing = Color3.FromHexString(RING_LINE.edgeColor);
  const drawRings = (rings: readonly RingDef[]): void => {
    for (const b of ringBands) b.mesh.dispose();
    ringBands.length = 0;
    ringsDrawn = rings;
    if (rings.length === 0) return;
    if (!ringMat) ringMat = mat2('adv_ring_edge', RING_LINE.color, RING_LINE.alpha);
    for (const ring of rings) {
      const { inner, outer } = ringOutline(ring);
      const m = strip(`adv_ring_${ring.id}`, scene, inner, outer);
      m.position.y = ring.restart.y + RING_LINE.liftM;
      m.material = ringMat;
      m.visibility = RING_LINE.calmVisibility;
      ringBands.push({ id: ring.id, mesh: m });
    }
    ringEdgeOn = false;
  };

  // ── projectiles ──
  const shotMat = mat('adv_shot', '#ffe45e');
  const shots: AbstractMesh[] = [];
  const proto = MeshBuilder.CreateSphere('adv_shot_proto', { diameter: 0.4, segments: 6 }, scene);
  proto.material = shotMat;
  proto.isPickable = false;
  proto.setEnabled(false);
  owned.push(proto);
  for (let k = 0; k < Math.min(SHOT_POOL, combat.projectiles.shots.length); k++) {
    const s = proto.createInstance(`adv_shot_${k}`);
    s.isPickable = false;
    s.setEnabled(false);
    shots.push(s);
    owned.push(s);
  }

  // ── fel.combat.feel lazy pools (zero allocation while OFF) ──
  let feelShapes: TellShapePool | null = null;
  let feelFoeCues: FoeTellCuePool | null = null;
  const lastLightByTarget = new Map<ActorId, number>();
  const getNowMs = o.nowMs ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const isReducedMotion = o.reducedMotion ?? (() => motionPolicy().reduced);
  // ── Slice 2 lazy state (zero allocation while OFF) ──
  const viewCombo = new ViewComboCounter();
  const hitPopups = new HitPopupPool();
  const perfectBlock = new PerfectBlockTracker();
  let lockBrackets: Mesh[] | null = null;
  let quiet: Mesh | null = null;   // lane/monster-bar: the ring while a danger mark lies under it (and under a flyer on a phone), thinner and dimmer; made when first needed
  const quietRing = (): Mesh => {
    const m = MeshBuilder.CreateTorus('adv_lock_reticle_quiet', { diameter: 0.9, thickness: RING.thinM, tessellation: 24 }, scene);
    m.isPickable = false; m.material = mat('adv_lock_quiet', '#e6fbff', RING.quiet); owned.push(m); return m;
  };

  let perfectRingMesh: Mesh | null = null;
  let lastSyncMs = getNowMs();
  const ensureLockBrackets = (): Mesh[] => {
    if (lockBrackets) return lockBrackets;
    lockBrackets = [];
    for (let i = 0; i < 4; i++) {
      const tick = MeshBuilder.CreateBox(`adv_lock_tick_${i}`, { width: 0.16, height: 0.04, depth: 0.04 }, scene);
      tick.isPickable = false;
      tick.billboardMode = 7;
      tick.material = reticleBody;
      tick.setEnabled(false);
      lockBrackets.push(tick);
      owned.push(tick);
    }
    return lockBrackets;
  };
  const ensurePerfectRing = (): Mesh => {
    if (perfectRingMesh) return perfectRingMesh;
    perfectRingMesh = MeshBuilder.CreateTorus('adv_parry_ring', { diameter: 1, thickness: 0.08, tessellation: 28 }, scene);
    perfectRingMesh.isPickable = false;
    perfectRingMesh.material = mat('adv_parry_ring_mat', '#fff6d6', 0.85);
    perfectRingMesh.setEnabled(false);
    owned.push(perfectRingMesh);
    return perfectRingMesh;
  };

  const ensureFeelPools = (): { shapes: TellShapePool; cues: FoeTellCuePool } => {
    if (!feelShapes) feelShapes = createTellShapePool(scene, TELL_POOL);
    if (!feelFoeCues) feelFoeCues = createFoeTellCuePool(scene, TELL_POOL);
    return { shapes: feelShapes, cues: feelFoeCues };
  };

  // ── hits ──
  const at = new Vector3();
  const offs: (() => void)[] = [];
  offs.push(o.bus.on('damage', (e) => {
    const t = actors.get(e.targetId);
    if (!t) return;
    at.set(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);
    const mine = e.sourceId === o.localPlayerId, onMe = e.targetId === o.localPlayerId;
    const feelActive = combatFeelOn(o.combatFeel);
    const spellDrawn = e.source === 'spell' && magicOneOn();   // (the spell's own splash)
    kitDraws = one() || spellDrawn;
    if (hitsOneOn() && !(spellDrawn && e.outcome === 'hit')) fight!.hit(e);
    switch (e.outcome) {
      case 'hit':
        burst(scene, at, 'sparks', e.finisher ? 1.6 : 1, e.element ? ELEMENT_TINT[e.element] : undefined);
        if (feelActive) {
          const hs = computeFeelHitStopMs(e, o.localPlayerId, getNowMs(), lastLightByTarget);
          if (hs !== null) o.juice?.hitStop(hs);
        } else if (mine && (e.finisher || e.launch || e.amount >= 20)) {
          o.juice?.hitStop(e.finisher ? 90 : 60);
        }
        if (onMe) o.juice?.shake(e.amount >= 20 ? 0.14 : 0.08, 140);
        break;
      case 'parried':
        burst(scene, at, 'sparks', 1.8, '#ffffff');
        if (feelActive) {
          const hs = computeFeelHitStopMs(e, o.localPlayerId, getNowMs(), lastLightByTarget);
          if (hs !== null) o.juice?.hitStop(hs);
        } else if (mine || onMe) {
          o.juice?.hitStop(110);
        }
        break;
      case 'guardBreak':
        burst(scene, at, 'dust', 1.4);
        if (feelActive) {
          const hs = computeFeelHitStopMs(e, o.localPlayerId, getNowMs(), lastLightByTarget);
          if (hs !== null) o.juice?.hitStop(hs);
        }
        if (onMe) o.juice?.shake(0.16, 180);
        break;
      case 'blocked':
        burst(scene, at, 'sparks', 0.6, '#cbd5e1');
        break;
      default:
        break;   // dodged / iframe: the whiff is the feedback
    }
    if (combatReactOn(o.combatReact)) {
      const spec = classifyHitReaction(e, isReducedMotion());
      if (spec.kind === 'heavy' || spec.kind === 'launch' || spec.kind === 'guardBreak') {
        burst(scene, at, 'sparks', spec.sparkScale, e.element ? ELEMENT_TINT[e.element] : undefined);
      }
    }
    if (combatLockHudOn(o.combatLockHud)) {
      hitPopups.pushFromDamage(e, o.localPlayerId, isReducedMotion());
      if (mine && e.outcome === 'hit' && e.amount > 0) viewCombo.onLandedHit();
      if (onMe && e.outcome === 'parried') {
        perfectBlock.trigger();
        o.onPerfectBlock?.(o.localPlayerId);
      }
    }
  }));
  offs.push(o.bus.on('ko', (e) => {
    const t = actors.get(e.actorId);
    if (!t) return;
    kitDraws = one();   // (lane/magic-fx: its own fall is drawn by the kit; first, so the light burst below gives way to it too)
    // quality pass 17 (advWin.result; 0 = as before): every end of a foe's fight is the light burst, whatever ended it
    if ((t.kind === 'monster' || t.kind === 'boss') && (winResultOn())) {
      // #67: the foe goes in a burst of light (the host dissolves the body); no dust, nothing left behind
      at.set(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z);
      if (!isReducedMotion()) burst(scene, at, 'sparks', 1.6, KO_STARLIGHT_HEX);
      return;
    }
    at.set(t.pos.x, t.pos.y + 0.2, t.pos.z);
    if (combatKoBurstOn(o.combatKoBurst)) {
      if (!isReducedMotion()) burst(scene, at, 'sparks', 1.6, KO_STARLIGHT_HEX);
    } else {
      burst(scene, at, 'dust', 1.5);
    }
  }));
  // quality pass 17 (advWin.result): a player rung out goes in the same burst of light, from where they left the ring (their
  // round restarts; no KO fires for them). A foe's burst is the KO's, above. Nothing is recorded with the switch off.
  fightEnds.reset();
  offs.push(win.on((r) => {
    fightEnds.note(r, { playerId: o.localPlayerId, partnerId: actors.get(o.localPlayerId)?.partnerId ?? null });
    if (r.to !== 'restart') return;
    kitDraws = false;   // (lane/magic-fx: no KO fires here, so the kit has no fall to draw: this light is the only sign)
    const t = actors.get(r.id);
    if (!t) return;
    at.set(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z);
    if (!isReducedMotion()) burst(scene, at, 'sparks', 1.6, KO_STARLIGHT_HEX);
  }));

  const crowdView = bindSwarmView({ scene, combat, actors, localPlayerId: o.localPlayerId, onSound: o.onSwarmSound });   // lane/lock-swarm
  const lp = { x: 0, y: 0, z: 0 };
  const worldLike = { actors } as Parameters<typeof lockPoint>[1];

  return {
    sync() {
      // Reticle on the local hard lock.
      const me = actors.get(o.localPlayerId);
      const lock = me?.lock && me.lock.hard ? me.lock : null;
      const p = lock ? lockPoint(lock, worldLike, combat.partsOf, lp) : null;
      reticle.setEnabled(!!p); if (!p) quiet?.setEnabled(false);
      if (p) {
        reticle.position.set(p.x, p.y, p.z);
        const under = !lock!.part && feel('combat.lockRingLow', COMBAT_LOCK_RING_LOW) >= 0.5 ? actors.get(lock!.actorId) ?? null : null;
        layRing(reticle, under);   // lane/monster-bar: under the foe, not over its face
        reticle.material = lock!.part ? reticlePart : reticleBody;
        const edgeOn = under?.grounded === false && (scene.metadata as { felTier?: string } | undefined)?.felTier === 'mobile';   // under a flyer it is seen from the side, on a phone a bright white bar
        if (under && (edgeOn || markUnder(under.pos, under.radius + RING.roomM, actors.values(), (id) => combat.telegraphOf(id)))) {   // a danger mark under it wins
          quiet ??= quietRing(); quiet.position.copyFrom(reticle.position); quiet.scaling.copyFrom(reticle.scaling); quiet.setEnabled(true); reticle.setEnabled(false);
        } else quiet?.setEnabled(false);
      }
      const nowMs = getNowMs();
      const dtView = Math.max(0, Math.min(0.1, (nowMs - lastSyncMs) / 1000));
      lastSyncMs = nowMs;
      if (combatLockHudOn(o.combatLockHud)) {
        viewCombo.tick(dtView);
        hitPopups.tick(dtView);
        const ticks = ensureLockBrackets();
        const lockTarget = lock ? actors.get(lock.actorId) : undefined;
        const lockLabel = me && lockTarget ? formatLockDistance(me.pos, lockTarget.pos, { hardLocked: true }) : null;
        if (p && lockLabel) {
          const offsets = [[0, 0.56], [0, -0.56], [0.56, 0], [-0.56, 0]];
          for (let i = 0; i < 4; i++) {
            ticks[i].position.set(p.x + offsets[i][0], p.y + offsets[i][1], p.z);
            ticks[i].material = lock!.part ? reticlePart : reticleBody;
            ticks[i].setEnabled(true);
          }
        } else {
          for (const tk of ticks) tk.setEnabled(false);
        }
        const pr = perfectBlock.tick(dtView, isReducedMotion());
        if (pr.active && me) {
          const ring = ensurePerfectRing();
          ring.position.set(me.pos.x, me.pos.y + 0.12, me.pos.z);
          ring.scaling.set(pr.radiusM * 2, 1, pr.radiusM * 2);
          ring.setEnabled(true);
        } else if (perfectRingMesh) {
          perfectRingMesh.setEnabled(false);
        }
      } else {
        if (lockBrackets) for (const tk of lockBrackets) tk.setEnabled(false);
        if (perfectRingMesh) perfectRingMesh.setEnabled(false);
      }
      // Tells under monsters winding up.
      if (combatFeelOn(o.combatFeel)) {
        for (let i = 0; i < tells.length; i++) tells[i].setEnabled(false);
        const { shapes, cues } = ensureFeelPools();
        let k = 0;
        for (const a of actors.values()) {
          if (k >= TELL_POOL) break;
          if (a.kind !== 'monster' && a.kind !== 'boss') continue;
          if (a.stats.hp.cur <= 0 || a.state === 'ko') continue;
          const t = combat.telegraphOf(a.id);
          if (!t || t.phase !== 'windup') continue;
          shapes.updateSlot(k++, a, t);
        }
        shapes.hideFrom(k);
        cues.sync(actors, (id) => combat.telegraphOf(id), getNowMs(), isReducedMotion(), o.onTellRelease);
      } else {
        if (feelShapes) feelShapes.hideFrom(0);
        if (feelFoeCues) feelFoeCues.hideAll();
        let k = 0;
        for (const a of actors.values()) {
          if (k >= tells.length) break;
          if (a.kind !== 'monster' && a.kind !== 'boss') continue;
          const t = combat.telegraphOf(a.id);
          if (!t || t.phase !== 'windup') continue;
          const d = tells[k++];
          const r = Math.max(0.4, t.kind === 'nova' ? t.range : Math.min(t.range, 4)) * (0.35 + 0.65 * t.t01);
          d.position.set(a.pos.x + (t.kind === 'nova' ? 0 : t.lineX * r * 0.5), a.pos.y + 0.03, a.pos.z + (t.kind === 'nova' ? 0 : t.lineZ * r * 0.5));
          d.scaling.set(r, r, 1);
          d.setEnabled(true);
        }
        for (; k < tells.length; k++) tells[k].setEnabled(false);
      }
      crowdView.sync(nowMs, isReducedMotion());   // lane/lock-swarm
      // quality pass 30 (advWin.ringOut): the ring's edge, and its warning colour while a fighter teeters on it
      if (ringFx) {
        if (win.rings !== ringsDrawn) drawRings(win.rings);
        if (ringBands.length > 0 && ringMat) {
          let any = false;
          for (const b of ringBands) {
            let teeter = false;
            for (const a of actors.values()) {
              if (!hasFightState(a) || !(a.stats.hp.cur > 0)) continue;
              const afs = fightStateOf(a);
              if (afs.ringId === b.id && afs.teeterSec > 0) { teeter = true; break; }
            }
            b.mesh.visibility = teeter ? 1 : RING_LINE.calmVisibility;
            any ||= teeter;
          }
          if (any !== ringEdgeOn) {
            ringEdgeOn = any;
            ringMat.emissiveColor = any ? edgeRing : calmRing;
            ringMat.alpha = any ? RING_LINE.edgeAlpha : RING_LINE.alpha;
          }
        }
      }
      // Projectiles.
      const pool = combat.projectiles.shots, drawn = one();
      for (let j = 0; j < shots.length; j++) {
        const s = pool[j];
        const m = shots[j];
        m.setEnabled(s.active && !drawn);
        if (s.active) m.position.set(s.x, s.y, s.z);
      }
    },
    dispose() {
      for (const off of offs) off();
      crowdView.dispose();
      fight?.dispose();
      feelShapes?.dispose();
      feelFoeCues?.dispose();
      lastLightByTarget.clear();
      for (const b of ringBands) b.mesh.dispose();
      ringBands.length = 0;
      for (let i = owned.length - 1; i >= 0; i--) owned[i].dispose();
    },
  };
}
