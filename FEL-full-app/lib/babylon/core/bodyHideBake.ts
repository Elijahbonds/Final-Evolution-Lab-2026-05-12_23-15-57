// bodyHideBake — the body mask, baked into the body file and applied before the first frame (lane/perf-carry, 2026-12-17;
// docs/KIT-FIT-PLAN.md §9.5, "written up, not built"; the owner: "Let's finish everything that's specced").
//
// WHY. A spawn hides the skin under its shown garments (bodyMask.ts) after its first rendered frame, on the CPU. Measured headless
// (scripts/probes/perf-carry/maskTime.ts, the real kit and mask code): the mask itself, computeBodyMask, is ~97 % of that fitting —
// 135–230 ms a kit body and 125–155 ms a rival on this box's unthrottled CPU, against ~5 ms for the waistband fit, the edge flare
// and the rest. A phone pays several times that, once per body, on the frame after the body first draws; and the index buffer it
// rewrites is one of the changes that takes a merged body apart (bodyMerge.ts), so a body that merged before its mask landed
// merged, unmerged and merged again.
//
// WHAT. `scripts/avatar/kit-fit/hide-bake.ts` runs the REAL spawn's kit and mask code headless, in the spawn's own first pose
// (idle_stand, one frame in), for every garment the body file carries (the short once per top it can sit under: the waistband fit
// moves it), and stores each item's hidden body vertices as a bit set in the Body node's glTF extras (`felHide`). Only that JSON
// changes: every buffer byte of the file is the file's own (kit-hide-tests guards it). With `kit.bakedHide` on, applyKit ORs the shown
// items' bit sets and sets the body's indices at once, before the first frame; the after-frame fitting still does the garments'
// cheap work (the waistband fit, the edge flare, the layer gap) and skips computeBodyMask and its index rewrite.
//
// FALLBACK (today's path, unchanged) whenever the bits cannot be trusted: no `felHide` in the file; a shown item without a record;
// a garment or body whose vertices are not the ones the bake measured (each record carries a print of them, checked here); a
// Creator or NPC shape on the body or a garment (a `felShape` morph); code-built clothes (`felClothHide`); a scaled bone. Then the
// runtime mask computes exactly as before.
import type { AbstractMesh, IndicesArray, Mesh } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';

/** kit.bakedHide: 1 = a body whose file carries baked hide bits for every shown garment hides its skin before the first frame and
 *  never runs computeBodyMask for it; 0 = the runtime mask after the first frame for every body, as before. */
export const KIT_BAKED_HIDE = 0;
export const bakedHideOn = (): boolean => feel('kit.bakedHide', KIT_BAKED_HIDE) >= 0.5;

/** The Creator's shape morph (creator/shape/renderShape.SHAPE_TARGET; a test holds the two equal): a body or garment wearing one
 *  is not the shape the bake measured. */
export const SHAPE_MORPH = 'felShape';
/** The format of the Body node's `extras.felHide`. */
export const FEL_HIDE_VERSION = 1;
/** The pose the bake measures in: the spawn's own first loop (CharacterLibrary's baseLoop), one 1/60 s frame in. */
export const FEL_HIDE_POSE = 'idle_stand@1';

export interface FelHideRecord { /** the item's garment print (garmentPrint over its primitives) */ g: string; /** base64 bit set over the body's vertices */ h: string }
export interface FelHideData { v: number; pose: string; verts: number; /** bodyPrint of the file's Body */ body: string; items: Record<string, FelHideRecord> }

const SLOT_RE = /^Kit_(tops|shorts|shoes)_([A-Za-z0-9_-]+)/;
const CLONE_SUFFIX = /_(?:c|pk)\d+(?![A-Za-z0-9])/;
const PRIMITIVE_SUFFIX = /_primitive\d+(?![0-9])/;
/** The (slot, item) of a garment mesh name: kit.kitOf's parse (repeated here so this module imports neither kit nor bodyMask). */
export function hideItemOf(name: string): { slot: 'tops' | 'shorts' | 'shoes'; itemId: string } | null {
  const m = SLOT_RE.exec(name.replace(CLONE_SUFFIX, '').replace(PRIMITIVE_SUFFIX, ''));
  return m ? { slot: m[1] as 'tops' | 'shorts' | 'shoes', itemId: m[2] } : null;
}
const isBody = (name: string): boolean => /^Body(_c\d+)?$/.test(name);

/** The record key of an item: a short is keyed by the top it sits under (`shorts:<id>@<top>`). Pure. */
export function hideKey(slot: string, itemId: string, topId?: string | null): string {
  return slot === 'shorts' ? `shorts:${itemId}@${topId ?? ''}` : `${slot}:${itemId}`;
}

