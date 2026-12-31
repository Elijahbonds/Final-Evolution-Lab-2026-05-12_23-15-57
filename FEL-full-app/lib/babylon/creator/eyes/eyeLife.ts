// EYE LIFE (art phase 1, lane/art-p1, owner 2026-12-04: "The models should be console grade"; docs/PLAN-ART-10PHASE.md phase 1
// "Eyes: the wet highlight and the lid shadow on every body; the eyes follow the ball in play"). Knob `art.eyeLife` (0 = as before).
//
// WHAT THE AUDIT SAW: at 0.75 m the hero's eyes read as two dark slits (PLAN-ART "-face"). The kit's eyes are MakeHuman's 86-triangle
// pair (53 vertices, both eyeballs, one alpha-blended material, a clear-coat at 0) — a matte ball in a deep socket, nothing in it
// catching the light, and (in the sports) the ink hull drawn round each eyeball. The ink is AnimeInk's `art.inkHeadOff`; this file
// does the rest, on EVERY body that carries that eye mesh (the kit body, the forge rivals, the roster), on every tier:
//
//   WET      the eye material's roughness down and its clear-coat on (uniforms on a material the glTF loader already compiled with
//            the clear-coat block), so the venue and the sun reflect in a wet surface;
//   GLINT    a catch-light: a small specular dot from a light just above and beside the viewer, added as emission — the dot every
//            broadcast close-up has in a living eye, whatever the sun does;
//   LID      the upper lid's shadow on the eyeball (and a lighter one at the lower lid and the corners), from the eyeball's own UV
//            disc, so the ball reads set in the head and not painted on it;
//   GAZE     the irises turn toward what the head is told to watch (SecondaryMotion's look target: the ball in 1v1 and 3v3), past
//            the neck's clamp, and when it is told nothing they make small glances. No eye bones exist (the 22-bone spec): the iris
//            moves by shifting the UV on the eyeball's disc in the vertex shader. The two eyes' discs are MIRRORED in u (measured:
//            du/dx = −0.76 on the left island, +0.77 on the right; dv/dy −0.81 on both), so the shift's sign follows the island.
//
// One material plugin per eye material (shared by every body that shares the material): the gaze is a PER-MESH value read in the
// plugin's hard bind (which runs for every draw, not only when the material changes), keyed by the body's skeleton so a phone's
// merged body (bodyMerge) finds it too. Compiled when the body spawns, never mid-play: the plugin is attached at spawn and the
// identity pipe's own eye clone (renderEyes) is caught by the same per-frame check before the intro ends.

import { MaterialPluginBase, Matrix, PBRMaterial, RegisterClass, ShaderLanguage, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Nullable, Observer, Scene, Skeleton, SubMesh, UniformBuffer } from '@babylonjs/core';
import { isEyeMesh } from './renderEyes';
import { EYE_CENTRES, EYEBALL_RADIUS } from './eyeTexture';
import { feel } from '../../../feel-panel/feel';
import { urlLook } from '../../scene/QualityTier';

const PLUGIN = 'FELEyeLife';
/** art.eyeDeep (lane/rivals-one, coordinator 2026-12-31: depth and wetness): the eyes of a finished body (its file says `felEye`) with a cornea of their own. 0 = as before.
 *  The eyeball is a plain ball, so its catch-light lay on it as a pale smear and the iris was lit evenly all over: a flat disc. Here the ball bulges over the iris, so the light on it is
 *  small and sharp; the light that comes in through it gathers low in the iris, across from the catch-light; the iris ends in a soft dark rim; a small catch-light sits by the pupil whichever way he looks; and the white is shaded where the
 *  lid hangs over it and in the corners. A few sums on the eye's own pixels: no picture, no draw. assumption: every number below, by eye. */
