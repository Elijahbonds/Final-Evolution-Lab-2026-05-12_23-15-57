// clothSway — the jersey's tail and the shorts' legs move with the body (lane/art-pipeline, art plan phase 2; owner 2026-11-13: "Cloth
// motion: a sway in the renderer, no rig change", docs/KIT-FIT-PLAN.md phase 4; knob `art.clothSway`, OFF as shipped).
//
// WHAT. No bones, no simulation: a vertex-shader term on the garment materials (`jersey.*`, `shorts.*`). Per body, a damped spring
// follows the hips' horizontal velocity and gives a LAG, a small world-space offset opposite the body's motion (the cloth trailing
// it), which swings past and settles when the body stops or cuts. In the vertex shader each garment vertex is pushed by that lag
// times a SWAY MASK made from the garment itself: 0 above the sway band, rising to 1 at the hem (the band is the bottom
// CLOTH_SWAY_BAND of the garment's own height, measured from its bind-pose bounds, so it fits whatever garment a body wears).
//
// NEVER INTO THE SKIN. The push is OUTWARD only: along the vertex's own horizontal normal, by the part of the lag that points that
// way (max(0, lag · n)). The side of the hem the lag points at flares out; the other side stays where the fitted garment puts it.
// A garment that sits outside the skin at rest therefore stays outside it (no skin-through by construction; the kit-fit rig is the
// judge the plan names, not yet run).
//
// COST. One spring per body per frame (CPU, a few multiplies) and ~12 ALU in the garment's vertex shader. The shadow map and the ink
// hull draw the garment at rest (their own shaders): at the largest sway (CLOTH_SWAY_MAX_M) the hem's ink line can sit up to that far
// inside the flared side.
//
// FEEL NUMBERS (new, flagged; how much the cloth moves is the owner's call, PLAN-ART-10PHASE phase 2): the gain, the cap, the spring.
import { MaterialPluginBase, RegisterClass, ShaderLanguage, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, Material, Mesh, Nullable, Observer, Scene, Skeleton, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { findBone } from '../anim/boneLookup';
import { isLockedMode, sceneModeId } from '../scene/lookPolicy';
import { isTailored } from './clothTailored';   // lane/cloth-bar: art.clothMove

/** art.clothSway: 1 = the garments sway (every tier); 0 = as before (shipped: off until the owner has seen it). */
export const CLOTH_SWAY_ON = 0;
/** Metres of lag per m/s of the hips' speed (a 7 m/s sprint → ~3 cm before the cap). */
export const CLOTH_SWAY_GAIN_S = 0.0045;
/** The largest lag, metres. */
export const CLOTH_SWAY_MAX_M = 0.04;
/** The spring: natural frequency (rad/s) and damping ratio. Settles (to 2 %) in about 4 / (ζω) ≈ 0.53 s; one small swing past rest. */
export const CLOTH_SWAY_OMEGA = 12;
export const CLOTH_SWAY_ZETA = 0.62;
/** The share of a garment's own height, from its hem up, that sways (0 at the band's top, 1 at the hem). */
export const CLOTH_SWAY_BAND = 0.35;

// ── lane/cloth-bar (2026-12-29), `art.clothMove`, on since the owner's "Yes to the picks" ─────────────────────────────────────────────────────────────────────
// THE TAILOR'S CLOTHES MOVE, SLEEVES TOO. The same term on the garments of clothTailored.ts alone, with two differences. The band is a length and not a share: those shirts hang free
// for a hand's breadth and the shorts for a little less, whatever the garment's height. And a sleeve trails its OWN arm: one more spring an arm follows the elbow, up and down as well
// as sideways, and pushes the last centimetres of that sleeve outward along the cloth's normal, never inward. With both switches on, the tailor's garments take this one.
/** art.clothMove: 1 = the hems and sleeves of the tailor's clothes trail the body; 0 = they stay where the bones put them. */
export const CLOTH_MOVE_ON = 1;
/** The two dunk modes keep their clothes still, whatever the switch says; so do the locked modes (lookPolicy.ts: Karate Endless and the Physics Arena). */
export const CLOTH_MOVE_STILL: ReadonlySet<string> = new Set(['dunk', 'dunkduel']);
export const clothMoveOn = (modeId: string | null | undefined): boolean => !isLockedMode(modeId) && !(modeId && CLOTH_MOVE_STILL.has(modeId)) && feel('art.clothMove', CLOTH_MOVE_ON) >= 0.5;
/** Metres from the hem up that move: a shirt, shorts. assumption: by eye, like every number here. */
export const CLOTH_MOVE_BAND = { top: 0.17, legs: 0.14 } as const;
/** A sleeve's: metres of lag per m/s of the elbow, the largest lag, and how far up from the cuff it reaches as a share of the way from the shoulder. */
export const CLOTH_SLEEVE = { gain: 0.006, max: 0.028, share: 0.7, shoulder: 0.175 } as const;
export interface Lag3 { p: [number, number, number]; v: [number, number, number] }
export const lag3 = (): Lag3 => ({ p: [0, 0, 0], v: [0, 0, 0] });
/** Pure: one step of a sleeve's spring toward the lag its elbow's velocity (m/s, world) asks for. */
export function stepLag3(s: Lag3, vel: readonly [number, number, number], dt: number, gain: number = CLOTH_SLEEVE.gain, max: number = CLOTH_SLEEVE.max, omega = CLOTH_SWAY_OMEGA, zeta = CLOTH_SWAY_ZETA): Lag3 {
  const speed = Math.hypot(...vel) * gain, k = speed > max ? -gain * max / speed : -gain;
  let t = Math.min(dt, 0.1);
  while (t > 1e-6) { const h = Math.min(t, 1 / 120); t -= h; for (let c = 0; c < 3; c++) { s.v[c] += (omega * omega * (vel[c] * k - s.p[c]) - 2 * zeta * omega * s.v[c]) * h; s.p[c] += s.v[c] * h; } }
  const l = Math.hypot(...s.p); if (l > max * 1.5) for (let c = 0; c < 3; c++) s.p[c] *= max * 1.5 / l;
  return s;
}
/** Pure: where a sleeve starts to move and over what width, in |x| of the bind pose, from its cuff's |x| (all in the garment's own units). Null for a shirt without sleeves. */
export function sleeveBand(cuffX: number, unit: number): { start: number; width: number } | null {
  const from = CLOTH_SLEEVE.shoulder * unit; if (cuffX < from * 1.45) return null;
  const width = (cuffX - from) * CLOTH_SLEEVE.share; return { start: cuffX - width, width };
}

/** Pure: how many of the bind pose's units make a metre: a garment's chart is its flat pattern (`side` = the chart's side in metres), so the threads know. The middle of a few hundred of them. */
export function unitsPerMetre(pos: ArrayLike<number>, uv: ArrayLike<number>, idx: ArrayLike<number>, side: number): number {
  const r: number[] = [], step = Math.max(3, Math.floor(idx.length / 900) * 3);
  for (let i = 0; i + 1 < idx.length; i += step) {
    const a = idx[i], b = idx[i + 1], flat = Math.hypot(uv[a * 2] - uv[b * 2], uv[a * 2 + 1] - uv[b * 2 + 1]) * side;
    if (flat > 0.004) r.push(Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) / flat);
  }
  return r.length ? r.sort((x, y) => x - y)[r.length >> 1] : 0;
}

