// clothArms — a raised arm takes its sleeve with it (lane/cloth-bar, 2026-12-29; `art.clothArms`, 0 as shipped: as before).
//
// WHY. A shirt hangs on the bones, and bones alone cannot say what a T-shirt's sleeve does when the arm goes up: with both arms overhead it stood out like a wing, 10 to 16 cm off
// the cloth simulation. The simulation knows the right shape. scripts/avatar/tailor/arms.py keeps how that shape differs from what the bones give, one offset a point, and this
// file blends it in as each arm rises, left and right apart. An arm that hangs changes nothing.
//
// HOW. Two of the engine's own morph targets on the shirt, so the shadow, the outline and a merged body (bodyMerge.ts) all draw the same shape. The offsets are one small file a body
// (fel-kit-<who>.arms.bin, 40 kB on a phone, 125 kB on a computer), fetched only with the switch on. A far opponent on a phone, who changes to a far body's triangles, is left alone.
import { MorphTarget, MorphTargetManager, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Mesh, Nullable, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { findBone } from '../anim/boneLookup';
import { sceneModeId } from '../scene/lookPolicy';
import { unitsPerMetre } from './clothSway';

/** art.clothArms: 1 = a raised arm draws its sleeve in; 0 = as before (shipped: off until the owner has seen it). */
export const CLOTH_ARMS = 0;
/** The only mode it may show in, whatever the switch says: 1v1. */
export const ARM_MODES: ReadonlySet<string> = new Set(['onevone']);
export const clothArmsOn = (modeId: string | null | undefined): boolean => !!modeId && ARM_MODES.has(modeId) && feel('art.clothArms', CLOTH_ARMS) >= 0.5;
export type ArmCloth = 'jersey' | 'tee' | 'gi';
/** Degrees between the arm and the trunk over which the shape comes in: none of it, all of it. arms.py's REACH holds the same numbers, and measured them against the simulation. */
export const ARM_REACH: Readonly<Record<ArmCloth, readonly [number, number]>> = { jersey: [70, 150], tee: [35, 115], gi: [35, 115] };
/** Pure: how much of the raised shape an arm at this angle shows (0 to 1, eased). */
export function armShare(cloth: ArmCloth, degrees: number): number { const [a, b] = ARM_REACH[cloth], t = Math.min(1, Math.max(0, (degrees - a) / (b - a))); return t * t * (3 - 2 * t); }

export interface ArmShape { cloth: ArmCloth; n: number; offset: Float32Array; normal: Float32Array; side: Float32Array }
/** Pure: read an arms file. Throws on anything that is not one. */
export function parseArms(buf: ArrayBuffer): ArmShape[] {
  const dv = new DataView(buf); if (buf.byteLength < 8 || dv.getUint32(0, true) !== 0x414c4546) throw new Error('not an arms file');
  const hl = dv.getUint32(4, true), base = 8 + hl, head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))) as { cloth: ArmCloth; n: number; at: number; scale: number }[];
  return head.map(({ cloth, n, at, scale }) => {
    if (base + at + n * 10 > buf.byteLength) throw new Error('cut short');
    const offset = new Float32Array(n * 3), normal = new Float32Array(n * 3), side = new Float32Array(n); let o = base + at;
    for (let i = 0; i < n * 3; i++, o += 2) offset[i] = dv.getInt16(o, true) * scale;
    for (let i = 0; i < n * 3; i++, o++) normal[i] = dv.getInt8(o) / 63;
    for (let i = 0; i < n; i++, o++) side[i] = dv.getUint8(o) / 255;
    return { cloth, n, offset, normal, side };
  });
}
/** Pure: the shapes that may be a shirt's, the likeliest first: the same cloth, and as many points or fewer (the game parks some copies at the end, jerseyDecals.printSafe: a sixth more on a phone's jersey). armTargets says which one it is. */
export function shapesFor(all: readonly ArmShape[], cloth: string, points: number): ArmShape[] { return all.filter((s) => s.cloth === cloth && s.n <= points && points <= s.n * 1.5).sort((a, b) => b.n - a.n); }
/** Pure: the two targets' whole positions and normals; `unit`: how many of the shirt's own units make a metre (every body file has another scale). Points past the shape's own are copies of earlier ones and move with the one they lie on. Null when one lies on none: another shirt. */
export function armTargets(s: ArmShape, P: ArrayLike<number>, N: ArrayLike<number>, unit = 1): { left: { p: Float32Array; n: Float32Array }; right: { p: Float32Array; n: Float32Array } } | null {
  const count = P.length / 3, key = (i: number) => `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`, at = new Map<string, number>();
  if (count > s.n) for (let i = 0; i < s.n; i++) at.set(key(i), i);
  const make = () => ({ p: Float32Array.from(P), n: Float32Array.from(N) }), left = make(), right = make();
  for (let i = 0; i < count; i++) {
    const q = i < s.n ? i : at.get(key(i)); if (q === undefined) return null;
    for (let c = 0; c < 3; c++) { const w = s.side[q], d = s.offset[q * 3 + c] * unit, e = s.normal[q * 3 + c]; left.p[i * 3 + c] += d * w; right.p[i * 3 + c] += d * (1 - w); left.n[i * 3 + c] += e * w; right.n[i * 3 + c] += e * (1 - w); }
  }
  return { left, right };
}

