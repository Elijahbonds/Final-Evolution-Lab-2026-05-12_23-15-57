// cleanClips — the clips cleaned in Blender, in place of the ones they were made from (lane/motion-bar, 2026-12-24).
//
// Owner, 2026-12-24: "Clean up any sloppy movement with blender" and "Create transitions or anything else needed". scripts/anim/clean reads
// every clip a mode plays off the real body, cleans it inside Blender (docs/CLEAN-CLIPS.md) and writes one file a suite to
// public/models/clips/clean. A cleaned clip has the SAME name, length and loop as the one it replaces, so no timing in the game can change.
//
// AT 0 NOTHING HERE RUNS and no file is asked for. At 1 a body waits for its mode's files before it builds its clips (a missing file only
// means the clips stay as they are), and every clip that has a cleaned version is swapped as it is registered. The Physics Arena is frozen:
// its modes never ask.
//
// ON ANY BODY. The file holds each bone's own turn on the two player bodies, which share one rest pose. On a body with other proportions
// (the rivals') each limb is first brought from its own rest line to the player's, the hips move in leg lengths, and each leg is closed
// onto where the player's foot is, so a foot that is down on one body is down on all of them.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { bindFrame } from './bindFrame';
import { buildQuatClip, type QuatKeys } from './restPose';
import { turnBetween } from './captureClip';
import { isVersion } from './moveVersions';
import { courtGame, scopeForScene, suiteOfClip } from './clipScope';
import { feel } from '../../feel-panel/feel';

/** Clips cleaned in Blender: as before (0) / the cleaned ones (1). Knob `anim.cleanClipsOn`. Read when a body spawns. */
export const CLEAN_CLIPS_ON = 0;
export const cleanClipsOn = (): boolean => feel('anim.cleanClipsOn', CLEAN_CLIPS_ON) >= 0.5;
/**
 * lane/motion-3v3-2: THE ARM THAT DOES NOT SHOOT WAS WRUNG ROUND. In both hook shots the elbow of the shielding arm went a full circle round the arm (the upper arm
 * turned 179 degrees against the chest half way through; the post-up held 141, the slip after an ankle breaker 152). No shoulder does that and no sleeve follows it.
 * Mended in Blender (scripts/anim/clean/clean.py --shoulder): the elbow stays under and behind the arm, 94 degrees at most; the hands, every other bone and the
 * timing are the clip's own. A file of its own (`shoulder.json`), knob `anim.shoulderClipsOn`, 1v1 and 3v3 only. It wins over the cleaned version of the same clip.
 */
export const SHOULDER_CLIPS_ON = 1;   // the owner, "Yes to the picks", 2026-12-29
export const SHOULDER_PACK = 'shoulder';
export const shoulderClips = (scene: Scene): boolean => feel('anim.shoulderClipsOn', SHOULDER_CLIPS_ON) >= 0.5 && courtGame(scene);
/**
 * lane/motion-3v3-3: A HAND ASKED FOR A SPOT IT CANNOT REACH. In the hang and the spin layup the free hand was held to a ball 5 to 20 cm out of its reach: the elbow
 * locked, the upper arm went across through the chest, and in the spin both hands went behind the back. The drop step began with the free arm folded behind the hip.
 * Drawn again in Blender (scripts/anim/clean/clean.py --arms): the free arm bent in front of the chest, by the ball where it reaches it; in the spin the ball is tucked
 * in front of the chest until the same release. Length, release, landing, body and legs are the clip's own. `arms.json`, knob `anim.armClipsOn`, 1v1 and 3v3 only.
 */
export const ARM_CLIPS_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const ARM_PACK = 'arms';
export const armClips = (scene: Scene): boolean => feel('anim.armClipsOn', ARM_CLIPS_ON) >= 0.5 && courtGame(scene);
/** Does this scene swap any clip as its bodies are built? */
export const swapsClips = (scene: Scene): boolean => cleanClipsOn() || shoulderClips(scene) || armClips(scene);
/** The files' folder. */
export const CLEAN_DIR = '/models/clips/clean';
export const CLEAN_FPS = 60;

