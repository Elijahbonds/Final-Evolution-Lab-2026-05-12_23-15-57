/**
 * THE CREATURE GATE 0 (lane/models-k, models pass phase 9; docs/MODELS-PASS-AUDIT.md §5 phase 9, ART-BRIEF §0 and §4). The people's
 * Gate 0 checks a body's rig before a mode trusts it (one 22-bone spec); this is the same idea for a creature file from the art agent:
 *
 *   one prefix     every bone named `<PREFIX>_…`, all the same prefix (the ride dragon's `DR_` is the precedent; a creature's is its id)
 *   ≤ 70 bones     (the art brief's ceiling)
 *   the clips      a partner's eight: idle walk run eat sleep happy pet notice (a file's clip is named by its group, prefix and case
 *                  aside: `<prefix>_Walk` is `walk`; a clip given as a separate file is named by the caller)
 *   the morphs     a partner's five faces: blink happy eat sad surprised
 *
 * and, as notes that do not fail it (the art brief's budgets, for the owner's eye): at most 3 materials, LOD2 at most 2,000 triangles.
 * A file that fails never reaches a mode: the loader (creatureLoader.ts) falls back to the procedural body.
 *
 * Pure: no Babylon. The facts come from a loaded Babylon container (creatureLoader.ts factsFromContainer) or straight from a glTF's JSON
 * (factsFromGltf here, for the headless tests and the art inbox's check).
 */

/** What the gate reads from a creature file. */
export interface CreatureFacts {
  /** The skinned joints' names (every skin's, in order, de-duplicated). */
  bones: string[];
  /** The animation groups' (clips') names as in the file, plus any clip files' names the caller gives. */
  clips: string[];
  /** The morph target names (every mesh's, de-duplicated). */
  morphs: string[];
  materials: number;
  triangles: number;
}

export interface GateRules {
  /** The prefix every bone must carry (without the underscore); null = whatever one prefix the file uses. */
  prefix: string | null;
  maxBones: number;
  /** The clip keys required (prefix-stripped, lower case). */
  clips: readonly string[];
  morphs: readonly string[];
  /** Notes only (never fail the gate). */
  maxMaterials: number;
  maxTriangles: number | null;
}

/** A partner's eight clips (ART-BRIEF §4; audit §5 phase 9). */
export const PARTNER_CLIPS = ['idle', 'walk', 'run', 'eat', 'sleep', 'happy', 'pet', 'notice'] as const;
/** A partner's five faces (ART-BRIEF §4; the same names the procedural face poses, lib/sanctuary/face.ts). */
export const PARTNER_MORPHS = ['blink', 'happy', 'eat', 'sad', 'surprised'] as const;
export const MAX_CREATURE_BONES = 70;

/** The partner's gate (a species' file). `prefix` its id's (e.g. `cinderpup`), or null to accept the file's one prefix. */
export function partnerRules(prefix: string | null = null, o: { lod2?: boolean } = {}): GateRules {
  return { prefix, maxBones: MAX_CREATURE_BONES, clips: PARTNER_CLIPS, morphs: PARTNER_MORPHS, maxMaterials: 3, maxTriangles: o.lod2 ? 2000 : null };
}

export interface GateResult {
  ok: boolean;
  /** The one prefix the bones share (null if they do not share one). */
  prefix: string | null;
  bones: number;
  /** Clip key (prefix-stripped, lower case) → the name in the file. */
  clipKeys: Record<string, string>;
  /** Why it failed (empty when ok). */
  errors: string[];
  /** Budget notes (do not fail it). */
  notes: string[];
}

/** A clip's key: its name without the bones' prefix, in lower case (`DR_Idle_Coil` → `idle_coil`, `pup_Walk` → `walk`). Pure. */
export function clipKey(name: string, prefix: string | null): string {
  let n = name.trim();
  if (prefix && n.toLowerCase().startsWith(`${prefix.toLowerCase()}_`)) n = n.slice(prefix.length + 1);
  return n.toLowerCase();
}

