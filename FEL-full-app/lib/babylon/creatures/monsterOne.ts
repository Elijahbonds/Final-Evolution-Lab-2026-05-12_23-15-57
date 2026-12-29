/**
 * THE SCULPTED MONSTERS (lane/monster-bar; the owner, 2026-12-26: the monsters must stand beside the best in games). Chapter 2's storm-born
 * as finished bodies: sculpted, baked, on their own skeleton, with their own clips. The first is the Downpour, the storm's mid-boss: an old
 * street court pulled up on its feet, its board the face, its net falling rain, the lost ball burning in it.
 *
 *   files   public/models/story/<id>.glb (computer, WebP) and <id>.lod1.glb (phone, KTX2), made by scripts/creatures/storm (Python, no
 *           outside art). One mesh, one material, one draw. Loaded through creatureLoader.ts and its gate, fetched only once the player is
 *           in World 2, given back when he leaves the story.
 *   body    a PlaceholderBody, as every caller takes. Its `pose` node is empty on purpose: the fallen body has its own clip, so the
 *           modes' "tip a downed stand-in over" turns nothing.
 *   motion  monsterMotion.ts reads the fight (telegraph, speed, hp, stagger) and names the clip; this samples it onto the bones.
 *   water   stormWater.ts: one shader term on the file's own material. On a phone stormLean.ts: one painted map, lit at the corners.
 *   safety  no file, a failed gate, a throw: null, and the caller builds today's body. Hit shape, timings, damage: untouched, nothing here
 *           is read by the simulation.
 *
 * Knob art.monsterOne: 0 = today's bodies, nothing fetched. Ships 0: turning it on is the owner's.
 */
import {
  BoundingInfo, Color3, PBRMaterial, Quaternion, TransformNode, Vector3, VertexBuffer,
  type Animation, type AnimationGroup, type Mesh, type Observer, type Scene, type StandardMaterial,
} from '@babylonjs/core';
import { drawnYaw } from '../adventure/host/foeFacing';
import { feel } from '@/lib/feel-panel/feel';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import type { AdventureActor } from '../adventure/contracts';
import type { PlaceholderBody } from '../adventure/world/view';
import type { FoeTellSource } from '../adventure/world/foeBodies';
import { attachContactShadow } from '../visual/contactShadow';
import { crumble, crumbleSec } from './crumble';
import { EffectsKit } from '../visual/EffectsKit';
import { keepOutOfCornerDark } from './cornerDark';
import { loadCreature, type LoadedCreature } from './creatureLoader';
import type { GateRules } from './creatureGate';
import { mountPack, type MonsterPack } from './monsterPack';
import { drawFirst, stormLean } from './stormLean';
import { LOOK_COMPUTER, stormGlowOf, stormWaterOn, STORM_TIME_WRAP, type StormGlow } from './stormWater';
import { CLIP_FPS, MonsterMotion, STRIDE, addPose, lidAt, mixPose, sampleClip, type Clip, type MotionSpec } from './monsterMotion';

/** art.monsterOne: 1 = the storm-born that have a sculpted body wear it; 0 = today's bodies. Ships 0. */
export const ART_MONSTER_ONE = 0;
export function monsterOneOn(): boolean { return feel('art.monsterOne', ART_MONSTER_ONE) >= 0.5; }