export const EYE_DEEP = 0;
export function eyeDeepOn(): boolean { const u = urlLook('art.eyeDeep'); return (u !== null && Number.isFinite(u) ? u : feel('art.eyeDeep', EYE_DEEP)) >= 0.5; }
/** The painted iris: its radius on the sheet (measured on the finished bodies' eye picture). */
export const IRIS_R = 0.115;
export const DEEP = { bulge: 0.4, power: 260, glint: 2.4, second: 0.05, rim: 0.45, pool: 0.28, under: 0.3, lid: 0.5, corner: 0.3, spot: 0.62 } as const;
/** The wet eye: base roughness and the clear-coat (was the file's 0.7 and a coat of 0). */
export const EYE_ROUGHNESS = 0.3;
export const EYE_COAT = 1;
export const EYE_COAT_ROUGHNESS = 0.06;
/** How dark the upper lid's shadow makes the top of the visible eyeball (1 − this at the lid line). */
export const LID_SHADE = 0.5;
/** The catch-light's strength (added emission, before tone mapping) and its tightness (a Blinn exponent). */
export const GLINT = 1.6;
export const GLINT_POWER = 380;
/** lane/cast-one: a body file may ask for a calmer eye in its eye material's extras, `felEye: { coat, glint }` (the finished characters do: at the
 *  full coat a brown iris reads as the colour of the sky). Without it, as above. */
export function eyeAsk(mat: Material | null | undefined): { coat: number; glint: number } {
  const q = (mat?.metadata as { gltf?: { extras?: { felEye?: { coat?: unknown; glint?: unknown } } } } | null | undefined)?.gltf?.extras?.felEye;
  const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(d, v)) : d);
  return { coat: num(q?.coat, EYE_COAT), glint: num(q?.glint, GLINT) };
}
/** UV shift per unit of sin(angle): the eyeball's disc radius in UV (EYEBALL_RADIUS ≈ the planar half-width of the island). */
export const EYE_UV_PER_SIN = 0.26;
/** How far an eye turns in its socket (rad): a little under a real eye's ±35° / ±25°, so the iris never meets the lids. */
export const EYE_MAX_YAW = 0.42, EYE_MAX_PITCH = 0.26;
/** Eyes are quick: the smoothing half-life of the gaze (s). */
export const GAZE_HALF_LIFE = 0.045;
/** With nothing to watch: a small glance every GLANCE_MIN..GLANCE_MAX s, at most GLANCE_RAD off straight ahead. */
export const GLANCE_MIN = 0.7, GLANCE_MAX = 2.6, GLANCE_RAD = 0.1;

// ── pure maths (eyeLife.test) ───────────────────────────────────────────────────────────────────────────────────────────────

/** Pure: the island an eye-disc UV lies on — the left eye's (v above the diagonal: v > u) or the right eye's. */
export const isLeftIsland = (u: number, v: number): boolean => v > u;

/** Pure: the yaw (about the head's up) and pitch of a direction given in the eye frame's components (x across the eyes, y up, z out
 *  of the face), clamped to what an eye does. */
export function gazeAngles(x: number, y: number, z: number): { yaw: number; pitch: number } {
  const f = Math.max(1e-4, z);
  const yaw = Math.atan2(x, f), pitch = Math.atan2(y, Math.hypot(x, f));
  return { yaw: Math.max(-EYE_MAX_YAW, Math.min(EYE_MAX_YAW, yaw)), pitch: Math.max(-EYE_MAX_PITCH, Math.min(EYE_MAX_PITCH, pitch)) };
}

/** Pure: the UV shift that turns the iris toward +x (the eye mesh's own +x) by `yaw` and up by `pitch`, for the LEFT island; the
 *  right island takes −u (the shader flips it). Shifting the sampled UV by +o moves the picture by −o along the island's axes, and
 *  the left island's u runs against x, so +u moves its iris toward +x; v runs against y on both, so +v moves both irises up. */
export function gazeShift(yaw: number, pitch: number): { u: number; v: number } {
  return { u: EYE_UV_PER_SIN * Math.sin(yaw), v: EYE_UV_PER_SIN * Math.sin(pitch) };
}

/** Pure: the lid shading at an eye-disc UV (the island's centre and radius from eyeTexture): 1 in the open middle, 1 − LID_SHADE
 *  under the upper lid, a lighter step at the lower lid and the corners. Mirrors the fragment shader (the test holds them equal). */