const files = new Map<string, Promise<ArmShape[]>>();
const get = (url: string): Promise<ArmShape[]> => {
  let p = files.get(url);
  if (!p) { p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)))).then(parseArms); files.set(url, p); p.catch(() => files.delete(url)); }
  return p;
};
/** Pure: the files that may hold a shirt's shape. The two bodies' shirts never have the same number of points, so the count alone says whose it is. */
export const armFiles = (points: number, cloth: ArmCloth = 'tee'): string[] => ['male', 'female'].map((w) => `/models/kits/sets/fel-kit-${w}${cloth === 'gi' ? '.gi' : ''}.arms${points < 2000 ? '.mobile' : ''}.bin`);

const NAMES = { hips: 'Hips', chest: 'Spine2', armL: 'LeftArm', elbowL: 'LeftForeArm', armR: 'RightArm', elbowR: 'RightForeArm' } as const;
type V3 = { x: number; y: number; z: number };
/** Pure: the angle between an arm and the trunk's way down, in degrees: hanging near 0, straight up 180. */
export function armAngle(shoulder: V3, elbow: V3, chest: V3, hips: V3): number {
  const ax = elbow.x - shoulder.x, ay = elbow.y - shoulder.y, az = elbow.z - shoulder.z, bx = hips.x - chest.x, by = hips.y - chest.y, bz = hips.z - chest.z;
  return Math.acos(Math.min(1, Math.max(-1, (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz) || 1)))) * 180 / Math.PI;
}
const clothOf = (m: AbstractMesh): string | undefined => { const t = (m.metadata as { felTailored?: { cloth?: string; gi?: boolean } } | null | undefined)?.felTailored; return t?.gi ? 'gi' : t?.cloth; };