/** Pure: the middles a sewn garment swings away from: of the trunk (or of one leg, by |x|) below `low`, and of an arm past `cuffX`: [|x|, z, y, z]. */
export function middles(pos: ArrayLike<number>, low: number, legs: boolean, cuffX: number): [number, number, number, number] {
  const span = () => ({ a: Infinity, b: -Infinity, add(v: number) { if (v < this.a) this.a = v; if (v > this.b) this.b = v; }, mid() { return this.b < this.a ? 0 : (this.a + this.b) / 2; } }), hx = span(), hz = span(), cy = span(), cz = span();
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]), y = pos[i + 1], z = pos[i + 2];
    if (y < low) { hx.add(x); hz.add(z); } if (x > cuffX) { cy.add(y); cz.add(z); }
  }
  return [legs ? hx.mid() : 0, hz.mid(), cy.mid(), cz.mid()];
}

export interface SwayState { x: number; z: number; vx: number; vz: number }
export function swayState(): SwayState { return { x: 0, z: 0, vx: 0, vz: 0 }; }

/** Pure: one step of the lag spring toward the target set by the hips' velocity (m/s, world x/z), dt in seconds. */
export function stepSway(s: SwayState, velX: number, velZ: number, dt: number, gain = CLOTH_SWAY_GAIN_S, max = CLOTH_SWAY_MAX_M,
  omega = CLOTH_SWAY_OMEGA, zeta = CLOTH_SWAY_ZETA): SwayState {
  let tx = -velX * gain, tz = -velZ * gain;
  const tl = Math.hypot(tx, tz); if (tl > max) { tx *= max / tl; tz *= max / tl; }
  // semi-implicit Euler in substeps of at most 1/120 s (stable for the frame times a phone hitches to)
  let t = Math.min(dt, 0.1);
  while (t > 1e-6) {
    const h = Math.min(t, 1 / 120); t -= h;
    s.vx += (omega * omega * (tx - s.x) - 2 * zeta * omega * s.vx) * h;
    s.vz += (omega * omega * (tz - s.z) - 2 * zeta * omega * s.vz) * h;
    s.x += s.vx * h; s.z += s.vz * h;
  }
  const l = Math.hypot(s.x, s.z); if (l > max * 1.5) { s.x *= (max * 1.5) / l; s.z *= (max * 1.5) / l; }
  return s;
}