export function lidShade(u: number, v: number, lid = LID_SHADE): number {
  const [cu, cv] = isLeftIsland(u, v) ? EYE_CENTRES[0] : EYE_CENTRES[1];
  const dx = (u - cu) / EYEBALL_RADIUS, dy = (v - cv) / EYEBALL_RADIUS;   // dy < 0 is UP (v runs down the image)
  const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const upper = 1 - lid * (1 - ss(-0.62, -0.05, dy));
  const lower = 1 - 0.18 * ss(0.3, 0.75, dy);
  const corner = 1 - 0.22 * ss(0.4, 0.9, Math.abs(dx));
  return upper * lower * corner;
}

// ── the plugin ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The gaze per body, keyed by its skeleton (a part's and a merged body's mesh share it): [u, v] shift for the left island. */
const gazeBySkeleton = new WeakMap<Skeleton, Float32Array>();

const C0 = EYE_CENTRES[0], C1 = EYE_CENTRES[1];
const f3 = (x: number) => x.toFixed(4);

const isFinishedEye = (m: Material | null | undefined): boolean => !!(m?.metadata as { gltf?: { extras?: { felEye?: unknown } } } | null | undefined)?.gltf?.extras?.felEye;
class EyeLifePlugin extends MaterialPluginBase {
  private deep: boolean;
  constructor(material: Material) {
    super(material, PLUGIN, 230, { FEL_EYELIFE: false, FEL_EYEDEEP: false }, true, false);
    this.deep = eyeDeepOn();
    // a material CLONE carries it (registered below: Material._clonePlugins rebuilds plugins by class name), so the identity pipe's
    // per-body eye clone (renderEyes) is born wet and compiles once, never a frame later

    this.registerForExtraEvents = true;  // the hard bind: per-draw, so each body's gaze reaches its own draw
    this._enable(true);
  }
  isCompatible(): boolean { return true; }   // WGSL: no code, the eyes as before (webgpuPlugins.test's rule)
  getClassName(): string { return 'EyeLifePlugin'; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_EYELIFE = true; defines.FEL_EYEDEEP = this.deep && isFinishedEye(this._material); }   // (asked here: a clone has its notes only after it is made)
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string; fragment?: string } {
    const ubo = [{ name: 'felEyeLook', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    const decl = '#ifdef FEL_EYELIFE\n uniform vec4 felEyeLook;\n#endif';
    return { ubo, vertex: decl, fragment: decl };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    const sk = subMesh.getMesh().skeleton;
    const g = sk ? gazeBySkeleton.get(sk) : undefined;
    ubo.updateFloat4('felEyeLook', g ? g[0] : 0, g ? g[1] : 0, LID_SHADE, eyeAsk(this._material).glint);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL) return null;
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: '#ifdef FEL_EYELIFE\n varying vec2 vFelEyeUV;\n#endif',
        CUSTOM_VERTEX_UPDATE_POSITION: `
#ifdef FEL_EYELIFE
#ifdef UV1
vFelEyeUV=uv;
uvUpdated+=vec2((uv.y>uv.x?1.0:-1.0)*felEyeLook.x,felEyeLook.y);
#else
vFelEyeUV=vec2(${f3(C0[0])},${f3(C0[1])});
#endif
#endif`,
      };
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef FEL_EYELIFE
varying vec2 vFelEyeUV;
float felSs(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}
float felLid(vec2 uv,float lid){
  vec2 c=uv.y>uv.x?vec2(${f3(C0[0])},${f3(C0[1])}):vec2(${f3(C1[0])},${f3(C1[1])});
  vec2 d=(uv-c)/${f3(EYEBALL_RADIUS)};
  return (1.0-lid*(1.0-felSs(-0.62,-0.05,d.y)))*(1.0-0.18*felSs(0.3,0.75,d.y))*(1.0-0.22*felSs(0.4,0.9,abs(d.x)));
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef FEL_EYELIFE
surfaceAlbedo*=felLid(vFelEyeUV,felEyeLook.z);
#ifdef FEL_EYEDEEP
float felSpot=0.0;
{
  bool felLeft=vFelEyeUV.y>vFelEyeUV.x;vec2 felC=felLeft?vec2(${f3(C0[0])},${f3(C0[1])}):vec2(${f3(C1[0])},${f3(C1[1])});
  vec2 felQ=(vFelEyeUV+vec2((felLeft?1.0:-1.0)*felEyeLook.x,felEyeLook.y)-felC)/${f3(IRIS_R)},felD=(vFelEyeUV-felC)/${f3(EYEBALL_RADIUS)};float felR=length(felQ);
  float felIris=felSs(0.38,0.52,felR)*(1.0-felSs(0.78,0.96,felR)),felWhite=felSs(1.0,1.18,felR);
  surfaceAlbedo*=1.0+felIris*mix(-${f3(DEEP.under)},${f3(DEEP.pool)},felSs(-0.55,0.75,felQ.y));
  surfaceAlbedo*=1.0-${f3(DEEP.rim)}*felSs(0.74,0.97,felR)*(1.0-felSs(1.0,1.22,felR));
  surfaceAlbedo*=1.0-felWhite*(1.0-(1.0-${f3(DEEP.lid)}*(1.0-felSs(-0.45,0.08,felD.y)))*(1.0-${f3(DEEP.corner)}*felSs(0.3,0.72,abs(felD.x))));
  // the cornea: over the iris the surface leans out from its middle. Where an eye is a few pixels wide it is left a ball: there is nothing to see and the steps would sparkle
  vec3 felPx=dFdx(vPositionW),felPy=dFdy(vPositionW);vec2 felQx=dFdx(felQ),felQy=dFdy(felQ);float felDet=felQx.x*felQy.y-felQx.y*felQy.x;
  float felNear=1.0-felSs(0.22,0.5,max(length(felQx),length(felQy)));
  if(felNear>0.0&&abs(felDet)>1e-9&&felR<1.2){
    vec3 felU=(felPx*felQy.y-felPy*felQx.y)/felDet,felW=(felPy*felQx.x-felPx*felQy.x)/felDet;
    float felTo=dot(felU,cross(vec3(0.0,1.0,0.0),normalize(vEyePosition.xyz-vPositionW)))<0.0?-1.0:1.0;
    felSpot=felNear*(1.0-felSs(0.11,0.2,length(felQ-vec2(0.31*felTo,-0.36))));
    normalW=normalize(normalW+felNear*${f3(DEEP.bulge)}*(1.0-felSs(0.85,1.15,felR))*(normalize(felU)*felQ.x+normalize(felW)*felQ.y));
  }
}
#endif
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef FEL_EYELIFE
{
  vec3 felV=normalize(vEyePosition.xyz-vPositionW);
  vec3 felR=cross(vec3(0.0,1.0,0.0),felV);felR=length(felR)>1e-4?normalize(felR):vec3(1.0,0.0,0.0);
  vec3 felL=normalize(felV+vec3(0.0,0.42,0.0)+felR*0.22);
#ifdef FEL_EYEDEEP
  float felG=pow(max(dot(normalW,normalize(felL+felV)),0.0),${DEEP.power.toFixed(1)})*${f3(DEEP.glint)};
  felG+=${f3(DEEP.second)}*pow(max(dot(normalW,normalize(felV*2.0-vec3(0.0,0.5,0.0)-felR*0.35)),0.0),90.0);
  felG+=${f3(DEEP.spot)}*felSpot;
#else
  float felG=pow(max(dot(normalW,normalize(felL+felV)),0.0),${GLINT_POWER.toFixed(1)});
#endif
  finalEmissive+=vec3(felG*felEyeLook.w);
}
#endif`,
    };
  }
}