export interface CleanRest { bones: string[]; parent: number[]; q: number[][]; p: number[][] }
export interface CleanClip {
  /** Length (s), frames at 60 a second, does it loop. */
  sec: number; n: number; loop: boolean;
  /** The hips off their rest place: the frames that carry a key, and x, y, z of each in tenths of a millimetre. */
  hips: [number[], number[]];
  /** Per bone: the frames that carry a key, and each key's x, y, z times 32767 (w is what is left, and never negative). */
  keys: Record<string, [number[], number[]]>;
}
export interface CleanPack { rest: CleanRest; clips: Record<string, CleanClip> }

const packs = new Map<string, CleanPack | null>();   // null: asked for, not there
const asking = new Map<string, Promise<void>>();
/** Hand a pack in (tests and the previewer read it from disk). */
export function setCleanPack(suite: string, pack: CleanPack | null): void { packs.set(suite, pack); }
const load = (suite: string): Promise<void> => {
  if (packs.has(suite)) return Promise.resolve();
  let p = asking.get(suite);
  if (!p) { p = fetch(`${CLEAN_DIR}/${suite}.json`).then(async (r) => { packs.set(suite, r.ok ? await r.json() as CleanPack : null); }).catch(() => { packs.set(suite, null); }).finally(() => { asking.delete(suite); }); asking.set(suite, p); }
  return p;
};
/** The suites a mode's bodies draw on, or [] where the clips stay as they are (the knob off, the Physics Arena, a scene with no mode). */
export function cleanSuites(scene: Scene): string[] {
  if (!cleanClipsOn()) return [];
  const s = scopeForScene(scene); if (!s || s.modeId.startsWith('physics_arena')) return [];
  return [...new Set(['core', ...s.suites, ...s.borrow.map((b) => suiteOfClip(b))])].map(String).filter((x) => x !== 'exercise');
}
/** ONE EXERCISE'S cleaned clip, for the demo screen: await this before `buildAuthoredClip` (which cannot wait) and the clip comes in cleaned.
 *  Off, or for an exercise with no cleaned version, it does nothing. A file each, about 12 KB, because the screen shows one at a time. */
export async function readyCleanDemo(name: string): Promise<void> {
  if (!cleanClipsOn() || !name.startsWith('ex_')) return;
  let list = demoList; if (!list) { list = demoList = fetch(`${CLEAN_DIR}/exercise/index.json`).then((r) => (r.ok ? r.json() as Promise<string[]> : [])).then((l) => new Set(l)).catch(() => new Set<string>()); }
  if ((await list).has(name)) await load(`exercise/${name}`);
}
let demoList: Promise<Set<string>> | null = null;

/** A clip's name in the files: the owner's own capture of a move is kept beside the clip it stands in for. */
export const cleanKey = (g: AnimationGroup): string => ((g.metadata as { own?: boolean } | null)?.own ? `${g.name}@own` : g.name);
/** Load what this scene's bodies need and return the swap for its clips, or null when there is nothing to swap. `more` is told of every
 *  further version of a move the files hold ("<clip>~2", "<clip>~3": moveVersions.ts), each built only when it is asked for. */
export async function cleanerFor(scene: Scene, sk: Skeleton, more?: (move: string, make: () => AnimationGroup | null) => void): Promise<((g: AnimationGroup) => AnimationGroup) | null> {
  const suites = [...(shoulderClips(scene) ? [SHOULDER_PACK] : []), ...(armClips(scene) ? [ARM_PACK] : []), ...cleanSuites(scene)]; if (!suites.length) return null;
  await Promise.all(suites.map(load));
  const have = suites.map((s) => packs.get(s)).filter((p): p is CleanPack => !!p);
  const told = new Set<string>(), tellMore = (g: AnimationGroup, p: CleanPack, key: string): void => {
    if (!more || told.has(key) || !p.clips[`${key}~2`]) return; told.add(key);
    for (let i = 2; p.clips[`${key}~${i}`]; i++) { const fps = g.targetedAnimations[0]?.animation.framePerSecond, c = { ...p.clips[`${key}~${i}`], ...(fps ? { sec: (g.to - g.from) / fps } : {}) }, name = g.name; more(name, () => buildCleanClip(scene, sk, name, c, p.rest)); }
  };
  return (g) => { if ((g.metadata as { felLeftTwinOf?: string } | null)?.felLeftTwinOf) return g;   // a left-handed twin is a mirror of a clip that was already swapped
    const key = cleanKey(g), demo = packs.get(`exercise/${key}`); for (const p of demo ? [demo] : have) { const c = p.clips[key]; const next = c ? swapClip(scene, sk, g, c, p.rest) : g; if (!isVersion(key)) tellMore(next, p, key); if (c) return next; } return g; };
}