export interface MonsterFile {
  id: string;
  /** Computer, phone. */
  lods: readonly [string, string];
  rules: GateRules;
  motion: Omit<MotionSpec, 'sec'>;
  /** It gets up when the player is this near (m). The fight's own notice range is untouched. */
  wakeM: number;
  /** Drawn no nearer to the player than this (m): it leans over him and would hide him. The fight's own place is untouched. */
  stanceM?: number;
  /** It has nobody to fight, so it turns to the player and follows him with its lamp (drawn only; its own heading is untouched). */
  watches?: boolean;
  /** Beaten, it comes apart into these (bones; crumble.ts) and the court takes them. The chest goes with the hips: one stone fills both. None: it goes under whole. */
  pieces?: readonly string[];
  /** The soft dark under its feet (m across, how dark; visual/contactShadow.ts, one shared draw on a phone). `phone`: smaller there, since it is blended over the floor right in front of the camera. None for what hangs in the air. */
  ground?: { diameter: number; strength: number; phone?: { diameter: number; strength: number } };
  /** Half the width and depth the clips reach, and how high (m): the box the camera's culling reads. */
  reach: { side: number; up: number };
  /** The storm answers it: how much a rise, a landed blow and the fall light the storm's wall (0 = not at all). */
  storm: Readonly<Record<string, number>>;
}
/** The three small ones. Several of a kind stand together, so they are one download and one set of maps. */
const CLIPS = ['idle', 'move', 'wake', 'hit', 'open', 'defeat'], small = (id: string) => [`/models/story/${id}.glb`, `/models/story/${id}.lod1.glb`] as const;
/** A shower that moved into a lost shoe. It hops. */
const DRIZZLE: MonsterFile = {
  id: 'drizzle', lods: small('drizzle'), rules: { prefix: 'drizzle', maxBones: 70, clips: [...CLIPS, 'attack'], morphs: [], maxMaterials: 1, maxTriangles: 8000 },
  motion: { attacks: { 'swarm.nip': { plays: 'attack', tell: 0.4, land: 0 } }, strideM: 1, riseAt: 0.62, fallAt: 0.72 }, wakeM: 22, ground: { diameter: 1.1, strength: 0.6 }, reach: { side: 1, up: 1.6 }, storm: {},
};
/** An umbrella that got away. It beats, and folds shut to dive. */
const GUST: MonsterFile = {
  id: 'gust', lods: small('gust'), rules: { prefix: 'gust', maxBones: 70, clips: [...CLIPS, 'attack'], morphs: [], maxMaterials: 1, maxTriangles: 8000 },
  motion: { attacks: { 'flyer.dive': { plays: 'attack', tell: 0.5, land: 0 } }, strideM: 1.76, riseAt: 0.6, fallAt: 1.2 }, wakeM: 26, reach: { side: 1.6, up: 2 }, storm: {},
};
/** A street lamp the wind broke off, paddling over the drop. It never fights (bestiary.ts: an anchor). */
const SKITTER: MonsterFile = {
  id: 'skitter', lods: small('skitter'), rules: { prefix: 'skitter', maxBones: 70, clips: CLIPS, morphs: [], maxMaterials: 1, maxTriangles: 8000 },
  motion: { attacks: {}, strideM: 0.8, riseAt: 0.7, fallAt: 1.2 }, wakeM: 45, watches: true, reach: { side: 1.2, up: 1.8 }, storm: {},
};
/** Which actors have a sculpted body: the actor's id → its file. */
export const MONSTER_FILES: Readonly<Record<string, MonsterFile>> = {
  'mid.downpour': {
    id: 'downpour',
    lods: ['/models/story/downpour.glb', '/models/story/downpour.lod1.glb'],
    rules: { prefix: 'downpour', maxBones: 70, clips: ['idle', 'move', 'wake', 'attack_overhead', 'attack_sweep', 'hit', 'open', 'air', 'land', 'defeat'], morphs: [], maxMaterials: 1, maxTriangles: 40000 },
    motion: {
      attacks: { 'brute.overhead': { plays: 'attack_overhead', tell: 0.7, land: 0.88 }, 'brute.sweep': { plays: 'attack_sweep', tell: 0.55, land: 0 } },
      strideM: 2.646, riseAt: 1.55, fallAt: 0.68,
    },
    pieces: ['Hips', 'ShoulderR', 'UpperR', 'ForeR', 'FistR', 'ShoulderL', 'UpperL', 'ForeL', 'FistL', 'ThighR', 'ShinR', 'FootR', 'ThighL', 'ShinL', 'FootL', 'Neck1', 'Ball', 'SlabA', 'SlabB', 'SlabC'],
    stanceM: 1.8,
    wakeM: 30, ground: { diameter: 3.6, strength: 0.75, phone: { diameter: 2.6, strength: 0.85 } },
    reach: { side: 2.6, up: 4 },
    storm: { rise: 1, land: 0.55, slam: 0.4, fall: 0.35 },
  },
  'storm.drizzle.1': DRIZZLE, 'storm.drizzle.2': DRIZZLE, 'storm.drizzle.3': DRIZZLE, 'storm.gust.1': GUST,
  'debris.1': SKITTER, 'debris.2': SKITTER, 'debris.3': SKITTER,
};
export const PHONE_MAX_TRIANGLES = 5000;
/** A number from a name, 0..1: three of a kind do not breathe in step. */
const seedOf = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return (h * 0.6180339887) % 1; };   // the golden step: neighbours in name are far apart in time

