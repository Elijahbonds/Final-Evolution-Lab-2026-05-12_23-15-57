/**
 * THE CREATURE LOADER (lane/models-k, models pass phase 9; docs/MODELS-PASS-AUDIT.md §5 phase 9; PLAN-ART phase 9's loader half). Built
 * before the art so the art agent's files drop in: one creature per file on its own prefixed skeleton, on the ride dragon's precedent
 * (lib/babylon/dragon/DragonRig.ts: a `DR_` skeleton, clips as animation groups, three LOD files).
 *
 *   files     LOD0 / LOD1 / LOD2 (`lods`, the art agent makes LOD0; our pipeline the rest), and clips either in the file or as separate
 *             animation-only files on the same skeleton (`clips`: name → url), retargeted onto the loaded skeleton by node name. KTX2 maps
 *             load through Babylon's own glTF loader (KHR_texture_basisu) like any other map.
 *   LOD       one file is loaded, not three: `lod` if given, else LOD0 on desktop and TV and the last LOD on a phone (art brief: ≤ 2,000
 *             triangles at LOD2).
 *   gate      every file passes the creature Gate 0 (creatureGate.ts) before a mode sees it; a file that fails is disposed.
 *   acts      the life sim's acts (lib/sanctuary/life.ts) are played as the file's clips (`clipForAct`), so the Sanctuary's walk, eat,
 *             sleep and the rest drive the art's clips the way they drive the procedural body's poses today.
 *   fallback  `creatureOrProcedural`: with the knob off, no file, a load that throws or a gate that fails, the caller's procedural body
 *             (lib/sanctuary/body.ts) is built instead. A creature can never brick a mode (audit §4 item 5).
 *   tag       its skeleton and meshes carry `metadata.felCreature` (its id), so the people counter (core/skinnedBodies.ts) does not count
 *             a creature as a person. The people's look passes pick bodies by `m.skeleton`, so a creature is handled on purpose there:
 *             its meshes carry `felNoInk` (AnimeInk's own skip, as the brows and lashes use: no outline draws, as the garden's
 *             procedural bodies have none); the rim, ramp and kicker are material plugins with no draw of their own, and a creature
 *             takes them as a person does (it is a character in the same light).
 *
 * Knob art.partnersV2 (PLAN-ART's name): 0 = the procedural body always (today exactly; nothing is fetched). No mode calls the loader
 * yet: the files have not arrived (ART-BRIEF §4.1, audit §6.1). The ride dragon stays unmounted (the owner's call 4).
 */