/** `g` replaced by its cleaned version on this body; `g` itself when the body cannot carry it. */
export function swapClip(scene: Scene, sk: Skeleton, g: AnimationGroup, c: CleanClip, rest: CleanRest): AnimationGroup {
  const own = g.targetedAnimations[0] ? (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond : c.sec;   // (a few clips are longer on a longer legged body: the length is this body's)
  const next = buildCleanClip(scene, sk, g.name, own > 0 && own !== c.sec ? { ...c, sec: own } : c, rest); if (!next) return g;
  g.dispose(); return next;
}

const S = 32767;
const keyAt = (v: number[], i: number): Quaternion => { const x = v[i * 3] / S, y = v[i * 3 + 1] / S, z = v[i * 3 + 2] / S; return new Quaternion(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))); };
/** A bone's turn at frame `f`. */
function turnAt(k: [number[], number[]], f: number): Quaternion {
  const [fr, v] = k; let i = 0; while (i < fr.length - 1 && fr[i + 1] <= f) i++;
  if (i === fr.length - 1 || fr[i] >= f) return keyAt(v, i);
  return Quaternion.Slerp(keyAt(v, i), keyAt(v, i + 1), (f - fr[i]) / (fr[i + 1] - fr[i]));
}
/** The hips' place at frame `f`, off their rest place, in metres. */
function hipsAt(c: CleanClip, f: number): Vector3 {
  const [fr, v] = c.hips; let i = 0; while (i < fr.length - 1 && fr[i + 1] <= f) i++;
  const at = (k: number) => new Vector3(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]).scaleInPlace(1e-4);
  return i === fr.length - 1 || fr[i] >= f ? at(i) : Vector3.Lerp(at(i), at(i + 1), (f - fr[i]) / (fr[i + 1] - fr[i]));
}
const LIMB: Readonly<Record<string, string>> = {
  LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot',
};
const vec = (p: number[]): Vector3 => new Vector3(p[0], p[1], p[2]), quat = (q: number[]): Quaternion => new Quaternion(q[0], q[1], q[2], q[3]);
const turned = (q: Quaternion, v: Vector3): Vector3 => v.applyRotationQuaternion(q);

/** Build a cleaned clip on this body. Null on a rig without the bones. */
export function buildCleanClip(scene: Scene, sk: Skeleton, name: string, c: CleanClip, rest: CleanRest): AnimationGroup | null {
  const bf = bindFrame(sk), node = new Map<string, TransformNode>();
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) node.set(b.name.replace(/^mixamorig:?/, ''), n); }
  if (rest.bones.some((b) => !node.has(b))) return null;
  const own = rest.bones.map((b) => bf.bind.get(node.get(b)!)!), sec = (f: number): number => (f / (c.n - 1)) * c.sec;
  const same = rest.bones.every((_, i) => Math.abs(Quaternion.Dot(own[i].q, quat(rest.q[i]))) > 0.99995 && Vector3.Distance(own[i].p, vec(rest.p[i])) < 0.002);
  let keys: QuatKeys = {}; const hips: [number, Vector3][] = [];
  if (same) {
    for (const [b, k] of Object.entries(c.keys)) { let last: Quaternion | null = null; keys[b] = k[0].map((f, i) => { const q = keyAt(k[1], i); if (last && Quaternion.Dot(last, q) < 0) q.scaleInPlace(-1); last = q; return [sec(f), q] as [number, Quaternion]; }); }
    for (const f of c.hips[0]) hips.push([sec(f), own[0].p.add(hipsAt(c, f))]);
  } else keys = fitted(c, rest, own, bf.parentRot.get(node.get(rest.bones[0])!)!, sec, hips);
  const g = buildQuatClip(scene, sk, name, c.sec, keys, [[0, 0], [c.sec, 0]]);
  const pos = g?.targetedAnimations.find((t) => t.animation.targetProperty === 'position')?.animation;
  pos?.setKeys(hips.map(([t, v]) => ({ frame: t * pos.framePerSecond, value: v })));
  return g;
}