RegisterClass('BABYLON.EyeLifePlugin', EyeLifePlugin);

/** Wet the eye material and give it the plugin (idempotent). False for a material it cannot shade (not PBR). */
export function wetEyeMaterial(mat: Material | null | undefined): boolean {
  if (!(mat instanceof PBRMaterial)) return false;
  if (!mat.pluginManager?.getPlugin(PLUGIN)) {
    try { new EyeLifePlugin(mat); } catch { return false; }
  }
  mat.roughness = EYE_ROUGHNESS;
  mat.metallic = 0;
  // the glTF loader enabled the clear-coat block (KHR_materials_clearcoat, factor 0): these are uniforms on it
  mat.clearCoat.isEnabled = true;
  mat.clearCoat.intensity = eyeAsk(mat).coat;
  mat.clearCoat.roughness = EYE_COAT_ROUGHNESS;
  return true;
}

/** The brows that ride in a forge rival's `eyes` node (MakeHuman eyebrow003 on an `eyes` material): not eyeballs. */
const isBrowPart = (m: AbstractMesh): boolean => {
  const t = (m.material as PBRMaterial | null)?.albedoTexture?.name ?? '';
  return /brow/i.test(t) || /brow/i.test(m.name);
};

/** The eyeballs of a body: its eye meshes, less any brows carried under the eye name. */
export function eyeballsOf(meshes: readonly AbstractMesh[]): AbstractMesh[] {
  return meshes.filter((m) => !m.isDisposed() && !!m.material && isEyeMesh(m) && !isBrowPart(m));
}