import {
  SceneLoader, TransformNode, type AbstractMesh, type AnimationGroup, type AssetContainer, type Node, type Scene, type Skeleton,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { feel } from '@/lib/feel-panel/feel';
import type { Act } from '@/lib/sanctuary/life';
import { gateCreature, partnerRules, type CreatureFacts, type GateResult, type GateRules } from './creatureGate';

/** art.partnersV2: 1 = a creature with art files is loaded through this loader; 0 = the procedural body always. Ships 0. */
export const ART_PARTNERS_V2 = 0;
export function partnersV2On(): boolean { return feel('art.partnersV2', ART_PARTNERS_V2) >= 0.5; }

/** One creature's files. */
export interface CreatureFiles {
  id: string;
  /** LOD0, LOD1, LOD2 (at least LOD0). Any URL Babylon's glTF loader reads, a data URL included. */
  lods: readonly string[];
  /** Clips as separate animation-only files on the same skeleton: the clip's name → its file. */
  clips?: Readonly<Record<string, string>>;
}

export interface LoadOpts {
  /** The LOD to load (clamped to the files given); absent = LOD0 on desktop and TV, the last LOD on a phone. */
  lod?: number;
  tier?: 'desktop' | 'mobile';
  /** The gate's rules (default: a partner's, any one prefix; LOD2's triangle note on the last LOD). */
  rules?: GateRules;
  /** An act → the clip key to play (default ACT_CLIP). */
  actClips?: Partial<Record<Act, string>>;
}

/** The life sim's acts as a partner's eight clips (ART-BRIEF §4). A moving act runs above RUN_MPS. [new, this lane] */
export const ACT_CLIP: Readonly<Record<Act, string>> = {
  wander: 'walk', idle: 'idle', sit: 'idle', toBed: 'walk', sleep: 'sleep', notice: 'notice', greet: 'happy', shy: 'idle', follow: 'walk',
  eat: 'eat', pet: 'pet', fetch: 'run', bring: 'walk', happy: 'happy', refuse: 'notice', train: 'run', toStart: 'walk', race: 'run',
};
export const RUN_MPS = 2.5;

/** The clip key an act plays at a ground speed. Pure. */
export function clipForAct(act: Act, speed = 0, map: Partial<Record<Act, string>> = {}): string {
  const c = map[act] ?? ACT_CLIP[act] ?? 'idle';
  return c === 'walk' && speed > RUN_MPS ? 'run' : c;
}

export interface LoadedCreature {
  id: string;
  /** Place and turn this (the file's own root hangs from it). */
  root: TransformNode;
  lod: number;
  skeleton: Skeleton | null;
  meshes: AbstractMesh[];
  /** Clip key (creatureGate.ts clipKey) → its animation group. */
  clips: Map<string, AnimationGroup>;
  gate: GateResult;
  readonly playing: string | null;
  /** Play a clip by key (a no-op if it is already playing or missing). */
  play(key: string, o?: { loop?: boolean; speed?: number }): void;
  /** Play the clip an act maps to. */
  playAct(act: Act, speed?: number): void;
  dispose(): void;
}

export class CreatureGateError extends Error {
  constructor(readonly id: string, readonly gate: GateResult) { super(`creature ${id}: ${gate.errors.join('; ')}`); }
}

/** The gate's facts from a loaded container (`extraClips` the separate clip files' names). */
export function factsFromContainer(c: AssetContainer, extraClips: readonly string[] = []): CreatureFacts {
  const bones: string[] = [];
  for (const s of c.skeletons) for (const b of s.bones) if (!bones.includes(b.name)) bones.push(b.name);
  const morphs: string[] = [];
  let triangles = 0;
  const mats = new Set<unknown>();
  for (const m of c.meshes) {
    const mtm = m.morphTargetManager;
    if (mtm) for (let i = 0; i < mtm.numTargets; i++) { const n = mtm.getTarget(i).name; if (!morphs.includes(n)) morphs.push(n); }
    triangles += Math.floor((m.getTotalIndices?.() ?? 0) / 3);
    if (m.material) mats.add(m.material);
  }
  return { bones, clips: [...c.animationGroups.map((g) => g.name), ...extraClips], morphs, materials: mats.size, triangles };
}

const load = (scene: Scene, url: string): Promise<AssetContainer> => (url.startsWith('data:')
  ? SceneLoader.LoadAssetContainerAsync(url, '', scene, undefined, '.glb')
  : SceneLoader.LoadAssetContainerAsync('', url, scene));

/**
 * Load one creature (one LOD, its clips), gate it, and add it to the scene under a new root. Throws CreatureGateError when the gate fails
 * (the container is disposed first) and whatever the glTF loader throws on a missing or broken file.
 */
export async function loadCreature(scene: Scene, files: CreatureFiles, o: LoadOpts = {}): Promise<LoadedCreature> {
  if (!files.lods.length) throw new Error(`creature ${files.id}: no files`);
  const last = files.lods.length - 1;
  const lod = Math.max(0, Math.min(last, o.lod ?? (o.tier === 'mobile' ? last : 0)));
  const c = await load(scene, files.lods[lod]);
  const extra = Object.keys(files.clips ?? {});
  const rules = o.rules ?? partnerRules(null, { lod2: lod >= 2 });
  const gate = gateCreature(factsFromContainer(c, extra), rules);
  if (!gate.ok) { c.dispose(); throw new CreatureGateError(files.id, gate); }

  c.addAllToScene();
  const root = new TransformNode(`creature_${files.id}`, scene);
  for (const n of c.rootNodes) n.parent = root;
  const skeleton = c.skeletons[0] ?? null;
  const tag = { felCreature: files.id };
  for (const s of c.skeletons) s.metadata = { ...(s.metadata ?? {}), ...tag };
  for (const m of c.meshes) m.metadata = { ...(m.metadata ?? {}), ...tag, felNoInk: true };

  const clips = new Map<string, AnimationGroup>();
  for (const g of c.animationGroups) { g.stop(); clips.set(Object.entries(gate.clipKeys).find(([, v]) => v === g.name)?.[0] ?? g.name.toLowerCase(), g); }
  // separate clip files: their tracks retargeted onto this skeleton's nodes by name, then the clip file is dropped
  const own: AnimationGroup[] = [];
  const byName = new Map<string, Node>();
  for (const t of c.transformNodes) byName.set(t.name, t);
  for (const [name, url] of Object.entries(files.clips ?? {})) {
    let cc: AssetContainer | null = null;
    try {
      cc = await load(scene, url);
      const g = cc.animationGroups[0];
      if (!g) throw new Error('no animation in the clip file');
      const missing = g.targetedAnimations.map((ta) => (ta.target as Node).name).filter((n) => !byName.has(n));
      if (missing.length) throw new Error(`clip ${name}: nodes not on the skeleton: ${[...new Set(missing)].slice(0, 5).join(', ')}`);
      const r = g.clone(`${files.id}_${name}`, (t: Node) => byName.get(t.name) ?? t);
      r.stop();
      clips.set(name.toLowerCase(), r); own.push(r);
    } catch (e) {
      // a clip that will not load: the creature keeps its other clips (and the act falls back to idle)
      console.warn('[FEL-MODELS] creature clip', files.id, name, e);
    } finally { cc?.dispose(); }
  }

  let playing: string | null = null;
  const self: LoadedCreature = {
    id: files.id, root, lod, skeleton, meshes: c.meshes.slice(), clips, gate,
    get playing() { return playing; },
    play(key, po = {}) {
      if (key === playing) return;
      const g = clips.get(key);
      if (!g) return;
      if (playing) clips.get(playing)?.stop();
      g.start(po.loop ?? true, po.speed ?? 1);
      playing = key;
    },
    playAct(act, speed = 0) {
      const k = clipForAct(act, speed, o.actClips);
      self.play(clips.has(k) ? k : 'idle');
    },
    dispose() { for (const g of own) g.dispose(); c.dispose(); root.dispose(); },
  };
  return self;
}

export type CreatureOr<T> = { kind: 'file'; creature: LoadedCreature } | { kind: 'procedural'; body: T; reason: string };

/**
 * The hook a mode calls for a creature: its files through the loader with art.partnersV2 on, else (the knob at 0, no files, a load that
 * throws, a gate that fails) `procedural()`, which builds today's body. Never throws for a file's sake.
 */
export async function creatureOrProcedural<T>(scene: Scene, files: CreatureFiles | null | undefined, o: LoadOpts, procedural: () => T): Promise<CreatureOr<T>> {
  if (!partnersV2On()) return { kind: 'procedural', body: procedural(), reason: 'art.partnersV2 is 0' };
  if (!files || !files.lods.length) return { kind: 'procedural', body: procedural(), reason: 'no files' };
  try {
    return { kind: 'file', creature: await loadCreature(scene, files, o) };
  } catch (e) {
    console.warn('[FEL-MODELS] creature file: the procedural body instead', files.id, e instanceof CreatureGateError ? e.gate.errors : e);
    return { kind: 'procedural', body: procedural(), reason: e instanceof Error ? e.message : String(e) };
  }
}

// ── the shipped proof: the ride dragon through the loader ───────────────────────────────────────────────────────────────

/** The ride dragon's files and its own gate (a ride, not a partner: its own eight clips and five morphs). Not mounted by any mode. */
export const DRAGON_FILES: CreatureFiles = { id: 'dragon', lods: ['/models/dragon/fel-dragon-p4s5-lod0.glb', '/models/dragon/fel-dragon-p4s5-lod1.glb', '/models/dragon/fel-dragon-p4s5-lod2.glb'] };
export const DRAGON_RULES: GateRules = {
  prefix: 'DR', maxBones: 70,
  clips: ['idle_coil', 'glide_loop', 'surf_loop', 'mount', 'dive', 'launchoff', 'swoop_dunk', 'jumpoff_pass'],
  morphs: ['wing_to_fin', 'tail_fin', 'water_spots', 'corr_tuck_legs', 'corr_wing_fold'],
  maxMaterials: 3, maxTriangles: null,
};