/** The clips of a loaded file as numbers, on the skeleton's own nodes in `names` order. A bone a clip leaves alone keeps its rest. */
export function clipOf(g: AnimationGroup, key: string, names: readonly string[], rest: Float32Array): Clip {
  const ix = new Map(names.map((n, i) => [n, i])); let sec = 0;
  const secOf = (a: Animation, f: number) => f / a.framePerSecond;
  for (const t of g.targetedAnimations) { const k = t.animation.getKeys(); if (k.length) sec = Math.max(sec, secOf(t.animation, k[k.length - 1].frame)); }
  const frames = Math.max(2, Math.round(sec * CLIP_FPS) + 1), n = names.length * STRIDE, data = new Float32Array(frames * n);
  for (let f = 0; f < frames; f++) data.set(rest, f * n);
  for (const t of g.targetedAnimations) {
    const i = ix.get((t.target as TransformNode).name); if (i === undefined) continue;
    const prop = t.animation.targetProperty, at = prop === 'rotationQuaternion' ? 0 : prop === 'position' ? 4 : prop === 'scaling' ? 7 : -1; if (at < 0) continue;
    const keys = t.animation.getKeys(); let k = 0;
    for (let f = 0; f < frames; f++) {
      const s = f / CLIP_FPS; while (k < keys.length - 2 && secOf(t.animation, keys[k + 1].frame) <= s + 1e-6) k++;
      const A = keys[k], B = keys[Math.min(k + 1, keys.length - 1)], ta = secOf(t.animation, A.frame), tb = secOf(t.animation, B.frame), u = tb > ta ? Math.min(Math.max((s - ta) / (tb - ta), 0), 1) : 0, o = f * n + i * STRIDE + at;
      if (at === 0) { const q = Quaternion.Slerp(A.value as Quaternion, B.value as Quaternion, u); data[o] = q.x; data[o + 1] = q.y; data[o + 2] = q.z; data[o + 3] = q.w; }
      else { const a = A.value as Vector3, b = B.value as Vector3; data[o] = a.x + (b.x - a.x) * u; data[o + 1] = a.y + (b.y - a.y) * u; data[o + 2] = a.z + (b.z - a.z) * u; }
    }
  }
  return { name: key, frames, sec: (frames - 1) / CLIP_FPS, bones: names.length, data };
}

/** How many bones the most bent point of a shape follows: what its drawing has to pay for (a file always carries room for four). */
export function bonesPerPoint(weights: ArrayLike<number> | null): number {
  let most = 1; if (weights) for (let i = 0; i < weights.length && most < 4; i += 4) for (let k = 3; k >= most; k--) if (weights[i + k] > 0) { most = k + 1; break; }
  return most;
}

/** The dark under its feet, on a computer or on a phone. */
export const groundOf = (f: MonsterFile, phone: boolean): { diameter: number; strength: number } => { const g = (phone && f.ground?.phone) || f.ground!; return { diameter: g.diameter, strength: g.strength }; };

/** A body in the scene, hidden until an actor takes it. */
interface Ready { creature: LoadedCreature; mesh: Mesh; water: StormGlow; nodes: TransformNode[]; rest: Float32Array; clips: Map<string, Clip>; spec: MotionSpec; lean: StandardMaterial | null }