/** Pure: the sway mask at a bind-pose height y, for a garment spanning [minY, maxY]: 0 above the band, 1 at the hem, eased. */
export function swayMask(y: number, minY: number, maxY: number, band = CLOTH_SWAY_BAND): number {
  const h = Math.max(1e-4, (maxY - minY) * band); const w = Math.min(1, Math.max(0, (minY + h - y) / h));
  return w * w;
}

/** A garment material, by the material-name contract (kit.ts, ART-BRIEF §1.6). */
export function isSwayGarment(materialName: string): boolean { return /^(jersey|shorts)\./i.test(materialName); }

/** The lag of every body, by skeleton (a merged body draws its parts through one mesh on the same skeleton: bodyMerge.ts). */
const LAG = new WeakMap<Skeleton, SwayState>();
/** The sleeves' lags of every body that has them, left and right. */
const ARMS = new WeakMap<Skeleton, { L: Lag3; R: Lag3 }>();

const PLUGIN = 'FELClothSway';
export class ClothSwayPlugin extends MaterialPluginBase {
  /** x: the band's top (bind-pose y), y: the band's height. */
  bandTop = 0; bandHeight = 1;
  /** art.clothMove: where the sleeves start to move and over what width (|x| of the bind pose); width 0 = no sleeves */
  sleeveStart = 0; sleeveWidth = 0;
  /** art.clothMove: outward is away from these middles and not along the normal, so a hem's turned-in lining (it faces the other way) goes with its outside. Bind pose: |x| and z of the trunk or a leg at
   *  the hem, y and z of an arm at the cuff. Null: along the normal, as art.clothSway does it. */
  middle: readonly [number, number, number, number] | null = null;
  private on = false;
  constructor(material: Material) { super(material, PLUGIN, 270, { FEL_CLOTH_SWAY: false, FEL_CLOTH_SLEEVE: false, FEL_CLOTH_MIDDLE: false }); this.registerForExtraEvents = true; }   // lane/cloth-bar (2026-12-29): Babylon calls hardBindForSubMesh only on a plugin that asks for it. Without this the numbers below never reached the shader, and art.clothSway never moved anything
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'ClothSwayPlugin'; }
  // WebGPU (WGSL) materials: nothing is added, the garment stays at rest (as the other plugins do under the WebGPU trial)
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_CLOTH_SWAY = this.on; defines.FEL_CLOTH_SLEEVE = this.on && this.sleeveWidth > 0; defines.FEL_CLOTH_MIDDLE = this.on && !!this.middle; }
  getUniforms(shaderLanguage?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex: string } {
    const ubo = [{ name: 'felSwayLag', size: 2, type: 'vec2' }, { name: 'felSwayBand', size: 2, type: 'vec2' },
      { name: 'felSleeveL', size: 4, type: 'vec4' }, { name: 'felSleeveR', size: 4, type: 'vec4' }, { name: 'felSwayMid', size: 4, type: 'vec4' }];
    if (shaderLanguage === ShaderLanguage.WGSL) return { ubo, vertex: '' };
    return { ubo, vertex: `
      #ifdef FEL_CLOTH_SWAY
        uniform vec2 felSwayLag;
        uniform vec2 felSwayBand;
        uniform vec4 felSleeveL;
        uniform vec4 felSleeveR;
        uniform vec4 felSwayMid;
      #endif
    ` };
  }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'vertex' || shaderLanguage === ShaderLanguage.WGSL) return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #if defined(FEL_CLOTH_SWAY) && defined(NORMAL)
        {
          float felW = clamp((felSwayBand.x - positionUpdated.y) / max(felSwayBand.y, 0.0001), 0.0, 1.0); felW *= felW;
          vec3 felN = mat3(finalWorld) * normalUpdated;
          #ifdef FEL_CLOTH_MIDDLE
            felN = mat3(finalWorld) * vec3(position.x - (position.x > 0.0 ? felSwayMid.x : -felSwayMid.x), 0.0, position.z - felSwayMid.y);
          #endif
          vec2 felH = felN.xz; float felL = length(felH);
          felH = felL > 0.0001 ? felH / felL : vec2(0.0);
          float felD = max(0.0, dot(felSwayLag, felH));
          #ifdef FEL_CLOTH_MIDDLE
            // eased in from the side the lag passes by, and a lining (it faces the middle) goes a little less far, so it never comes out in front of the cloth it lines
            felD *= felD / max(length(felSwayLag), 0.0001); felD *= dot(mat3(finalWorld) * normalUpdated, felN) < 0.0 ? 0.8 : 1.0;
          #endif
          worldPos.xz += felH * felD * felW;
          #ifdef FEL_CLOTH_SLEEVE
            float felS = clamp((abs(position.x) - felSleeveL.w) / felSleeveR.w, 0.0, 1.0); felS *= felS;
            
            #ifdef FEL_CLOTH_MIDDLE
              felN = mat3(finalWorld) * vec3(0.0, position.y - felSwayMid.z, position.z - felSwayMid.w);
            #endif
            vec3 felM = felN / max(length(felN), 0.0001); vec3 felA = position.x > 0.0 ? felSleeveL.xyz : felSleeveR.xyz; float felE = max(0.0, dot(felA, felM));
            felE *= felE / max(length(felA), 0.0001); felE *= dot(mat3(finalWorld) * normalUpdated, felM) < 0.0 ? 0.8 : 1.0; worldPos.xyz += felM * felE * felS;
          #endif
          vPositionW = vec3(worldPos);
        }
        #endif
      `,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, subMesh: SubMesh): void {
    if (!this.on) return;
    const sk = subMesh.getMesh().skeleton; const s = sk ? LAG.get(sk) : undefined;
    ubo.updateFloat2('felSwayLag', s ? s.x : 0, s ? s.z : 0);
    ubo.updateFloat2('felSwayBand', this.bandTop, this.bandHeight);
    const c = this.middle; ubo.updateFloat4('felSwayMid', c?.[0] ?? 0, c?.[1] ?? 0, c?.[2] ?? 0, c?.[3] ?? 0);
    const a = sk ? ARMS.get(sk) : undefined, l = a?.L.p, r = a?.R.p;
    ubo.updateFloat4('felSleeveL', l?.[0] ?? 0, l?.[1] ?? 0, l?.[2] ?? 0, this.sleeveStart); ubo.updateFloat4('felSleeveR', r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0, Math.max(this.sleeveWidth, 1e-4));
  }
}

// models-p (2026-12-22): a material carrying the plugin is CLONED later (the identity pass, the Closet): Babylon's clone serializes the
// plugins and builds them again by class name (Material._ParsePlugins -> Tools.Instantiate('BABYLON.ClothSwayPlugin')). Unregistered,
// that threw, the identity was not applied (a white kit) and on 1v1 the mode failed to load. Registered as faceRig and eyeLife are; the
// clone's plugin is built off and the next dress() turns it on with the garment's own band.
RegisterClass('BABYLON.ClothSwayPlugin', ClothSwayPlugin);

function pluginOf(mat: Material): ClothSwayPlugin {
  return (mat.pluginManager?.getPlugin(PLUGIN) as ClothSwayPlugin | null) ?? new ClothSwayPlugin(mat);
}

export interface ClothSwayHandle { readonly lag: SwayState; dispose(): void }

/** Mount the sway on one spawned body: its garment materials get the plugin (once per material; a material re-dressed later by the
 *  Closet is picked up on the next check), and its spring follows the hips. Null with the knob off or a body with no hips. */
export function mountClothSway(scene: Scene, skeleton: Skeleton, meshes: AbstractMesh[]): ClothSwayHandle | null {
  const all = feel('art.clothSway', CLOTH_SWAY_ON) >= 0.5, move = clothMoveOn(sceneModeId(scene)) && meshes.some(isTailored);
  if (!all && !move) return null;
  const hips = findBone(skeleton, 'Hips')?.getTransformNode() as TransformNode | null | undefined;
  if (!hips) return null;
  const lag = swayState(); LAG.set(skeleton, lag);
  for (const m of meshes) if (m.skeleton && m.skeleton !== skeleton) LAG.set(m.skeleton, lag);   // a kit body's parts: copies of one rig
  const elbow = (b: string) => (move ? findBone(skeleton, b)?.getTransformNode() ?? null : null), eL = elbow('LeftForeArm'), eR = elbow('RightForeArm'), arms = { L: lag3(), R: lag3() };
  if (move) for (const k of [skeleton, ...meshes.map((m) => m.skeleton)]) if (k) ARMS.set(k, arms);
  const dressed = new WeakSet<Material>();
  const dress = () => {
    for (const m of meshes) {
      const mat = m.material; if (!mat || dressed.has(mat) || !isSwayGarment(mat.name) || !(m as Mesh).geometry || !(all || isTailored(m))) continue;
      // the garment's height from its own vertices: the bind pose, in the space the shader's positionUpdated is in
      const pos = (m as Mesh).getVerticesData(VertexBuffer.PositionKind); if (!pos || pos.length < 3) continue;
      let lo = Infinity, hi = -Infinity; for (let i = 1; i < pos.length; i += 3) { if (pos[i] < lo) lo = pos[i]; if (pos[i] > hi) hi = pos[i]; }
      const pl = pluginOf(mat); pl.bandHeight = Math.max(1e-4, (hi - lo) * CLOTH_SWAY_BAND); pl.bandTop = lo + pl.bandHeight;
      if (move && isTailored(m)) {      // the tailor's: a length and not a share, and the sleeves
        const cloth = (m.metadata as { felTailored: { cloth: string } }).felTailored.cloth, legs = mat.name.startsWith('shorts'), side = (m.metadata as { felTailored: { side: number } }).felTailored.side; let reach = 0; for (let i = 0; i < pos.length; i += 3) reach = Math.max(reach, Math.abs(pos[i]));
        const uv = (m as Mesh).getVerticesData(VertexBuffer.UVKind), idx = (m as Mesh).getIndices(), unit = uv && idx ? unitsPerMetre(pos, uv, idx, side) : 0; if (!(unit > 0)) continue;
        pl.bandHeight = Math.min((legs ? CLOTH_MOVE_BAND.legs : CLOTH_MOVE_BAND.top) * unit, hi - lo); pl.bandTop = lo + pl.bandHeight;
        const s = legs || cloth === 'jersey' ? null : sleeveBand(reach, unit); pl.sleeveStart = s?.start ?? 0; pl.sleeveWidth = s?.width ?? 0; pl.middle = middles(pos, pl.bandTop - pl.bandHeight * 0.6, legs, reach - (s?.width ?? 0) * 0.3);
      }
      pl.isEnabled = true; dressed.add(mat);
    }
  };
  dress();
  const track = (n: TransformNode | null, lagOf: Lag3) => {
    if (!n) return null;
    const was = n.getAbsolutePosition().clone(), v: [number, number, number] = [0, 0, 0];
    return (dt: number) => { const p = n.getAbsolutePosition(), a = Math.min(1, dt * 20); v[0] += ((p.x - was.x) / dt - v[0]) * a; v[1] += ((p.y - was.y) / dt - v[1]) * a; v[2] += ((p.z - was.z) / dt - v[2]) * a; was.copyFrom(p); stepLag3(lagOf, v, dt); };
  };
  const sleeves = [track(eL, arms.L), track(eR, arms.R)];
  const last = hips.getAbsolutePosition().clone(); const now = new Vector3(); let vx = 0, vz = 0, k = 0;
  const obs: Nullable<Observer<Scene>> = scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000; if (dt <= 0) return;
    now.copyFrom(hips.getAbsolutePosition());
    // the hips' velocity, lightly smoothed (a frame's step is noisy at 30 Hz)
    const a = Math.min(1, dt * 20); vx += ((now.x - last.x) / dt - vx) * a; vz += ((now.z - last.z) / dt - vz) * a; last.copyFrom(now);
    stepSway(lag, vx, vz, dt);
    for (const f of sleeves) f?.(dt);
    if (++k % 30 === 0) dress();
  });
  // the rig reads the live lags here (scripts/probes/art-pipeline/shots.mts JOB=cloth); no game code does
  const list = (((scene.metadata ??= {}) as { felClothSway?: SwayState[] }).felClothSway ??= []); list.push(lag);
  if (move) (((scene.metadata ??= {}) as { felClothMove?: { L: Lag3; R: Lag3 }[] }).felClothMove ??= []).push(arms);   // for the same rig (scripts/probes/cloth-bar/shots.mts)
  return { lag, dispose() { scene.onBeforeRenderObservable.remove(obs); const i = list.indexOf(lag); if (i >= 0) list.splice(i, 1); const l3 = (scene.metadata as { felClothMove?: unknown[] } | null)?.felClothMove, k3 = l3?.indexOf(arms) ?? -1; if (k3 >= 0) l3!.splice(k3, 1); } };
}