/** The prefix a bone name carries (`DR_WingUpper_L` → `DR`), or null without an underscore. */
export function prefixOf(bone: string): string | null {
  const i = bone.indexOf('_');
  return i > 0 ? bone.slice(0, i) : null;
}

/** Gate a creature file's facts. Pure. */
export function gateCreature(f: CreatureFacts, r: GateRules): GateResult {
  const errors: string[] = [], notes: string[] = [];
  const prefixes = new Set(f.bones.map(prefixOf));
  const one = prefixes.size === 1 ? [...prefixes][0] : null;
  if (!f.bones.length) errors.push('no skinned bones (a creature file has its own skeleton)');
  else if (prefixes.has(null)) errors.push(`bones without a prefix: ${f.bones.filter((b) => !prefixOf(b)).slice(0, 5).join(', ')}`);
  else if (!one) errors.push(`more than one bone prefix: ${[...prefixes].join(', ')}`);
  else if (r.prefix && one !== r.prefix) errors.push(`bone prefix ${one}_, wanted ${r.prefix}_`);
  if (f.bones.length > r.maxBones) errors.push(`${f.bones.length} bones, at most ${r.maxBones}`);
  const prefix = one;
  const clipKeys: Record<string, string> = {};
  for (const c of f.clips) { const k = clipKey(c, prefix); if (!(k in clipKeys)) clipKeys[k] = c; }
  const missingClips = r.clips.filter((c) => !(c in clipKeys));
  if (missingClips.length) errors.push(`missing clips: ${missingClips.join(', ')}`);
  const morphs = new Set(f.morphs.map((m) => m.toLowerCase()));
  const missingMorphs = r.morphs.filter((m) => !morphs.has(m.toLowerCase()));
  if (missingMorphs.length) errors.push(`missing morphs: ${missingMorphs.join(', ')}`);
  if (f.materials > r.maxMaterials) notes.push(`${f.materials} materials (the brief asks at most ${r.maxMaterials})`);
  if (r.maxTriangles != null && f.triangles > r.maxTriangles) notes.push(`${f.triangles} triangles (the brief asks at most ${r.maxTriangles} at this LOD)`);
  return { ok: errors.length === 0, prefix, bones: f.bones.length, clipKeys, errors, notes };
}

// ── facts from a glTF's JSON (headless) ───────────────────────────────────────────────────────────────────────────────────

/** The few members of a glTF 2.0 document the gate reads. */
export interface GltfJson {
  nodes?: { name?: string }[];
  skins?: { joints: number[] }[];
  animations?: { name?: string }[];
  meshes?: { extras?: { targetNames?: string[] }; primitives: { indices?: number; targets?: unknown[]; attributes: Record<string, number> }[] }[];
  materials?: unknown[];
  accessors?: { count: number }[];
}

/** A .glb's JSON chunk. Pure (takes the bytes). */
export function glbJson(bytes: Uint8Array): GltfJson {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a .glb (no glTF magic)');
  const len = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('a .glb whose first chunk is not JSON');
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))) as GltfJson;
}

/** The gate's facts from a glTF's JSON (`extraClips` the names of clip files given beside it). Pure. */
export function factsFromGltf(j: GltfJson, extraClips: readonly string[] = []): CreatureFacts {
  const bones: string[] = [];
  for (const s of j.skins ?? []) for (const i of s.joints) { const n = j.nodes?.[i]?.name ?? `node${i}`; if (!bones.includes(n)) bones.push(n); }
  const morphs: string[] = [];
  let triangles = 0;
  for (const m of j.meshes ?? []) {
    for (const t of m.extras?.targetNames ?? []) if (!morphs.includes(t)) morphs.push(t);
    for (const p of m.primitives) {
      const a = p.indices != null ? j.accessors?.[p.indices] : j.accessors?.[p.attributes.POSITION];
      triangles += Math.floor((a?.count ?? 0) / 3);
    }
  }
  const clips = [...(j.animations ?? []).map((a, i) => a.name ?? `clip${i}`), ...extraClips];
  return { bones, clips, morphs, materials: j.materials?.length ?? 0, triangles };
}