export interface EyeLifeHandle {
  /** The current shift (u, v) for the left island, for probes. */
  readonly gaze: { u: number; v: number };
  /** lane/players-cc0: the eyes' current turn (rad; yaw + toward the eye mesh's +x, the character's left; pitch + up), for the face
   *  rig's eye-look shapes (faceLife.ts). */
  readonly look: { yaw: number; pitch: number };
  /** lane/players-cc0: false = the iris is NOT shifted on the disc (the body's eyeballs turn by their own eye-look shapes instead:
   *  the CC0 face rig's geometric eyes, or an art-agent file's). The wet coat, catch-light and lid shade stay. Default true. */
  uvGaze: boolean;
  /** Where the eyes were last found in the world (the midpoint of the two eyeballs), for probes. */
  readonly at: { x: number; y: number; z: number };
  dispose(): void;
}

interface EyeFrame { mesh: AbstractMesh; bone: number; left: Vector3; right: Vector3 }

/** The eye mesh's two eyeball centres in its own (bind) space, and the bone it rides (the Head). Null when it is not a pair. */
function eyeFrame(m: AbstractMesh): EyeFrame | null {
  const P = m.getVerticesData(VertexBuffer.PositionKind), mi = m.getVerticesData(VertexBuffer.MatricesIndicesKind);
  if (!P || P.length < 18 || !mi) return null;
  const l = new Vector3(), r = new Vector3(); let nl = 0, nr = 0;
  for (let i = 0; i < P.length; i += 3) {
    if (P[i] < 0) { l.addInPlaceFromFloats(P[i], P[i + 1], P[i + 2]); nl++; } else { r.addInPlaceFromFloats(P[i], P[i + 1], P[i + 2]); nr++; }
  }
  if (!nl || !nr) return null;
  return { mesh: m, bone: mi[0], left: l.scaleInPlace(1 / nl), right: r.scaleInPlace(1 / nr) };
}

/**
 * Bring a body's eyes to life: wet them, shade the lids, and drive the gaze from `look()` (a world point, or null for glances).
 * Every frame it also re-checks the eye meshes' materials, so the identity pipe's per-body eye clone (renderEyes) is wetted the
 * frame it appears (at spawn, inside the load). Never throws into a spawn.
 */