/** The clip on a body with other proportions, a key every other frame. */
function fitted(c: CleanClip, rest: CleanRest, own: { p: Vector3; q: Quaternion }[], above: Quaternion, sec: (f: number) => number, hips: [number, Vector3][]): QuatKeys {
  const n = rest.bones.length, par = rest.parent, ix = (b: string) => rest.bones.indexOf(b), rq = rest.q.map(quat), rp = rest.p.map(vec);
  const chain = (q: (i: number) => Quaternion, p: (i: number) => Vector3, h: Vector3, top: Quaternion): [Quaternion[], Vector3[]] => { const W: Quaternion[] = [], P: Vector3[] = []; for (let i = 0; i < n; i++) { const a = par[i]; W.push((a < 0 ? top : W[a]).multiply(q(i))); P.push(a < 0 ? h.clone() : P[a].add(turned(W[a], p(i)))); } return [W, P]; };
  const I = Quaternion.Identity(), [W0, P0] = chain((i) => rq[i], (i) => rp[i], rp[0], I), [V0, Q0] = chain((i) => own[i].q, (i) => own[i].p, own[0].p, above);
  const line = new Map<number, Quaternion>(); for (const [b, e] of Object.entries(LIMB)) line.set(ix(b), turnBetween(Q0[ix(e)].subtract(Q0[ix(b)]), P0[ix(e)].subtract(P0[ix(b)])));
  for (const s of ['Left', 'Right']) line.set(ix(`${s}Hand`), line.get(ix(`${s}ForeArm`))!);
  const reach = (P: Vector3[]) => Vector3.Distance(P[ix('LeftUpLeg')], P[ix('LeftLeg')]) + Vector3.Distance(P[ix('LeftLeg')], P[ix('LeftFoot')]), k = reach(Q0) / reach(P0);
  const keys: QuatKeys = {}, moved = rest.bones.map((b) => !!c.keys[b] || /Leg$|Foot$/.test(b)), back = above.clone().invert(); rest.bones.forEach((b, i) => { if (moved[i]) keys[b] = []; });
  const last: (Quaternion | undefined)[] = [];
  for (let f = 0; f < c.n; f = f === c.n - 1 ? c.n : Math.min(c.n - 1, f + 2)) {
    const off = hipsAt(c, f), [W, P] = chain((i) => { const x = c.keys[rest.bones[i]]; return x ? turnAt(x, f) : rq[i]; }, (i) => rp[i], rp[0].add(off), I);
    const T = W.map((w, i) => { const d = w.multiply(W0[i].clone().invert()), a = line.get(i); return (a ? d.multiply(a) : d).multiply(V0[i]); }), h = Q0[0].add(off.scale(k));
    const place = (i: number): Vector3 => (par[i] < 0 ? h : place(par[i]).add(turned(T[par[i]], own[i].p)));
    for (const s of ['Left', 'Right']) {
      const a = ix(`${s}UpLeg`), b = ix(`${s}Leg`), e = ix(`${s}Foot`), A = place(a), B = place(b), E = place(e), foot = P[e], to = new Vector3(foot.x * k, Q0[e].y + (foot.y - P0[e].y) * k, foot.z * k).subtract(A);
      const l1 = Vector3.Distance(A, B), l2 = Vector3.Distance(B, E), len = Math.min(to.length(), (l1 + l2) * 0.999), dir = to.normalizeToNew(), side = B.subtract(A); side.subtractInPlace(dir.scale(Vector3.Dot(side, dir))); if (side.lengthSquared() < 1e-8 || len < 1e-3) continue; side.normalize();
      const al = (l1 * l1 + len * len - l2 * l2) / (2 * len), kn = A.add(dir.scale(al)).add(side.scale(Math.sqrt(Math.max(0, l1 * l1 - al * al)))), end = A.add(dir.scale(len));
      T[a] = turnBetween(B.subtract(A), kn.subtract(A)).multiply(T[a]); T[b] = turnBetween(E.subtract(B), end.subtract(kn)).multiply(T[b]);
    }
    for (let i = 0; i < n; i++) if (moved[i]) { const q = (par[i] < 0 ? back : T[par[i]].clone().invert()).multiply(T[i]).normalize(); if (last[i] && Quaternion.Dot(last[i]!, q) < 0) q.scaleInPlace(-1); last[i] = q; keys[rest.bones[i]].push([sec(f), q]); }
    hips.push([sec(f), own[0].p.add(turned(back, off.scale(k)))]);
  }
  return keys;
}
