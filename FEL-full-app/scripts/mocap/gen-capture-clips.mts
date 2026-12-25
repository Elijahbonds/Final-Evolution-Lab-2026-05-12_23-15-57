// The owner's captures → whole-body clip tables (lane/motion-bar, 2026-12-24). lib/babylon/anim/captureClip.ts puts them on a body.
//   npx tsx scripts/mocap/gen-capture-clips.mts [--takes <folder>, or FEL_TAKES]      (writes authored/capturedMoves.ts)
// The takes are read only. Cuts live in capture-clips.json, one per game clip name. To add one, use capture-move.mts (docs/CAPTURE-A-MOVE.md).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as bvhNs from '../../lib/babylon/anim/bvh.ts';
const B = ((bvhNs as unknown as { default?: typeof bvhNs }).default ?? bvhNs) as typeof bvhNs;
type Q = [number, number, number, number]; type V = [number, number, number];
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../..');
const argAt = process.argv.indexOf('--takes'); const TAKES = argAt > 0 ? process.argv[argAt + 1] : process.env.FEL_TAKES ?? '/home/user/fel-unity/assets/mocap_bvh';
const FPS_DEFAULT = 60, SMOOTH_SEC = 0.02;
const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const LIMB: Record<string, string> = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
/** yaw: 'follow' = the body's slow turn over `followSec` is taken out, so its front stays the front (the game turns the root to the rim)
 *  and the quick twist round it stays; 'hold' = one heading for the whole cut, the hips' mean over it (feet that stand must not turn).
 *  moving = the game moves the body under this clip (a run, a slide): feet keep their height only. loop = the end is eased into the start. */
/** keep (with 'follow') = how far, in degrees, the body stays turned to its left (+) or right (-) of its front: [clip second, degrees]. */
interface Cut { take: string; knots: [number, number][]; yaw: 'follow' | 'hold'; followSec?: number; offsetDeg?: number; floor?: [number, number, string][]; set?: number; moving?: boolean; loop?: boolean; fps?: number; keep?: [number, number][] }
const cfg = JSON.parse(readFileSync(path.join(HERE, 'capture-clips.json'), 'utf8')) as { clips: Record<string, Cut> };
/** FINGERS. The 22 bones have none; the captures do, all 30 joints. They are kept beside the clips for the bodies that get finger joints:
 *  each joint's own turn against its parent (its rest pose is a flat, open hand in the capture's axes), FINGER_FPS a second. */
const FINGERS = ['Left', 'Right'].flatMap((s) => ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3].map((k) => `${s}Hand${f}${k}`))), FINGER_FPS = 20, FINGER_SMOOTH_SEC = 0.04;
const cache = new Map<string, { fingers: Q[][] | null; fps: number; rot: Q[][]; pos: V[][]; rest: Record<string, V>; scale: number; floorY: number }>();
function take(name: string) {
  const hit = cache.get(name); if (hit) return hit;
  const solved = path.join(HERE, 'solved', name + '.json');   // a move solved from video of the owner (joint turns only), not from a capture file
  if (existsSync(solved)) {
    const s = JSON.parse(readFileSync(solved, 'utf8')) as { t0: number; fps: number; bones: string[]; rest: Record<string, V>; rot: Q[][]; pos: V[][] }, pad = Math.round(s.t0 * s.fps);
    if (s.bones.join() !== BONES.join()) throw new Error(name + ': other bones'); const lead = <T,>(a: T[]): T[] => [...Array.from({ length: pad }, () => a[0]), ...a];
    const r = { fingers: null, fps: s.fps, rot: lead(s.rot), pos: lead(s.pos), rest: s.rest, scale: 1, floorY: 0.022 }; cache.set(name, r); return r;
  }
  const bvh = B.parseBvh(readFileSync(path.join(TAKES, name + '.bvh'), 'utf8')); const ix = BONES.map((b) => B.jointIndex(bvh, b));
  if (ix.some((i) => i < 0)) throw new Error(name + ': a bone is missing');
  const fk = bvh.frames.map((_, f) => B.forwardKinematics(bvh, f));
  const restPos: V[] = []; bvh.joints.forEach((j, i) => { const p = j.parent < 0 ? [0, 0, 0] : restPos[j.parent]; restPos[i] = [p[0] + (j.parent < 0 ? 0 : j.offset[0]), p[1] + (j.parent < 0 ? 0 : j.offset[1]), p[2] + (j.parent < 0 ? 0 : j.offset[2])]; });
  const rest: Record<string, V> = {};
  for (const [b, e] of Object.entries(LIMB)) { const a = restPos[B.jointIndex(bvh, b)], c = restPos[B.jointIndex(bvh, e)], d: V = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d); rest[b] = d.map((x) => +(x / l).toFixed(4)) as V; }
  const leg = Math.hypot(...[0, 1, 2].map((i) => restPos[ix[15]][i] - restPos[ix[14]][i])) + Math.hypot(...[0, 1, 2].map((i) => restPos[ix[16]][i] - restPos[ix[15]][i])), scale = 0.844 / leg;
  const pos = fk.map((k) => ix.map((i) => k.pos[i].map((x) => x * scale) as V)), low = pos.map((p) => Math.min(p[17][1], p[21][1])).sort((a, b) => a - b);
  const fi = FINGERS.map((b) => B.jointIndex(bvh, b)), fingers = fi.some((i) => i < 0) ? null : fk.map((k) => fi.map((i) => B.qMul(inv(k.rot[bvh.joints[i].parent] as Q), k.rot[i] as Q) as Q));
  const r = { fingers, fps: 1 / bvh.frameTime, rot: fk.map((k) => ix.map((i) => k.rot[i] as Q)), pos, rest, scale, floorY: low[Math.floor(low.length * 0.1)] }; cleanArms(r.rot, pos, r.fps, name); cache.set(name, r); return r;
}
const inv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const mixQ = (a: Q, b: Q, u: number): Q => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, m = a.map((x, i) => x * (1 - u) + b[i] * s * u), l = Math.hypot(...m); return m.map((x) => x / l) as Q; };
const angle = (a: Q, b: Q) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;
/**
 * THE ARMS A CAMERA LOST. One camera films these takes, and when an arm passes behind the body the solver guesses: the elbow folds shut
 * and the wrist spins (IMG_0185, 0.25 to 0.45 s: 15 degrees between the bones, 10,000 degrees a second at the wrist). A frame no arm can
 * make is dropped with the frames beside it, and the arm is carried across from the last good frame to the next. The wrist is then
 * smoothed more than the rest and held to a wrist's range, and the toe joints are smoothed. Nothing else on the body is touched.
 */