export function mountEyeLife(scene: Scene, meshes: readonly AbstractMesh[], skeleton: Skeleton, look: () => Vector3 | null): EyeLifeHandle | null {
  const eyes = eyeballsOf(meshes);
  if (!eyes.length) return null;
  for (const m of eyes) wetEyeMaterial(m.material);
  const frame = eyeFrame(eyes[0]);
  const g = new Float32Array(2);
  gazeBySkeleton.set(skeleton, g);
  for (const m of eyes) if (m.skeleton && m.skeleton !== skeleton) gazeBySkeleton.set(m.skeleton, g);
  const seen = new WeakSet<Material>();
  for (const m of eyes) if (m.material) seen.add(m.material);
  const last = { x: 0, y: 0, z: 0 };
  let yaw = 0, pitch = 0, glanceT = 0, glanceYaw = 0, glancePitch = 0;
  let seed = (skeleton.uniqueId * 2654435761) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const tmpL = new Vector3(), tmpR = new Vector3(), tmpU = new Vector3(), mid = new Vector3(), ax = new Vector3(), ay = new Vector3(), az = new Vector3(), d = new Vector3();
  const B = new Matrix(), Z = new Vector3(0, 0, 1);
  const gaze = { u: 0, v: 0 };
  const turn = { yaw: 0, pitch: 0 };
  const sk = frame?.mesh.skeleton ?? null;
  const bone = sk && frame ? sk.bones.find((b) => b.getIndex() === frame.bone) ?? null : null;
  /** Mesh (bind) space → world for the eyes' bone: the inverse bind, then the bone's node in the world (a glTF joint's node is
   *  where the skinning puts it), else the bone's last skinning matrix and the mesh's world. */
  const toWorld = (): boolean => {
    if (!bone || !frame) return false;
    const tn = bone.getTransformNode();
    if (tn) bone.getAbsoluteInverseBindMatrix().multiplyToRef(tn.getWorldMatrix(), B);
    else bone.getAbsoluteInverseBindMatrix().multiplyToRef(bone.getFinalMatrix(), B).multiplyToRef(frame.mesh.getWorldMatrix(), B);
    return true;
  };
  const obs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    for (const m of eyes) { const mt = m.material; if (mt && !seen.has(mt)) { seen.add(mt); wetEyeMaterial(mt); } }
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    let wantYaw = 0, wantPitch = 0;
    const target = look();
    if (target && frame && !frame.mesh.isDisposed() && toWorld()) {
      // the eye frame in the world: the two eyeball centres, a point above them, and the face's out direction (mesh +z)
      Vector3.TransformCoordinatesToRef(frame.left, B, tmpL);
      Vector3.TransformCoordinatesToRef(frame.right, B, tmpR);
      frame.left.addToRef(frame.right, tmpU).scaleInPlace(0.5); tmpU.y += Math.abs(frame.right.x - frame.left.x) * 0.5;
      Vector3.TransformCoordinatesToRef(tmpU, B, tmpU);
      Vector3.TransformNormalToRef(Z, B, az);
      tmpL.addToRef(tmpR, mid).scaleInPlace(0.5);
      tmpR.subtractToRef(tmpL, ax);                          // the mesh's +x (its −x eye to its +x eye)
      tmpU.subtractToRef(mid, ay);                           // up the face
      const lx = ax.length(), ly = ay.length(), lz = az.length();
      if (lx > 1e-6 && ly > 1e-6 && lz > 1e-6) {
        ax.scaleInPlace(1 / lx); ay.scaleInPlace(1 / ly); az.scaleInPlace(1 / lz);
        target.subtractToRef(mid, d);
        const a = gazeAngles(Vector3.Dot(d, ax), Vector3.Dot(d, ay), Vector3.Dot(d, az));
        wantYaw = a.yaw; wantPitch = a.pitch;
        last.x = mid.x; last.y = mid.y; last.z = mid.z;
      }
    } else {
      glanceT -= dt;
      if (glanceT <= 0) {
        glanceT = GLANCE_MIN + (GLANCE_MAX - GLANCE_MIN) * rnd();
        glanceYaw = (rnd() * 2 - 1) * GLANCE_RAD; glancePitch = (rnd() * 2 - 1) * GLANCE_RAD * 0.5;
      }
      wantYaw = glanceYaw; wantPitch = glancePitch;
    }
    const k = 1 - Math.pow(0.5, dt / GAZE_HALF_LIFE);
    yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k;
    const s = handle.uvGaze ? gazeShift(yaw, pitch) : { u: 0, v: 0 };
    g[0] = s.u; g[1] = s.v; gaze.u = s.u; gaze.v = s.v; turn.yaw = yaw; turn.pitch = pitch;
  });
  const handle: EyeLifeHandle = {
    gaze, at: last, look: turn, uvGaze: true,
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      const list = (scene.metadata as { felEyeLife?: EyeLifeHandle[] } | null)?.felEyeLife;
      if (list) { const i = list.indexOf(handle); if (i >= 0) list.splice(i, 1); }
    },
  };
  // the probes read every body's gaze here (art-shots: proof the eyes are following something)
  (((scene.metadata ??= {}) as { felEyeLife?: EyeLifeHandle[] }).felEyeLife ??= []).push(handle);
  return handle;
}