export interface ClothArmsHandle { readonly dressed: number; dispose(): void }
/** Mount it on one spawned body. A gi always has it: it has a switch of its own (art.clothGi). Null with the switch off, on a body without the tailor's shirt, or without the joints. */
export function mountClothArms(scene: Scene, skeleton: Skeleton, meshes: readonly AbstractMesh[]): ClothArmsHandle | null {
  const on = clothArmsOn(sceneModeId(scene));
  const tops = meshes.filter((m) => { const c = clothOf(m); return (c === 'gi' || (on && (c === 'jersey' || c === 'tee'))) && !!m.skeleton; }) as Mesh[];
  if (!tops.length) return null;
  const j = Object.fromEntries(Object.entries(NAMES).map(([k, b]) => [k, findBone(skeleton, b)?.getTransformNode() ?? null])) as Record<keyof typeof NAMES, TransformNode | null>;
  if (Object.values(j).some((n) => !n)) return null;
  const worn: { m: Mesh; cloth: ArmCloth; points: number; man: MorphTargetManager; own: boolean; L: MorphTarget; R: MorphTarget }[] = [], asked = new Set<Mesh>(); let gone = false;
  const dress = async (m: Mesh): Promise<void> => {
    const points = m.getTotalVertices(), cloth = clothOf(m) as ArmCloth, sets = (await Promise.all(armFiles(points, cloth).map((u) => get(u).catch(() => [] as ArmShape[])))).flat(), fit = shapesFor(sets, cloth, points);
    if (gone || !fit.length || m.isDisposed() || m.getTotalVertices() !== points) return;
    const read = (k: string) => m.getVerticesData(k), P = read(VertexBuffer.PositionKind), N = read(VertexBuffer.NormalKind), uv = read(VertexBuffer.UVKind), idx = m.getIndices(), side = (m.metadata as { felTailored: { side: number } }).felTailored.side;
    const unit = P && uv && idx ? unitsPerMetre(P, uv, idx, side) : 0, t = P && N && unit > 0 ? fit.reduce<ReturnType<typeof armTargets>>((had, s) => had ?? armTargets(s, P, N, unit), null) : null; if (!t) return;
    // the shirt may carry the shape of its wearer already (renderShape.ts, one target): the two add up
    const own = !m.morphTargetManager, man = m.morphTargetManager ?? new MorphTargetManager(scene), [L, R] = ([['felArmL', t.left], ['felArmR', t.right]] as const).map(([name, q]) => { const T = new MorphTarget(name, 0, scene); T.setPositions(q.p); T.setNormals(q.n); return T; });
    man.addTarget(L); man.addTarget(R); man.numMaxInfluencers = Math.max(3, man.numTargets);   // one shader for every pose
    if (own) m.morphTargetManager = man; worn.push({ m, cloth, points, man, own, L, R });
  };
  const undress = (i: number): void => {
    const { m, man, own, L, R } = worn[i]; worn.splice(i, 1);
    if (m.isDisposed()) return;
    if (m.morphTargetManager !== man) { asked.delete(m); return; }   // whoever made the other one let go of it: ask again
    man.removeTarget(L); man.removeTarget(R); if (own && !man.numTargets) { m.morphTargetManager = null; man.dispose(); }
  };
  // a shirt that is not worn costs nothing until it is
  const look = (): void => { for (const m of tops) if (!asked.has(m) && !m.isDisposed() && m.isVisible && m.isEnabled()) { asked.add(m); void dress(m); } };
  look(); let k = 0;
  const obs: Nullable<Observer<Scene>> = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {   // the pose of this frame is final here, and bodyMerge.ts, mounted later, carries the amounts on
    if (++k % 10 === 0) look();
    if (!worn.length) return;
    const at = (n: TransformNode | null): V3 => n!.getAbsolutePosition(), chest = at(j.chest), hips = at(j.hips), L = armAngle(at(j.armL), at(j.elbowL), chest, hips), R = armAngle(at(j.armR), at(j.elbowR), chest, hips);
    for (let i = worn.length - 1; i >= 0; i--) {
      const { m, cloth, points, man, L: tl, R: tr } = worn[i];
      if (m.isDisposed() || m.morphTargetManager !== man || m.getTotalVertices() !== points) { undress(i); continue; }   // gone, or changed into another shirt
      for (const [t, deg] of [[tl, L], [tr, R]] as const) { const w = armShare(cloth, deg); if (Math.abs(t.influence - w) > 0.002 || (w === 0 && t.influence !== 0)) t.influence = w; }
    }
  });
  return { get dressed() { return worn.length; }, dispose() { gone = true; scene.onBeforeActiveMeshesEvaluationObservable.remove(obs); while (worn.length) undress(worn.length - 1); } };
}