const ELBOW_MIN_DEG = 32, FOREARM_MAX_DEG_S = 2800, WRIST_MAX_DEG = 65, WRIST_SMOOTH_SEC = 0.05;
function cleanArms(rot: Q[][], pos: V[][], fps: number, name: string): void {
  for (const [foot, toe] of [[16, 17], [20, 21]]) {   // the toe joint is a guess from a shoe's outline: it trembles, so it is smoothed as the wrist is
    const L = rot.map((r) => B.qMul(inv(r[foot]), r[toe]) as Q), R = Math.ceil(0.12 * fps);
    for (let f = 0; f < rot.length; f++) { const o: Q = [0, 0, 0, 0]; for (let k = -R; k <= R; k++) { const q = L[Math.max(0, Math.min(L.length - 1, f + k))], g = q[0] * L[f][0] + q[1] * L[f][1] + q[2] * L[f][2] + q[3] * L[f][3] < 0 ? -1 : 1, w = Math.exp(-0.5 * (k / fps / 0.04) ** 2) * g; for (let i = 0; i < 4; i++) o[i] += q[i] * w; } const l = Math.hypot(...o); rot[f][toe] = B.qMul(rot[f][foot], o.map((x) => x / l) as Q) as Q; }
  }
  for (const [ar, fo, ha] of [[7, 8, 9], [11, 12, 13]]) {
    const N = rot.length, foL = rot.map((r) => B.qMul(inv(r[ar]), r[fo]) as Q), haL = rot.map((r) => B.qMul(inv(r[fo]), r[ha]) as Q), bad = new Array<boolean>(N).fill(false);
    for (let f = 0; f < N; f++) {
      const u = [0, 1, 2].map((i) => pos[f][ar][i] - pos[f][fo][i]), w = [0, 1, 2].map((i) => pos[f][ha][i] - pos[f][fo][i]), c = (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w));
      if (Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI < ELBOW_MIN_DEG || (f && angle(foL[f - 1], foL[f]) * fps > FOREARM_MAX_DEG_S)) for (let k = -2; k <= 2; k++) if (f + k >= 0 && f + k < N) bad[f + k] = true;
    }
    for (let a = 0; a < N; a++) { if (!bad[a]) continue; let b = a; while (b + 1 < N && bad[b + 1]) b++; const p = a - 1, q = b + 1; for (let f = a; f <= b; f++) { const u = p < 0 ? 1 : q >= N ? 0 : (f - p) / (q - p), P = Math.max(0, p), R = Math.min(N - 1, q); foL[f] = mixQ(foL[P], foL[R], u); haL[f] = mixQ(haL[P], haL[R], u); } a = b; }
    // the joins of a bridge: the forearm eased over them, on the frames near one only
    const nearBad = bad.map((_, f) => { let k = 0; for (let j = -8; j <= 8; j++) if (bad[f + j]) k = Math.max(k, 1 - Math.abs(j) / 9); return k; }), fo0 = foL.map((q) => q), R2 = Math.ceil(0.12 * fps);
    for (let f = 0; f < N; f++) { if (!nearBad[f]) continue; const o: Q = [0, 0, 0, 0]; for (let k = -R2; k <= R2; k++) { const q = fo0[Math.max(0, Math.min(N - 1, f + k))], g = q[0] * fo0[f][0] + q[1] * fo0[f][1] + q[2] * fo0[f][2] + q[3] * fo0[f][3] < 0 ? -1 : 1, w = Math.exp(-0.5 * (k / fps / 0.04) ** 2) * g; for (let i = 0; i < 4; i++) o[i] += q[i] * w; } const l = Math.hypot(...o); foL[f] = mixQ(fo0[f], o.map((x) => x / l) as Q, nearBad[f]); }
    const REST: Q = [0, 0, 0, 1], held = haL.map((q) => { const g = angle(REST, q); return g > WRIST_MAX_DEG ? mixQ(REST, q, WRIST_MAX_DEG / g) : q; });
    const r = Math.max(1, Math.ceil(WRIST_SMOOTH_SEC * 3 * fps));
    for (let f = 0; f < N; f++) {
      const o: Q = [0, 0, 0, 0]; for (let k = -r; k <= r; k++) { const q = held[Math.max(0, Math.min(N - 1, f + k))], s = q[0] * held[f][0] + q[1] * held[f][1] + q[2] * held[f][2] + q[3] * held[f][3] < 0 ? -1 : 1, w = Math.exp(-0.5 * (k / fps / WRIST_SMOOTH_SEC) ** 2) * s; for (let i = 0; i < 4; i++) o[i] += q[i] * w; }
      const l = Math.hypot(...o); rot[f][fo] = B.qMul(rot[f][ar], foL[f]) as Q; rot[f][ha] = B.qMul(rot[f][fo], o.map((x) => x / l) as Q) as Q;
    }
    const lost = bad.filter(Boolean).length; if (lost) console.log(`   ${name}: ${ar === 7 ? 'left' : 'right'} arm lost by the camera on ${lost} of ${N} frames, bridged`);
  }
}
/** The rotation at second t: a Gaussian over the frames round it (SMOOTH_SEC), signs aligned. */
function sampleQ(T: ReturnType<typeof take>, bone: number, t: number, sigma: number, rot: Q[][] = T.rot): Q {
  const c = t * T.fps, w = Math.max(1, Math.ceil(sigma * 3 * T.fps)), out: Q = [0, 0, 0, 0]; let ref: Q | null = null;
  for (let f = Math.floor(c) - w; f <= Math.ceil(c) + w; f++) {
    const q = rot[Math.max(0, Math.min(rot.length - 1, f))][bone]; ref ??= q; const s = q[0] * ref[0] + q[1] * ref[1] + q[2] * ref[2] + q[3] * ref[3] < 0 ? -1 : 1;
    const k = Math.exp(-0.5 * ((f - c) / T.fps / sigma) ** 2) * s; for (let i = 0; i < 4; i++) out[i] += q[i] * k;
  }
  const l = Math.hypot(...out); return out.map((x) => x / l) as Q;
}
const lines: string[] = [], fingerClips: string[] = [];
for (const [name, c] of Object.entries(cfg.clips)) {
  const FPS = c.fps ?? FPS_DEFAULT, T = take(c.take), at = (sec: number) => Math.max(0, Math.min(T.pos.length - 1, Math.round(sec * T.fps)));
  // which way the hips face, second by second, without a wrap
  const facing: number[] = []; T.pos.forEach((p) => { const r = [p[14][0] - p[18][0], p[14][2] - p[18][2]]; let y = Math.atan2(-r[1], r[0]); const l = facing[facing.length - 1]; if (l !== undefined) y += Math.round((l - y) / (2 * Math.PI)) * 2 * Math.PI; facing.push(y); });
  const around = (sec: number, sigma: number) => { let a = 0, w = 0; facing.forEach((y, f) => { const k = Math.exp(-0.5 * ((f / T.fps - sec) / sigma) ** 2); a += y * k; w += k; }); return a / w; };
  const deg = (x: number) => Math.round(x * 180 / Math.PI);
  const t0 = c.knots[0][0], t1 = c.knots[c.knots.length - 1][0], dur = c.knots[c.knots.length - 1][1], n = Math.round(dur * FPS) + 1;
  const rows: string[] = []; let floor = '';
  const kept = (u: number): number => { const k = c.keep; if (!k) return 0; let i = 0; while (i < k.length - 2 && k[i + 1][0] < u) i++; const x = Math.max(0, Math.min(1, (u - k[i][0]) / (k[i + 1][0] - k[i][0]))); return k[i][1] + (k[i + 1][1] - k[i][1]) * x * x * (3 - 2 * x); };
  let mean = 0; { let k = 0; for (let f = at(t0); f <= at(t1); f++) { mean += facing[f]; k++; } mean /= k; }
  for (let f = 0; f < n; f++) {
    const u = (f / (n - 1)) * dur; let i = 0; while (i < c.knots.length - 2 && c.knots[i + 1][1] < u) i++;
    const [ca, pa] = c.knots[i], [cb, pb] = c.knots[i + 1], t = ca + (cb - ca) * (u - pa) / (pb - pa);
    const yaw = (c.yaw === 'hold' ? mean : around(t, c.followSec ?? 0.2)) + ((c.offsetDeg ?? 0) - kept(u)) * Math.PI / 180, undo: Q = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
    const LOOP_BLEND = 0.2, w = c.loop ? Math.max(0, (u / dur - (1 - LOOP_BLEND)) / LOOP_BLEND) : 0, k = w * w * (3 - 2 * w), back = t - (t1 - t0);   // a loop's last fifth is eased onto the frames just before its start
    const yawB = c.yaw === 'hold' ? mean : around(back, c.followSec ?? 0.2), off = (c.offsetDeg ?? 0) * Math.PI / 180, undoB: Q = [0, Math.sin(-(yawB + off) / 2), 0, Math.cos(-(yawB + off) / 2)];
    rows.push('[' + BONES.map((_, b) => {
      let q = B.qMul(undo, sampleQ(T, b, t, SMOOTH_SEC)) as Q;
      if (k > 0) { const r = B.qMul(undoB, sampleQ(T, b, back, SMOOTH_SEC)), s = q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3] < 0 ? -1 : 1, m = q.map((x, i) => x * (1 - k) + r[i] * s * k), l = Math.hypot(...m); q = m.map((x) => x / l) as Q; }
      return q.map((x) => Math.round(x * 1000)).join(',');
    }).join(',') + ']');
    const p = T.pos[at(t)], pv = T.pos[at(t - 0.05)], nx = T.pos[at(t + 0.05)];
    const down = (toe: number) => p[toe][1] - T.floorY < 0.07 && Math.abs(nx[toe][1] - pv[toe][1]) < 0.08, L = down(17), R = down(21);
    const over = c.floor?.find(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6); const fl = over ? over[2] : L && R ? 'B' : L ? 'L' : R ? 'R' : '-'; floor += c.moving ? fl.toLowerCase() : fl;
  }
  if (T.fingers) {
    const m = Math.max(2, Math.round(dur * FINGER_FPS) + 1), out: string[] = [];
    for (let f = 0; f < m; f++) { const u = (f / (m - 1)) * dur; let i = 0; while (i < c.knots.length - 2 && c.knots[i + 1][1] < u) i++; const [ca, pa] = c.knots[i], [cb, pb] = c.knots[i + 1], t = ca + (cb - ca) * (u - pa) / (pb - pa); out.push('[' + FINGERS.map((_, b) => { const q = sampleQ(T, b, t, FINGER_SMOOTH_SEC, T.fingers!), g = q[3] < 0 ? -1 : 1; return q.slice(0, 3).map((x) => Math.round(x * g * 1000)).join(','); }).join(',') + ']'); }
    fingerClips.push(`"${name}":{"sec":${dur},"q":[${out.join(',')}]}`);
  }
  console.log(name, c.take, `${t0}-${t1}s ->`, dur, 'frames', n, 'hips face at start/mid/end', deg(facing[at(t0)]), deg(facing[at((t0 + t1) / 2)]), deg(facing[at(t1)]), 'floor', floor);
  lines.push(`  // ${c.take}, ${t0} to ${t1} s, ${dur} s in the game`, `  ${name.includes('~') ? `'${name}'` : name}: { set: ${c.set ?? 2}, fps: ${FPS}, bones: BONES, floor: '${floor}', rest: ${JSON.stringify(T.rest)}, q: [`, ...rows.map((r) => r + ','), '] },');
}
writeFileSync(path.join(HERE, 'capture-fingers.json'), `{"note":"GENERATED by gen-capture-clips.mts: the fingers of the owner's captured moves. Per frame, per joint: x, y, z of its turn against its parent times 1000 (w is what is left, never negative). Nothing in the game reads this yet.","joints":${JSON.stringify(FINGERS)},"clips":{\n${fingerClips.join(',\n')}\n}}\n`);
writeFileSync(path.join(APP, 'lib/babylon/anim/authored/capturedMoves.ts'), `// GENERATED by scripts/mocap/gen-capture-clips.mts from capture-clips.json — do not edit. The owner's own captured movement (lane/motion-bar).\n/* eslint-disable */\nimport type { CaptureClipData } from '../captureClip';\nconst BONES = ${JSON.stringify(BONES)};\nexport const CAPTURED_MOVES: Readonly<Record<string, CaptureClipData>> = {\n${lines.join('\n')}\n};\n`);