/** FNV-1a over 32-bit words. Pure. */
function fnv(words: Uint32Array, h = 0x811c9dc5): number {
  for (let i = 0; i < words.length; i++) { h ^= words[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
const wordsOf = (a: ArrayLike<number>): Uint32Array => {
  const f = a instanceof Float32Array ? a : Float32Array.from(a as ArrayLike<number>);
  return new Uint32Array(f.buffer, f.byteOffset, f.length);
};
/** A garment mesh's own vertices before any after-frame fitting moved them (the waistband fit and the flare keep them). */
function pristine(m: AbstractMesh): ArrayLike<number> | null {
  const g = m as AbstractMesh & { __felWaist0?: Float32Array; __felFlare0?: Float32Array };
  return g.__felWaist0 ?? g.__felFlare0 ?? (m as Mesh).getVerticesData?.('position') ?? null;
}
/** The print of one item's garment meshes (every primitive, in name order): vertex and index counts and their positions. */
export function garmentPrint(parts: readonly AbstractMesh[]): string | null {
  const sorted = [...parts].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  let h = 0x811c9dc5; const counts: number[] = [];
  for (const m of sorted) {
    const p = pristine(m), ind = (m as Mesh).getIndices?.();
    if (!p || !ind) return null;
    h = fnv(wordsOf(p), h);
    counts.push(p.length / 3, ind.length);
  }
  return `${counts.join('.')}:${h.toString(16)}`;
}
const bodyPrints = new WeakMap<object, string>();
/** The print of a body's skin: its vertex count, its loaded index count and its positions (cached per geometry). */
export function bodyPrint(body: Mesh): string | null {
  const geo = body.geometry as object | null;
  const full = (body.metadata as { felBodyIndices0?: ArrayLike<number> } | null)?.felBodyIndices0 ?? body.getIndices();
  const p = body.getVerticesData('position');
  if (!p || !full) return null;
  const key = geo ?? body;
  let pr = bodyPrints.get(key);
  if (!pr) { pr = `${p.length / 3}.${full.length}:${fnv(wordsOf(p)).toString(16)}`; bodyPrints.set(key, pr); }
  return pr;
}

/** Bits ↔ base64. Pure. */
export function packBits(hidden: ArrayLike<number>): string {
  const b = new Uint8Array(Math.ceil(hidden.length / 8));
  for (let v = 0; v < hidden.length; v++) if (hidden[v]) b[v >> 3] |= 1 << (v & 7);
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return typeof btoa === 'function' ? btoa(s) : Buffer.from(b).toString('base64');
}
export function unpackBits(b64: string, n: number, into: Uint8Array): boolean {
  let bytes: Uint8Array;
  try { bytes = typeof atob === 'function' ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(b64, 'base64')); } catch { return false; }
  if (bytes.length !== Math.ceil(n / 8)) return false;
  for (let v = 0; v < n; v++) if (bytes[v >> 3] & (1 << (v & 7))) into[v] = 1;
  return true;
}

/** The body's indices with every triangle whose three corners are hidden dropped: computeBodyMask's last step. Pure. */
export function keptIndices(full: ArrayLike<number>, hidden: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let t = 0; t + 2 < full.length; t += 3) { const a = full[t], b = full[t + 1], c = full[t + 2]; if (!(hidden[a] && hidden[b] && hidden[c])) out.push(a, b, c); }
  return out;
}

function hasShape(m: AbstractMesh): boolean {
  const mtm = m.morphTargetManager;
  if (!mtm) return false;
  for (let i = 0; i < mtm.numTargets; i++) if (mtm.getTarget(i).name === SHAPE_MORPH) return true;
  return false;
}
function bonesUnscaled(body: Mesh): boolean {
  for (const b of body.skeleton?.bones ?? []) {
    const s = b.getTransformNode()?.scaling ?? b.scaling;
    if (Math.abs(s.x - 1) > 1e-3 || Math.abs(s.y - 1) > 1e-3 || Math.abs(s.z - 1) > 1e-3) return false;
  }
  return true;
}

export interface BakedHide { key: string; hidden: Uint8Array; hiddenBySlot: Record<string, number>; shown: number[] }
type BodyMeta = { gltf?: { extras?: { felHide?: FelHideData } }; felBodyIndices0?: IndicesArray | number[]; felBodyMask?: unknown; felClothHide?: Uint8Array; felBakedHide?: BakedHide };

/**
 * The baked hide for the garments `meshes` show now, or null (the runtime mask must compute): every check of the header. Pure but
 * for reading the meshes. `checkPose` adds the scaled-bone check (the mask runs in a pose; a spawn's proportions land after applyKit).
 */
export function bakedHideFor(body: Mesh, meshes: readonly AbstractMesh[], checkPose = false): BakedHide | null {
  const md = (body.metadata ?? null) as BodyMeta | null;
  const data = md?.gltf?.extras?.felHide;
  if (!data || data.v !== FEL_HIDE_VERSION || md?.felClothHide) return null;
  const n = body.getTotalVertices();
  if (n !== data.verts || bodyPrint(body) !== data.body || hasShape(body)) return null;
  if (checkPose && !bonesUnscaled(body)) return null;
  const bySlot = new Map<string, Map<string, AbstractMesh[]>>();
  for (const m of meshes) {
    if (m.isDisposed() || !m.isVisible) continue;
    const it = hideItemOf(m.name); if (!it || (m as Mesh).getTotalVertices?.() === 0) continue;
    if (hasShape(m)) return null;
    const items = bySlot.get(it.slot) ?? bySlot.set(it.slot, new Map()).get(it.slot)!;
    (items.get(it.itemId) ?? items.set(it.itemId, []).get(it.itemId)!).push(m);
  }
  // one shown item per slot, every slot shown (a hidden top changes the short's fit; a slot the Creator's clothes took has clothHide)
  if (bySlot.size !== 3 || [...bySlot.values()].some((s) => s.size !== 1)) return null;
  const topId = [...bySlot.get('tops')!.keys()][0];
  const hidden = new Uint8Array(n); const hiddenBySlot: Record<string, number> = {}; const keys: string[] = []; const shown: number[] = [];
  for (const slot of ['tops', 'shorts', 'shoes'] as const) {
    const [itemId, parts] = [...bySlot.get(slot)!][0];
    const key = hideKey(slot, itemId, topId);
    const rec = data.items[key];
    if (!rec || garmentPrint(parts) !== rec.g) return null;
    const own = new Uint8Array(n);
    if (!unpackBits(rec.h, n, own)) return null;
    let c = 0; for (let v = 0; v < n; v++) if (own[v] && !hidden[v]) { hidden[v] = 1; c++; }
    hiddenBySlot[slot] = c; keys.push(key); for (const p of parts) shown.push(p.uniqueId);
  }
  return { key: keys.join('|'), hidden, hiddenBySlot, shown: shown.sort((a, b) => a - b) };
}

/**
 * applyKit's step (kit.bakedHide): the baked hide for the shown garments goes on the body's indices NOW, before the first frame.
 * Returns whether it did. Off, or anything the bake cannot vouch for: nothing changes here (a body baked by an earlier apply keeps
 * its indices until the runtime mask, scheduled as always, computes the new ones after the next frame, as today).
 */
export function applyBakedHide(meshes: readonly AbstractMesh[]): boolean {
  if (!bakedHideOn()) return false;
  const body = meshes.find((m) => isBody(m.name) && !!(m as Mesh).skeleton) as Mesh | undefined;
  if (!body) return false;
  const all = withChildren(body, meshes);
  const baked = bakedHideFor(body, all);
  const md = (body.metadata ?? {}) as BodyMeta;
  if (!baked) { if (md.felBakedHide) { const { felBakedHide: _drop, ...rest } = md; body.metadata = rest; } return false; }
  if (md.felBakedHide?.key === baked.key) return true;   // already on (the spawn's apply, then the identity's with the same garments)
  const full = md.felBodyIndices0 ?? (body.getIndices() ? Array.from(body.getIndices()!) : null);
  if (!full) return false;
  const indices = keptIndices(full, baked.hidden);
  if (!md.felBodyMask) body.makeGeometryUnique();   // this body only (bodyMask does the same on its first mask)
  body.setIndices(indices, null, false);
  body.metadata = { ...md, felBodyIndices0: md.felBodyIndices0 ?? full, felBakedHide: baked,
    felBodyMask: { hidden: baked.hidden, hiddenBySlot: baked.hiddenBySlot, trisBefore: Math.floor(full.length / 3), trisAfter: indices.length / 3, baked: true } };
  return true;
}

/** bodyMask's question at its mask step: is the baked hide on this body still the one for what it shows (same key, same meshes,
 *  still unshaped and unscaled)? The result to use in place of computeBodyMask, or null to compute. */
export function bakedHideStill(body: Mesh, meshes: readonly AbstractMesh[]): BakedHide | null {
  const on = ((body.metadata ?? null) as BodyMeta | null)?.felBakedHide;
  if (!on || !bakedHideOn()) return null;
  const now = bakedHideFor(body, meshes, true);
  if (!now || now.key !== on.key || now.shown.length !== on.shown.length || now.shown.some((id, i) => id !== on.shown[i])) return null;
  return on;
}

function withChildren(body: Mesh, meshes: readonly AbstractMesh[]): AbstractMesh[] {
  const parent = body.parent as { getChildMeshes?: (direct: boolean) => AbstractMesh[] } | null;
  if (!parent?.getChildMeshes) return [...meshes];
  const out = [...meshes]; const seen = new Set(meshes);
  for (const m of parent.getChildMeshes(true)) if (!seen.has(m)) { seen.add(m); out.push(m); }
  return out;
}
