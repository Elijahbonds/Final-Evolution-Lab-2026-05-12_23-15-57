// The muscle layer on a moving body (lane/muscle-view, 2026-12-24): the person as they look, the skin fading to the muscles under it, and
// the muscles that work lighting up with the rep. Off unless `art.muscleLayer` is 1 (lib/library/muscleLayerKnob.ts); nothing here loads at 0.
//
// WHAT IT IS. One extra skinned mesh, 1.5 mm under the skin from the jaw to the wrists and ankles, on the body's own skeleton, so it does
// every move the body does. Its shape and its pictures are ours, drawn by scripts/avatar/muscle (docs/MUSCLE-VIEW.md): the pictures are shared
// by every body, the mesh is one small file per body. The head, the hands and the feet stay the person's own, so it is still them.
//
// WHOSE BODY. The files say which bodies they were made for (muscles.json `bodies`: the box round the head's skin). A body none of them
// fits (the 3D scan) gets null, and the stage shows today's coloured view instead.
import type { AbstractMesh, AnimationGroup, Material, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { Mesh, SubMesh, VertexData, VertexBuffer, ShaderMaterial, Effect, RawTexture, Texture, Vector3, Matrix, Quaternion } from '@babylonjs/core';
import '@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration';
import '@babylonjs/core/Shaders/ShadersInclude/bonesVertex';
import { bareBoneName, findBone } from '../anim/boneLookup';
import { absRest } from '../creator/paint/surfaceMap';
import { MERGED_PREFIX } from '../core/bodyMerge';
import { DRIVERS, DRIVER_JOINTS, HELPER, LEVEL, levelAt, musclePlan, type Driver, type MusclePlan, type Phase } from '@/lib/library/muscleTiming';

const DIR = '/models/muscle/';
const SLOTS = 64;
/** The skin's fade, seconds. */
export const FADE_SEC = 0.9;

interface MuscleInfo { id: string; name: string; keys: string[] }
interface LayerIndex { muscles: MuscleInfo[]; bones: string[]; bodies: Record<string, { face: number[] }> }

// ── the file (scripts/avatar/muscle/build.py `body`) ──
export interface LayerFile {
  joints: Float32Array; position: Float32Array; uv: Float32Array; normal: Float32Array; boneIndex: Uint8Array; boneWeight: Uint8Array; own: Uint8Array; index: Uint16Array;
  hTop: number; wristX: number; ankleY: number; neckA: number; neckB: number;
}
/** Pure: read a .felm file. */
export function readLayer(buf: ArrayBuffer): LayerFile {
  const h = new Uint32Array(buf, 0, 4); if (h[0] !== 0x4d4c4546 || h[1] !== 1) throw new Error('not a muscle layer'); const n = h[2], ni = h[3];
  const f = new Float32Array(buf, 16, 9); let o = 16 + 36; const take = <T>(make: (b: ArrayBuffer, o: number, len: number) => T, len: number, bytes: number): T => { const a = make(buf, o, len); o += len * bytes; return a; };
  const joints = take((b, q, l) => new Float32Array(b, q, l), 66, 4), p = take((b, q, l) => new Uint16Array(b, q, l), n * 4, 2), u = take((b, q, l) => new Uint16Array(b, q, l), n * 2, 2);
  const nn = take((b, q, l) => new Int8Array(b, q, l), n * 4, 1), boneIndex = take((b, q, l) => new Uint8Array(b, q, l), n * 4, 1), boneWeight = take((b, q, l) => new Uint8Array(b, q, l), n * 4, 1), own = take((b, q, l) => new Uint8Array(b, q, l), n * 4, 1);
  const index = take((b, q, l) => new Uint16Array(b, q, l), ni, 2); const position = new Float32Array(n * 3), uv = new Float32Array(n * 2), normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { position[i * 3 + k] = f[k] + p[i * 4 + k] * f[3]; normal[i * 3 + k] = nn[i * 4 + k] / 127; }
  for (let i = 0; i < n * 2; i++) uv[i] = u[i] / 65535;
  return { joints, position, uv, normal, boneIndex, boneWeight, own, index, hTop: f[4], wristX: f[5], ankleY: f[6], neckA: f[7], neckB: f[8] };
}

// ── the look ──
Effect.ShadersStore.felMuscleVertexShader = `precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color;
#include<bonesDeclaration>
uniform mat4 world; uniform mat4 viewProjection; uniform float grow; uniform float hTop; uniform sampler2D lit;
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying float vRim;
void main() {
  vec4 a = texture2D(lit, vec2((floor(color.g * 255. + .5) + .5) / ${SLOTS}., .5));
  vec3 p = position + normal * grow * hTop * (color.r + color.b * a.b * .2);
  mat4 finalWorld = world;
  #include<bonesVertex>
  vec4 q = finalWorld * vec4(p, 1.); vP = q.xyz; vN = normalize(mat3(finalWorld) * normal); vU = uv; vRim = color.a; gl_Position = viewProjection * q;
}`;
Effect.ShadersStore.felMuscleFragmentShader = `precision highp float;
varying vec3 vP; varying vec3 vN; varying vec2 vU; varying float vRim;
uniform sampler2D colour; uniform sampler2D relief; uniform sampler2D which; uniform sampler2D lit; uniform vec3 eye; uniform float grow;
const vec3 GOLD = vec3(1., .66, .035); const vec3 CYAN = vec3(.02, .60, .80);
void main() {
  vec3 c = texture2D(colour, vU).rgb; c *= c; vec3 r = texture2D(relief, vU).rgb; vec4 m = texture2D(which, vU);
  vec4 a = texture2D(lit, vec2((floor(m.r * 255. + .5) + .5) / ${SLOTS}., .5));
  vec3 N = normalize(vN), dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU); float d = ux.x * uy.y - uy.x * ux.y; d = abs(d) < 1e-12 ? 1e-12 : d;
  vec3 T = (dx * uy.y - dy * ux.y) / d, B = (dy * ux.x - dx * uy.x) / d; T -= N * dot(N, T); B -= N * dot(N, B);
  vec2 t = (r.xy * 2. - 1.) * (.35 + .75 * grow); N = normalize(T / max(length(T), 1e-6) * t.x + B / max(length(B), 1e-6) * t.y + N * sqrt(max(1. - dot(t, t), .05)));
  vec3 V = normalize(eye - vP); float ao = r.z; float main_ = a.r * m.g, help = a.g * m.g, on = max(main_, help);
  float g = dot(c, vec3(.35, .5, .15));
  float gb = dot(texture2D(colour, vU, 3.5).rgb * texture2D(colour, vU, 3.5).rgb, vec3(.35, .5, .15)), line = clamp(g / max(gb, .01), .35, 1.6);      // a fibre against the ones beside it: seen on a phone too
  c = mix(c, vec3(g) * vec3(1.10, .96, .92), .38) * .74 * mix(1., line, .25);      // what is not working steps back
  float grain = clamp((g - .05) * 4.2 * line, .05, 1.3);      // the muscle's own fibres: they carry the colour, they are not painted over
  // a muscle that is hardly on is a dark gold (or blue), never a washed-out red: the hue comes on first, the light after it
  c = mix(c, mix(vec3(.80, .36, .02), GOLD, smoothstep(.40, .95, main_)) * (.20 + .92 * grain) * (.30 + .90 * main_), smoothstep(.02, .30, main_) * .94); c = mix(c, CYAN * (.18 + .88 * grain) * (.24 + .76 * help), smoothstep(.02, .22, help) * .90);
  vec3 L1 = normalize(vec3(.35, .75, .0) + V * .55), L2 = normalize(vec3(-.8, .15, .0) + V * .2);
  float k = max(dot(N, L1), 0.), k2 = max(dot(N, L2), 0.); vec3 H = normalize(L1 + V);
  vec3 lightC = vec3(1.22, 1.16, 1.10) * k + vec3(.30, .36, .46) * k2 + mix(vec3(.14, .13, .15), vec3(.36, .38, .42), N.y * .5 + .5) + vec3(.46, .44, .43) * max(dot(N, V), 0.);      // (a little light from the eye: the underside of a push-up is the picture)
  float fr = pow(1. - max(dot(N, V), 0.), 3.); vec3 o = c * lightC * ao + (pow(max(dot(N, H), 0.), 34.) * .20 + fr * .10) * ao;
  o += (GOLD * main_ * main_ * .30 + CYAN * help * .12) * (.10 + .90 * grain) * ao + GOLD * main_ * main_ * fr * .35;
  o = o / (1. + max(max(o.r, max(o.g, o.b)) - .82, 0.) * .75);
  gl_FragColor = vec4(pow(clamp(o, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

// ── loading (once a scene) ──
const wait = (t: Texture) => new Promise<void>((ok, no) => { const s = setTimeout(() => no(new Error('muscle picture timed out')), 20000); const go = () => { clearTimeout(s); ok(); }; if (t.isReady()) go(); else t.onLoadObservable.addOnce(go); });
const json = async <T>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json() as Promise<T>; };
let index: Promise<LayerIndex> | null = null;

/** The rest-pose place of every vertex of a skinned mesh, metres (its own units through one bone's bind: every bone agrees at rest). */
function restOf(mesh: Mesh): { P: Float32Array; toRest: Matrix } | null {
  const sk = mesh.skeleton, raw = mesh.getVerticesData(VertexBuffer.PositionKind), J = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind); if (!sk || !raw || !J) return null;
  const b = findBone(sk, 'Hips'); if (!b) return null; const toRest = b.getAbsoluteInverseBindMatrix().multiply(absRest(b)); const P = new Float32Array(raw.length), v = new Vector3();
  for (let i = 0; i < raw.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(raw[i], raw[i + 1], raw[i + 2], toRest, v); P[i] = v.x; P[i + 1] = v.y; P[i + 2] = v.z; }
  return { P, toRest };
}
/** How much of each vertex hangs on bones matching `re`. */
function shareOf(mesh: Mesh, re: RegExp): Float32Array {
  const J = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind)!, W = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind)!, hit = mesh.skeleton!.bones.map((b) => re.test(bareBoneName(b.name))), out = new Float32Array(J.length / 4);
  for (let i = 0; i < out.length; i++) for (let k = 0; k < 4; k++) if (hit[J[i * 4 + k]]) out[i] += W[i * 4 + k];
  return out;
}
/** How far the person's own skin laps over the edge of the muscle layer (m). */
const LAP = 0.009;
/** Between the top of a sock and the hem of the shorts, metres up the standing body: what is under it is worn on the feet. */
const SHIN = 0.36;
const isBody = (m: AbstractMesh) => /^Body(_|$)/.test(m.name);
const KEEP = /^(eyes|mouth|hair|teeth|tongue|lash|brow|beard|iris|cornea|tear|lid)|_lashes|shoe|sneaker|cleat|boot/i;

/** Pure: the body in the index whose head this is (the box round the head's own skin), or null. */
export function whoseFace(face: readonly number[], bodies: LayerIndex['bodies'], within = 0.004): string | null {
  let best: string | null = null, far = within;
  for (const [id, b] of Object.entries(bodies)) { const d = Math.max(...b.face.map((x, i) => Math.abs(x - face[i]))); if (d <= far) { far = d; best = id; } }
  return best;
}

export interface MuscleLayerHandle {
  /** Which body's layer it is. */
  readonly who: string;
  readonly mesh: Mesh;
  /** Light these muscles through this loop. `group`: the loop as it plays (null: the body stands, the muscles are lit evenly). */
  show(map: { primary: readonly string[]; secondary: readonly string[] }, clip: string | null, group: AnimationGroup | null, still: boolean): void;
  /** What the main muscle is doing now, told when it changes; null: this loop's timing has not been checked. */
  onPhase: ((p: Phase | null) => void) | null;
  /** Bring the muscles in (1) or the person back (0); `now`: at once (and a number between holds it half way). */
  fade(to: number, now?: boolean): void;
  /** Give the person back at once and take the layer away. */
  restore(): void;
}

interface Spawned { root: TransformNode; meshes: AbstractMesh[]; skeleton: Skeleton }

/** Put the layer on a spawned body. null: no layer was made for this body (the caller shows today's view). */
export async function mountMuscleLayer(scene: Scene, spawned: Spawned, tier: string): Promise<MuscleLayerHandle | null> {
  const idx = await (index ??= json<LayerIndex>(`${DIR}muscles.json`).catch((e) => { index = null; throw e; }));
  const everyMesh = () => [...new Set([...spawned.meshes, ...spawned.root.getChildMeshes(false)])].filter((m) => !m.isDisposed() && m.getTotalVertices() > 0) as Mesh[];
  const skins = everyMesh().filter((m) => isBody(m) && m.skeleton), body = skins.find((m) => /^Body(_c\d+)?$/.test(m.name)) ?? skins[0]; if (!body?.skeleton) return null;
  const face = [9, 9, 9, -9, -9, -9]; const rests = new Map<Mesh, Float32Array>(); let toRest: Matrix | null = null;
  for (const m of skins) { const r = restOf(m); if (!r) return null; rests.set(m, r.P); if (m === body) toRest = r.toRest; const head = shareOf(m, /^Head$/); for (let i = 0; i < head.length; i++) if (head[i] > 0.6) for (let k = 0; k < 3; k++) { const x = r.P[i * 3 + k]; if (x < face[k]) face[k] = x; if (x > face[k + 3]) face[k + 3] = x; } }
  const who = whoseFace(face, idx.bodies); if (!who || !toRest) { console.info('[FEL-LIBRARY] no muscle layer for this body', face.map((x) => +x.toFixed(4))); return null; }
  const small = tier === 'mobile' ? '.mobile' : '';
  const picture = (n: string, nearest = false) => { const t = new Texture(`${DIR}muscle.${n}${small}.webp`, scene, nearest, false, nearest ? Texture.NEAREST_SAMPLINGMODE : Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = nearest || tier === 'mobile' ? 1 : 8; return t; };
  const tex = { colour: picture('color'), relief: picture('relief'), which: picture('which', true) }; const drop = () => Object.values(tex).forEach((t) => t.dispose());
  let file: LayerFile;
  try { const [buf] = await Promise.all([fetch(`${DIR}${who}${small}.felm`).then((r) => { if (!r.ok) throw new Error(`muscle layer ${r.status}`); return r.arrayBuffer(); }), ...Object.values(tex).map(wait)]); file = readLayer(buf); } catch (e) { drop(); throw e; }
  if (body.isDisposed()) { drop(); return null; }
  const sk = body.skeleton!, slot = idx.bones.map((n) => { const b = findBone(sk, n); return b ? sk.bones.indexOf(b) : -1; });
  // the same skeleton at rest? (a rig with other joints would bend these muscles in the wrong places)
  for (let j = 0; j < slot.length; j++) { const t = slot[j] >= 0 ? absRest(sk.bones[slot[j]]).getTranslation() : null; if (!t || Math.hypot(t.x - file.joints[j * 3], t.y - file.joints[j * 3 + 1], t.z - file.joints[j * 3 + 2]) > 0.004) { console.info('[FEL-LIBRARY] the muscle layer does not fit this skeleton', idx.bones[j]); drop(); return null; } }

  // ── the mesh, in the body's own units ──
  const n = file.position.length / 3, back = toRest.clone().invert(), v = new Vector3(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), J = new Float32Array(n * 4), W = new Float32Array(n * 4), own = new Float32Array(n * 4);
  const unit = Math.hypot(back.m[0], back.m[1], back.m[2]);      // the body file's units in a metre
  const bulk = creatorBulk(body, rests.get(body)!, toRest);
  // the muscles go INTO the sock, not through it: under the top of what is on the feet they lie flat and a little deeper
  let sock = 0; for (const m of everyMesh()) if (m.isEnabled() && m.skeleton && !isBody(m) && /shoe|sock|^Kit_(?!tops|shorts|bottoms)/i.test(m.name)) { const q = restOf(m)?.P; if (q) for (let i = 1; i < q.length; i += 3) if (q[i] < SHIN && q[i] > sock) sock = q[i]; }
  for (let i = 0; i < n; i++) {
    const [dx, dy, dz] = bulk ? bulk(file.position[i * 3], file.position[i * 3 + 1], file.position[i * 3 + 2]) : [0, 0, 0];
    Vector3.TransformCoordinatesFromFloatsToRef(file.position[i * 3] + dx, file.position[i * 3 + 1] + dy, file.position[i * 3 + 2] + dz, back, v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    Vector3.TransformNormalFromFloatsToRef(file.normal[i * 3], file.normal[i * 3 + 1], file.normal[i * 3 + 2], back, v); v.normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
    for (let k = 0; k < 4; k++) { J[i * 4 + k] = slot[file.boneIndex[i * 4 + k]]; W[i * 4 + k] = file.boneWeight[i * 4 + k] / 255; own[i * 4 + k] = file.own[i * 4 + k] / 255; }
    { const edge = own[i * 4 + 3]; own[i * 4] *= edge; own[i * 4 + 2] *= edge; for (let k = 0; k < 3; k++) P[i * 3 + k] -= N[i * 3 + k] * 0.0025 * (1 - edge) * unit; }      // and the layer dips under it
    if (file.position[i * 3 + 1] < sock + 0.006) { own[i * 4] = 0; own[i * 4 + 2] = 0; for (let k = 0; k < 3; k++) P[i * 3 + k] -= N[i * 3 + k] * 0.005 * unit; }
  }
  const mesh = new Mesh('felMuscles', scene), vd = new VertexData(); vd.positions = P; vd.normals = N; vd.uvs = file.uv; vd.indices = file.index; vd.matricesIndices = J; vd.matricesWeights = W; vd.applyToMesh(mesh); mesh.setVerticesData(VertexBuffer.ColorKind, own, false, 4);
  mesh.hasVertexAlpha = false; mesh.skeleton = sk; mesh.numBoneInfluencers = 4; mesh.parent = body.parent; mesh.position.copyFrom(body.position); mesh.scaling.copyFrom(body.scaling); if (body.rotationQuaternion) mesh.rotationQuaternion = body.rotationQuaternion.clone(); else mesh.rotation.copyFrom(body.rotation);
  mesh.isPickable = false; mesh.alwaysSelectAsActiveMesh = true; mesh.sideOrientation = body.sideOrientation; mesh.setEnabled(false);
  const lit = new Uint8Array(SLOTS * 4), litTex = RawTexture.CreateRGBATexture(lit, SLOTS, 1, scene, false, false, Texture.NEAREST_SAMPLINGMODE);
  const mat = new ShaderMaterial('felMuscles', scene, 'felMuscle', { attributes: ['position', 'normal', 'uv', 'color'], uniforms: ['world', 'viewProjection', 'eye', 'grow', 'hTop'], samplers: ['colour', 'relief', 'which', 'lit'] });
  mat.setTexture('colour', tex.colour); mat.setTexture('relief', tex.relief); mat.setTexture('which', tex.which); mat.setTexture('lit', litTex); mat.setFloat('hTop', file.hTop * unit); mat.setFloat('grow', 0); mat.sideOrientation = body.material?.sideOrientation ?? mat.sideOrientation; mat.backFaceCulling = true; mesh.material = mat;
  // drawn before anything of the person is taken away: a phone that cannot build this shader keeps today's view, not a floating head
  try {
    await new Promise<void>((ok, no) => { const t0 = performance.now(); const look = () => { const e = mesh.subMeshes[0]?.effect ?? mat.getEffect(); if (body.isDisposed()) no(new Error('the body is gone')); else if (mat.isReady(mesh, false, mesh.subMeshes[0])) ok(); else if ((e?.getCompilationError() && e.allFallbacksProcessed()) || performance.now() - t0 > 12000) no(new Error('the muscle shader did not build')); else setTimeout(look, 30); }; look(); });
  } catch (e) { mesh.dispose(); mat.dispose(); litTex.dispose(); drop(); throw e; }

  // ── the person: what stays (head, hands, feet) and what fades (the rest of the skin, the clothes) ──
  interface Cut { mesh: Mesh; index: ArrayLike<number>; kept: number[]; gone: number[]; ghost: Mesh | null }
  const cuts: Cut[] = [], fading = new Set<Mesh>(); let split = false;
  const covered = (P2: Float32Array, a: number, b: number, c: number) => { const m = (k: number) => (P2[a * 3 + k] + P2[b * 3 + k] + P2[c * 3 + k]) / 3; const z = m(2); return Math.abs(m(0)) < file.wristX - LAP && m(1) > file.ankleY + LAP && m(1) < file.neckA + file.neckB * z - LAP; };      // (the skin that stays laps over the layer's edge: no gap to see through)
  const cutMesh = (m: Mesh, keepTri: (a: number, b: number, c: number) => boolean) => {
    const ix = Array.from(m.getIndices() ?? []), kept: number[] = [], gone: number[] = []; for (let i = 0; i < ix.length; i += 3) (keepTri(ix[i], ix[i + 1], ix[i + 2]) ? kept : gone).push(ix[i], ix[i + 1], ix[i + 2]);
    if (!gone.length) return; if (!kept.length) { fading.add(m); return; }
    const nv = m.getTotalVertices(); m.setIndices([...kept, ...gone]); const ghost = m.clone(`${m.name}_fade`, m.parent, true); ghost.skeleton = m.skeleton; ghost.isPickable = false; ghost.alwaysSelectAsActiveMesh = true;
    m.subMeshes = []; new SubMesh(0, 0, nv, 0, kept.length, m); ghost.subMeshes = []; new SubMesh(0, 0, nv, kept.length, gone.length, ghost); cuts.push({ mesh: m, index: ix, kept, gone, ghost }); fading.add(ghost);
  };
  const always = new Map<Mesh, boolean>();      // a push-up is framed low, and the box a part is culled by is the standing one's: the hair left the picture
  const take = () => {
    if (split) return; split = true;
    for (const m of everyMesh()) {
      if (m !== mesh && !m.name.startsWith(MERGED_PREFIX)) { always.set(m, m.alwaysSelectAsActiveMesh); m.alwaysSelectAsActiveMesh = true; }
      if (m === mesh || !m.isEnabled() || !m.isVisible || m.name.startsWith(MERGED_PREFIX)) continue;      // (the one-mesh body is only a stand-in for these parts: a part that changes brings the parts back)
      if (isBody(m) && m.skeleton) { const R = rests.get(m) ?? restOf(m)?.P; if (R) cutMesh(m, (a, b, c) => !covered(R, a, b, c)); continue; }
      if (KEEP.test(m.name)) continue;
      if (m.skeleton && /^Kit_(?!tops|shorts|bottoms|socks)/i.test(m.name)) { const top = shareOf(m, /^Head$/), q = restOf(m)?.P; if (q) cutMesh(m, (a, b, c) => top[a] + top[b] + top[c] > 1.5 || Math.max(q[a * 3 + 1], q[b * 3 + 1], q[c * 3 + 1]) < SHIN); continue; }      // a phone file that keeps the clothes, the shoes and the hair in one piece
      let up: { parent: unknown; name?: string } | null = m; let head = false; while (up) { if (/Head|Kit_shoes/.test(up.name ?? '')) { head = true; break; } up = up.parent as typeof up; } if (!head) fading.add(m);
    }
  };
  const giveBack = () => {
    if (!split) return; split = false; for (const [m, was] of always) m.alwaysSelectAsActiveMesh = was; always.clear(); for (const m of fading) if (!m.isDisposed()) { m.visibility = 1; if (!hiddenBy.has(m)) m.setEnabled(true); }
    for (const c of cuts) { c.ghost?.dispose(true, false); if (!c.mesh.isDisposed()) c.mesh.setIndices(c.index as number[]); } cuts.length = 0; fading.clear(); hiddenBy.clear();
  };
  const hiddenBy = new Set<Mesh>(); const prepass = new Map<Material, [boolean, number | null]>();
  const setPrepass = (on: boolean) => {      // see-through while it fades, whatever the file says of the cloth, and only the nearest layer of it
    if (on) { for (const m of fading) if (m.material && !prepass.has(m.material)) { prepass.set(m.material, [m.material.needDepthPrePass, m.material.transparencyMode]); m.material.needDepthPrePass = true; m.material.transparencyMode = 2; } }
    else { for (const [m, [was, mode]] of prepass) { m.needDepthPrePass = was; m.transparencyMode = mode; } prepass.clear(); }
  };

  // ── the clock: the fade, and which muscle is on ──
  let at = 0, goal = 0, plan: MusclePlan | null = null, group: AnimationGroup | null = null, bySlot: { slot: number; main: boolean; curve: readonly number[] | null }[] = [], told: Phase | null | undefined;
  const apply = () => {
    const e = at * at * (3 - 2 * at); mesh.setEnabled(at > 0); mat.setFloat('grow', Math.max(0, (e - 0.25) / 0.75)); if (at > 0) take();
    for (const m of fading) if (!m.isDisposed()) { m.visibility = 1 - Math.min(1, e * 1.25); m.setEnabled(e < 0.8); } setPrepass(at > 0 && at < 1); if (at === 0 && goal === 0) giveBack();
  };
  const loopAt = () => { const a = group?.animatables[0]; if (!group || !a) return 0; const len = group.to - group.from; return len > 0 ? (a.masterFrame - group.from) / len : 0; };
  const handle: MuscleLayerHandle = {
    who, mesh, onPhase: null,
    show(map, clip, g, still) {
      group = still ? null : g; const angles = g && clip && !still ? loopAngles(spawned.skeleton, g) : {}; const fps = g?.targetedAnimations[0]?.animation.framePerSecond ?? 30; plan = musclePlan(still ? null : clip, map, angles, g ? (g.to - g.from) / fps : 1); bySlot = [];
      for (const m of plan.muscles) idx.muscles.forEach((q, i) => { if (q.keys.includes(m.key) && !plan!.quiet.includes(q.id) && !bySlot.some((b) => b.slot === i + 1)) bySlot.push({ slot: i + 1, main: m.tier === 'primary', curve: m.curve }); });
      told = undefined;
    },
    fade(to, now = false) { goal = to; if (now) { at = to; apply(); } },
    restore() { scene.onBeforeRenderObservable.remove(tick); goal = 0; at = 0; shade(false); setPrepass(false); giveBack(); mesh.dispose(); mat.dispose(); litTex.dispose(); drop(); },
  };
  // seen from under the floor, the soft shadow at the feet is a dark disc in front of the body
  let below = false; const shade = (off: boolean) => { if (off === below) return; below = off; for (const m of scene.meshes) if (/_contact$/.test(m.name)) m.isVisible = !off; };
  const tick = scene.onBeforeRenderObservable.add(() => {
    shade(at > 0 && scene.activeCamera!.globalPosition.y < 0);
    if (at !== goal) { const s = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000) / FADE_SEC; at = goal > at ? Math.min(goal, at + s) : Math.max(goal, at - s * 2.2); apply(); }
    if (at <= 0 || !plan) return; const u = loopAt(), show = Math.max(0, (at - 0.5) * 2); lit.fill(0);
    for (const b of bySlot) { const l = levelAt(b.curve, u), g = (b.main ? l : l * HELPER) * show; lit[b.slot * 4 + (b.main ? 0 : 1)] = Math.round(g * 255); lit[b.slot * 4 + 2] = b.curve ? Math.round(Math.max(0, (l - LEVEL.ease) / (1 - LEVEL.ease)) * 255) : 0; }
    litTex.update(lit); mat.setVector3('eye', scene.activeCamera!.globalPosition);
    const p = plan.phase ? plan.phase[Math.floor((((u % 1) + 1) % 1) * plan.phase.length) % plan.phase.length] : null; if (p !== told) { told = p; handle.onPhase?.(p); }
  });
  return handle;
}

/** The Creator's own bulk on this body (its shape morph): the muscles under a bigger thigh move out with it. null: the body as made. */
function creatorBulk(body: Mesh, rest: Float32Array, toRest: Matrix): ((x: number, y: number, z: number) => [number, number, number]) | null {
  const mgr = body.morphTargetManager, base = body.getVerticesData(VertexBuffer.PositionKind); if (!mgr || !base) return null; let t: ArrayLike<number> | null = null;
  for (let i = 0; i < mgr.numTargets; i++) { const q = mgr.getTarget(i); if (/shape/i.test(q.name) && q.influence > 0.99) t = q.getPositions(); } if (!t) return null; const cell = 0.03, grid = new Map<string, number[]>(), key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < rest.length / 3; i++) { const k = key(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]); const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); }
  const v = new Vector3(), tt = t;
  return (x, y, z) => {
    let best = -1, far = 1e9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const i of grid.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) { const d = (rest[i * 3] - x) ** 2 + (rest[i * 3 + 1] - y) ** 2 + (rest[i * 3 + 2] - z) ** 2; if (d < far) { far = d; best = i; } }
    if (best < 0) return [0, 0, 0]; Vector3.TransformNormalFromFloatsToRef(tt[best * 3] - base[best * 3], tt[best * 3 + 1] - base[best * 3 + 1], tt[best * 3 + 2] - base[best * 3 + 2], toRest, v); return [v.x, v.y, v.z];
  };
}

/** The joint angles (degrees, growing as the joint opens) through one loop, read off its own keys: the playing body is not touched. */
export function loopAngles(skeleton: Skeleton, g: AnimationGroup, samples = 48): Partial<Record<Driver, number[]>> {
  type Node = TransformNode & { parent: Node | null }; const nodes = new Map<string, Node>(); for (const b of skeleton.bones) { const t = b.getTransformNode(); if (t) nodes.set(bareBoneName(b.name), t as Node); }
  const moves = new Map<unknown, { path: string; at: (f: number) => unknown }[]>(); for (const t of g.targetedAnimations) { const a = t.animation, l = moves.get(t.target) ?? []; l.push({ path: a.targetProperty, at: (f) => a.evaluate(f) }); moves.set(t.target, l); }
  const top = nodes.get('Hips')?.parent ?? null, out: Partial<Record<Driver, number[]>> = {}; for (const d of DRIVERS) out[d] = [];
  for (let s = 0; s < samples; s++) {
    const f = g.from + ((g.to - g.from) * s) / samples, made = new Map<Node, Matrix>();
    const abs = (t: Node): Matrix => {
      const have = made.get(t); if (have) return have; let p = t.position, q = t.rotationQuaternion ?? Quaternion.FromEulerVector(t.rotation), k = t.scaling;
      for (const m of moves.get(t) ?? []) { const x = m.at(f); if (m.path === 'position') p = x as Vector3; else if (m.path === 'rotationQuaternion') q = x as Quaternion; else if (m.path === 'scaling') k = x as Vector3; }
      let w = Matrix.Compose(k, q, p); if (t.parent && t.parent !== top) w = w.multiply(abs(t.parent)); made.set(t, w); return w;
    };
    for (const d of DRIVERS) { const [a, b, c] = DRIVER_JOINTS[d].map((x) => { const t = nodes.get(x); return t ? abs(t).getTranslation() : null; }); if (!a || !b || !c) continue; const e1 = a.subtract(b).normalize(), e2 = c.subtract(b).normalize(); out[d]!.push((Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(e1, e2)))) * 180) / Math.PI); }
  }
  return out;
}