function prepare(scene: Scene, f: MonsterFile, c: LoadedCreature, twin: Ready | undefined, phone: boolean): Ready {
  const mesh = c.meshes.find((m) => m.getTotalVertices() > 0) as Mesh | undefined, sk = c.skeleton;
  if (mesh && twin) { const own = mesh.material; mesh.material = twin.mesh.material; own?.dispose(false, true); }   // another of the same kind: the first one's maps
  const mat = mesh?.material, own = mat instanceof PBRMaterial ? mat : null;
  if (!mesh || !sk || !mat || (!twin && !own)) throw new Error(`monster ${f.id}: no skinned mesh with its material`);
  const nodes = sk.bones.map((b) => b.getTransformNode()).filter((n): n is TransformNode => !!n), names = nodes.map((n) => n.name);
  const rest = new Float32Array(nodes.length * STRIDE);
  nodes.forEach((n, i) => { const q = (n.rotationQuaternion ??= Quaternion.Identity()), o = i * STRIDE; rest.set([q.x, q.y, q.z, q.w, n.position.x, n.position.y, n.position.z, n.scaling.x, n.scaling.y, n.scaling.z], o); });
  const clips = new Map<string, Clip>(), sec: Record<string, number> = {};
  if (twin) { for (const g of c.clips.values()) { g.stop(); g.dispose(); } for (const [key, k] of twin.clips) { clips.set(key, k); sec[key] = k.sec; } }
  else for (const [key, g] of c.clips) { const k = clipOf(g, key, names, rest); clips.set(key, k); sec[key] = k.sec; g.stop(); g.dispose(); }
  c.clips.clear();
  mat.backFaceCulling = true;
  const lean = phone && own?.albedoTexture ? stormLean(scene, `${f.id}_phone`, own.albedoTexture) : null; if (lean) mesh.material = lean;   // one painted map (stormLean.ts)
  if (phone) mesh.numBoneInfluencers = bonesPerPoint(mesh.getVerticesData(VertexBuffer.MatricesWeightsKind));
  mesh.isPickable = false; mesh.receiveShadows = !phone;
  // the box the camera culls by: the rest shape and all its clips reach
  const w = f.reach.side; mesh.setBoundingInfo(new BoundingInfo(new Vector3(-w, -0.6, -w), new Vector3(w, f.reach.up, w)));
  c.root.setEnabled(false);
  return { creature: c, mesh, water: phone ? stormGlowOf(mesh) : stormWaterOn(mesh, mat, LOOK_COMPUTER), lean, nodes, rest, clips, spec: { ...f.motion, sec } };
}

/** How fast the storm's answer fades (s to a third) and how bright it gets (added to the wall's own glow). One soft swell, never a strobe. [new, this lane] */
const STORM_FADE_SEC = 0.35, STORM_GAIN = 0.42;

/** Beaten, it finishes its own clip even when the story has already moved on, then goes back into the court: how long that takes (s) and how deep (m). [new, this lane; looks only] */
const SINK_SEC = 0.9, SINK_M = 2.6;
/** In the player's way and whole (a small one): how fast the court takes it (s). How fast the water stops when a body comes apart (s). How quickly a stance gives way to the player (per s). [new, this lane; looks only] */
const GONE_SEC = 0.34, DRY_SEC = 0.1, STANCE_EASE = 9;

/** Dust where a heavy body came down (the fight's own pool). A picture without it is not worth a body lost: no canvas, no dust. */
function puff(scene: Scene, at: Vector3, big: number): void { try { EffectsKit.burst(scene, at, 'dust', big); } catch { /* headless */ } }

/** Does it stand between the camera and the player? The story moves on, and turns the camera, the moment a foe is beaten. */
export function inTheWay(cam: { x: number; z: number }, player: { x: number; z: number }, body: { x: number; z: number }, wide: number): boolean {
  const dx = player.x - cam.x, dz = player.z - cam.z, l2 = dx * dx + dz * dz; if (l2 < 1e-6) return false;
  const u = ((body.x - cam.x) * dx + (body.z - cam.z) * dz) / l2; if (u <= 0 || u >= 1) return false;
  return Math.hypot(cam.x + dx * u - body.x, cam.z + dz * u - body.z) < wide;
}

export interface MonsterOneBody extends PlaceholderBody {
  motion: MonsterMotion;
  /** Gone now, whatever it was doing (`dispose` lets a beaten one finish first). */
  end(): void;
  leaving(): boolean;
}

function wear(scene: Scene, f: MonsterFile, r: Ready, a: AdventureActor, tell: FoeTellSource | null | undefined, player: (() => { x: number; z: number }) | undefined, done: () => void): MonsterOneBody {
  const root = new TransformNode(`adv_${a.id}`, scene), pose = new TransformNode(`adv_${a.id}_pose`, scene);
  root.position.set(a.pos.x, a.pos.y, a.pos.z); if (f.ground) attachContactShadow(scene, root, groundOf(f, !!r.lean));
  pose.parent = root; r.creature.root.parent = root; r.creature.root.setEnabled(true);
  const seed = Math.floor(seedOf(a.id) * 97), motion = new MonsterMotion(r.spec, seedOf(a.id)), n = r.rest.length, now = new Float32Array(n), walk = new Float32Array(n), flinch = new Float32Array(n), old = new Float32Array(n);
  const at = (s: string) => r.nodes.findIndex((x) => x.name === `${f.id}_${s}`) * STRIDE, fx = at('Fx'), lids = [at('EyeL'), at('EyeR')].filter((i) => i >= 0);
  now.set(r.rest); let fade = 0, fadeOf = 1, yaw = a.facingYaw, look = yaw, t = 0, flash = 0, gone = false, leaving = false, clear = false, sunk = 0, floor = 0, apart: ((t: number) => void) | null = null, back = 0;
  // the storm's wall round the court (world/ch2/view.ts): it lights softly when the body rises and when a blow lands
  let wall: { m: StandardMaterial; own: Color3 } | null = null;
  const stormWall = () => { if (!wall) { const m = scene.getMaterialByName('ch2_storm_mat') as StandardMaterial | null; if (m?.emissiveColor) wall = { m, own: m.emissiveColor.clone() }; } return wall; };
  const end = () => {
    if (gone) return; gone = true;
    if (obs) scene.onBeforeRenderObservable.remove(obs);
    if (wall) wall.m.emissiveColor.copyFrom(wall.own);
    if (!r.creature.root.isDisposed()) { r.creature.root.parent = null; r.creature.root.setEnabled(false); }
    pose.dispose(); root.dispose(); done();
  };
  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    const raw = scene.getEngine().getDeltaTime(), dt = raw > 0 ? Math.min(0.1, raw / 1000) : 1 / 60;
    t += dt;
    const at2 = player?.(), told = tell ? tell(a.id) : null, was = yaw;
    if (f.watches) root.rotation.y = look = drawnYaw(look, a.facingYaw, a.pos, at2, !((a.stats?.hp?.cur ?? 1) > 0), dt);
    yaw = root.rotation.y;   // as it is drawn (host/foeFacing.ts), so its feet step when it is turned
    const turn = Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)) / dt;
    const o = motion.step({ dt, speed: Math.hypot(a.vel?.x ?? 0, a.vel?.z ?? 0), turn, hp: a.stats?.hp?.cur ?? 1, stunned: (a.stunSec ?? 0) > 0, air: !!f.stanceM && a.grounded === false, near: at2 ? Math.hypot(at2.x - a.pos.x, at2.z - a.pos.z) < f.wakeM : true, tell: told });
    if (o.moments.includes('slam')) puff(scene, new Vector3(a.pos.x, a.pos.y + 0.1, a.pos.z), 1.8);
    if (o.moments.length && motionPolicy().flash) for (const m of o.moments) flash = Math.max(flash, f.storm[m] ?? 0);   // reduced motion: the wall stays dark
    if (flash > 0) { const w = stormWall(); flash = flash > 0.01 ? flash * Math.exp(-dt / STORM_FADE_SEC) : 0; if (w) w.m.emissiveColor.set(w.own.r + flash * STORM_GAIN, w.own.g + flash * STORM_GAIN * 1.05, w.own.b + flash * STORM_GAIN * 1.2); }
    r.water.time = (r.water.time + dt) % STORM_TIME_WRAP;
    if (f.stanceM && !leaving && !apart && (a.stats?.hp?.cur ?? 1) > 0) {   // it leans back from the player it would stand over
      const dx = at2 ? a.pos.x - at2.x : 0, dz = at2 ? a.pos.z - at2.z : 0, d = Math.hypot(dx, dz), want = at2 && d > 0.05 ? Math.max(0, f.stanceM - d) : 0;
      back += (want - back) * (1 - Math.exp(-STANCE_EASE * dt)); if (d > 0.05) { root.position.x = a.pos.x + (dx / d) * back; root.position.z = a.pos.z + (dz / d) * back; }
    }
    if (leaving) {
      if (!clear && at2 && scene.activeCamera) clear = inTheWay(scene.activeCamera.globalPosition, at2, root.position, f.reach.side);
      if (f.pieces && (clear || o.t >= r.spec.sec.defeat)) {   // it must never hide the player: at once when it would, else once it has fallen
        const c = scene.activeCamera?.globalPosition, p = at2 ?? root.position, dx = c ? p.x - c.x : 0, dz = c ? p.z - c.z : 1, l = Math.hypot(dx, dz) || 1;
        apart = crumble(r.nodes, new Set(f.pieces.map((n) => `${f.id}_${n}`)), root.position, { x: dz / l, z: -dx / l }, floor); leaving = false; sunk = 0;
        puff(scene, new Vector3(root.position.x, floor + 0.3, root.position.z), 2.2);
      } else if (clear || o.t >= r.spec.sec.defeat) { sunk += dt / (clear ? GONE_SEC : SINK_SEC); if (sunk >= 1) { end(); return; } root.position.y = floor - (clear ? f.reach.up : SINK_M) * sunk * sunk; }
    }
    if (apart) { sunk += dt; r.water.thin = Math.max(r.water.thin, Math.min(1.4, r.water.thin + (dt / DRY_SEC) * 1.4)); r.water.ball *= Math.exp(-5 * dt); r.water.eyes = 0; if (sunk >= crumbleSec(1)) { end(); return; } apart(sunk); return; }
    if (!root.isEnabled()) return;
    if (o.fade > 0) { old.set(now); fade = fadeOf = o.fade; }
    const clip = r.clips.get(o.clip); if (!clip) return;
    sampleClip(clip, o.t, now, o.clip === 'idle' || o.clip === 'open');
    if (o.clip === 'idle' && o.walk > 0) { sampleClip(r.clips.get('move')!, o.walkT, walk, true); mixPose(now, walk, o.walk); }
    if (fade > 0) { fade = Math.max(0, fade - dt); const u = fade / fadeOf; mixPose(now, old, u * u * (3 - 2 * u)); }
    const seen = o.hitT >= 0 && o.clip !== 'defeat' ? r.clips.get('hit') : null;
    const lid = o.clip === 'idle' || o.clip === 'open' ? lidAt(t, seed) : 1;
    if (seen) { sampleClip(seen, o.hitT, flinch); walk.set(now); addPose(walk, flinch, r.rest); }
    const p = seen ? walk : now;
    r.nodes.forEach((node, i) => {
      const k = i * STRIDE; node.rotationQuaternion!.set(p[k], p[k + 1], p[k + 2], p[k + 3]); node.position.set(p[k + 4], p[k + 5], p[k + 6]);
      node.scaling.set(p[k + 7], p[k + 8] * (lids.includes(k) ? lid : 1), p[k + 9]);
    });
    if (fx >= 0) { const g = r.water; g.ball = p[fx + 4]; g.eyes = p[fx + 5]; g.thin = p[fx + 6]; }
  }, undefined, true);
  return {
    root, pose, meshes: [r.mesh], motion, end, leaving: () => leaving || !!apart,
    dispose() { if ((a.stats?.hp?.cur ?? 1) > 0 || !root.isEnabled()) end(); else if (!leaving && !apart && !gone) { leaving = true; floor = root.position.y; } },
  };
}

export interface MonsterOnes {
  /** Fetch what is not fetched yet (call when the player is in the storm's world; cheap to call every frame). */
  want(): void;
  /** The sculpted body for this actor, or null (none made, not here yet, failed, or already worn): build today's. */
  take(a: AdventureActor, tell?: FoeTellSource | null, player?: () => { x: number; z: number }): MonsterOneBody | null;
  /** This id wears today's body although its sculpted one has now arrived. */
  late(id: string): boolean;
  readonly state: Readonly<Record<string, 'none' | 'loading' | 'ready' | 'worn' | 'failed'>>;
  dispose(): void;
}

/** The sculpted monsters of a scene, or null with the knob at 0 (nothing fetched, nothing built). */
export function mountMonsterOne(scene: Scene, o: { phone: boolean; shadow?: (m: Mesh, on: boolean) => void; files?: Readonly<Record<string, MonsterFile>> }): MonsterOnes | null {
  if (!monsterOneOn()) return null;
  const files = o.files ?? MONSTER_FILES, ready = new Map<string, Ready>(), state: Record<string, 'none' | 'loading' | 'ready' | 'worn' | 'failed'> = {};
  for (const id of Object.keys(files)) state[id] = 'none';
  const first = new Map<string, Promise<unknown>>();   // the first of a kind, so the others wait for its maps
  const worn = new Map<string, MonsterOneBody>();
  let over = false;
  const baked = new Set<unknown>(), dark = o.phone ? null : keepOutOfCornerDark(scene, (m) => baked.has(m));
  const packs = new Map<string, MonsterPack | null>();   // on a phone, a kind that comes in several is one skinned draw (monsterPack.ts)
  const join = async (f: MonsterFile, r: Ready) => {
    const fresh = !packs.has(f.id); if (fresh) packs.set(f.id, mountPack(scene, `pack_${f.id}`, { mesh: r.mesh, skeleton: r.creature.skeleton!, water: r.water }, Object.values(files).filter((x) => x.id === f.id).length, f.reach.side, f.reach.up));
    packs.get(f.id)?.add({ mesh: r.mesh, skeleton: r.creature.skeleton!, water: r.water });
    const m = fresh ? packs.get(f.id)?.mesh : null; drawFirst(scene, m ?? r.mesh); if (m) await m.material!.forceCompilationAsync(m).catch(() => {});
  };
  const fetchOne = async (id: string, f: MonsterFile) => {
    let c: LoadedCreature | null = null;
    try {
      c = await loadCreature(scene, { id: f.id, lods: f.lods }, { lod: o.phone ? 1 : 0, rules: { ...f.rules, maxTriangles: o.phone ? PHONE_MAX_TRIANGLES : f.rules.maxTriangles } });
      if (over || scene.isDisposed) { c.dispose(); return; }
      const r = prepare(scene, f, c, [...ready].find(([k]) => files[k].id === f.id)?.[1], o.phone);
      await r.mesh.material!.forceCompilationAsync(r.mesh).catch(() => {});   // its shader now, not on the frame it steps out
      if (over || scene.isDisposed) { c.dispose(); return; }
      if (o.phone) await join(f, r);
      if (over || scene.isDisposed) { c.dispose(); return; }
      if (o.phone) for (const m of [r.mesh, packs.get(f.id)?.mesh]) if (m) o.shadow?.(m, false);   // the light rig takes every new mesh for a caster, and a moving one has the whole shadow map drawn again each frame; the soft dark under its feet stands in
      ready.set(id, r); baked.add(r.mesh); state[id] = 'ready';
    } catch (e) {
      state[id] = 'failed'; c?.dispose();
      console.warn('[FEL-MONSTER]', f.id, 'the stand-in instead:', e instanceof Error ? e.message : e);
    }
  };
  return {
    state,
    want() { dark?.sync(); for (const [id, f] of Object.entries(files)) if (state[id] === 'none') { state[id] = 'loading'; first.set(f.id, (first.get(f.id) ?? Promise.resolve()).then(() => (over ? undefined : fetchOne(id, f)))); } },
    take(a, tell, player) {
      if (worn.get(a.id)?.leaving()) worn.get(a.id)!.end();   // the same foe again while the beaten one is still going down
      const r = ready.get(a.id), f = files[a.id]; if (!r || !f || state[a.id] !== 'ready') return null;
      try { state[a.id] = 'worn'; const b = wear(scene, f, r, a, tell, player, () => { worn.delete(a.id); if (!o.phone) o.shadow?.(r.mesh, false); if (!over) state[a.id] = 'ready'; }); worn.set(a.id, b); o.shadow?.(r.mesh, !o.phone); return b; }   // its weight on the ground: one more draw, so not on a phone
      catch (e) { state[a.id] = 'failed'; console.warn('[FEL-MONSTER]', f.id, 'the stand-in instead:', e); return null; }
    },
    late: (id) => state[id] === 'ready',
    dispose() { over = true; dark?.dispose(); for (const p of packs.values()) p?.dispose(); packs.clear(); for (const b of [...worn.values()]) b.end(); for (const r of ready.values()) { r.lean?.dispose(true, false); r.creature.dispose(); } ready.clear(); },
  };
}
