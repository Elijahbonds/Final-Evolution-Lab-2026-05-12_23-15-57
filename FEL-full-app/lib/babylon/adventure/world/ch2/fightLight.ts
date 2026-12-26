/**
 * THE STORM'S OWN LIGHT ON THE FIGHT (lane/monster-bar, knob story.ch2FightLight, ships 0). In the play camera the floor round a storm fight
 * was black and the foe a dark shape, whichever body it wore. What this does about it, with no lamp added (a lamp costs a phone in every
 * shader it reaches) and no draw:
 *
 *   the wall     the cause (measured by switching one thing off at a time, rig JOB=why, the floor right of the fight in 0..255 red): 11 as it
 *                was, 108 without the wall, 11 with every shadow off, 29 with the picture's finishing passes off. The wall stood between the
 *                camera and the fight, drawn twice over at 38%, and a computer's corner-darkening then read the wall's own depth and took the
 *                floor to black. Now only its far side is drawn, behind the fight, and what is see-through stays out of the depth that pass reads (the
 *                snowboard mode's own switch, SnowboardSlalomMode.ts). It leaves the shadow map too: it showed no shadow there.
 *   the court    wet: the storm's cool light lies on it round the fight, brighter toward a low light behind the foe, broken by standing
 *                water. Always darker than a wind-up's red mark, which stays the brightest thing on the floor.
 *   the foe      a cool edge on today's stand-ins; the sculpted bodies carry their own (creatures/stormWater.ts).
 *
 * WebGPU (WGSL): the court's term is not added, the rest is.
 */
import { Color3, FresnelParameters, Material, MaterialPluginBase, RegisterClass, ShaderLanguage, VertexData } from '@babylonjs/core';
import type { AbstractEngine, Mesh, Nullable, Scene, StandardMaterial, SubMesh, UniformBuffer } from '@babylonjs/core';

/** story.ch2FightLight: 1 = the storm lights its fights; 0 = as before. */
export const STORY_CH2_FIGHT_LIGHT = 0;
/** The light behind the foe: how far behind it and how high (m), as the camera sees it. How strong the cool light and the wet streak are, and how much of it is left with no foe up. [new, this lane; looks only] */
export const FIGHT = { behindM: 9, upM: 5, ambient: 0.050, streak: 0.30, alone: 0.5, sheen: 0.20, rim: 0.55 } as const;

const PLUGIN = 'FELStormCourt';
export class StormCourtPlugin extends MaterialPluginBase {
  private on = false;
  /** The storm's middle and radius (m), and how strongly it lights (0..1); the low light's place. */
  readonly zone = [0, 0, 1, 0]; readonly lamp = [0, 5, 0];
  constructor(material: Material) { super(material, PLUGIN, 265, { FEL_STORM_COURT: false }); this.registerForExtraEvents = true; }
  get isEnabled(): boolean { return this.on; }
  set isEnabled(v: boolean) { if (this.on === v) return; this.on = v; this.markAllDefinesAsDirty(); this._enable(v); }
  getClassName(): string { return 'StormCourtPlugin'; }
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_STORM_COURT = this.on; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return { ubo: [{ name: 'felZone', size: 4, type: 'vec4' }, { name: 'felLamp', size: 4, type: 'vec4' }, { name: 'felEye', size: 4, type: 'vec4' }], fragment: lang === ShaderLanguage.WGSL ? '' : '#ifdef FEL_STORM_COURT\nuniform vec4 felZone;\nuniform vec4 felLamp;\nuniform vec4 felEye;\n#endif\n' };
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_STORM_COURT
        float felCh(vec2 p) { vec3 q = fract(vec3(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float felCn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(felCh(i), felCh(i + vec2(1.0, 0.0)), f.x), mix(felCh(i + vec2(0.0, 1.0)), felCh(i + vec2(1.0, 1.0)), f.x), f.y); }
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #ifdef FEL_STORM_COURT
        if (felZone.w > 0.0 && vPositionW.y < 0.4) {
          float felIn = felZone.w * (1.0 - smoothstep(felZone.z * 0.85, felZone.z * 1.25, length(vPositionW.xz - felZone.xy)));
          float felPuddle = smoothstep(0.42, 0.62, felCn(vPositionW.xz * 0.55) * 0.7 + felCn(vPositionW.xz * 1.9 + 7.0) * 0.3);
          vec3 felV = normalize(felEye.xyz - vPositionW), felL = normalize(felLamp.xyz - vPositionW);
          vec3 felN2 = normalize(vec3((felCn(vPositionW.xz * 6.0) - 0.5) * 0.10 * (1.0 - felPuddle), 1.0, (felCn(vPositionW.xz * 6.0 + 31.0) - 0.5) * 0.10 * (1.0 - felPuddle)));
          float felSt = pow(max(dot(felN2, normalize(felV + felL)), 0.0), mix(38.0, 160.0, felPuddle)) * mix(0.45, 1.0, felPuddle);
          float felSh = pow(1.0 - max(felV.y, 0.0), 4.0) * mix(0.5, 1.0, felPuddle);
          color.rgb += felIn * (vec3(0.55, 0.75, 1.0) * ${FIGHT.ambient.toFixed(3)} * mix(1.0, 0.55, felPuddle) + vec3(0.62, 0.80, 1.0) * (felSt * ${FIGHT.streak.toFixed(2)} + felSh * ${FIGHT.sheen.toFixed(2)}));
        }
        #endif`,
    };
  }
  hardBindForSubMesh(ubo: UniformBuffer, scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (!this.on) return;
    const c = scene.activeCamera?.globalPosition; ubo.updateFloat4('felZone', this.zone[0], this.zone[1], this.zone[2], this.zone[3]); ubo.updateFloat4('felLamp', this.lamp[0], this.lamp[1], this.lamp[2], 0); ubo.updateFloat4('felEye', c?.x ?? 0, c?.y ?? 1, c?.z ?? 0, 0);
  }
}
RegisterClass('BABYLON.StormCourtPlugin', StormCourtPlugin);

/** Keep only the wall's inner face, so from outside it is seen behind the fight and never in front of it. The mesh holds both faces (DOUBLESIDE):
 *  the triangles whose face looks at the axis stay. Returns how many were kept. */
export function innerFaceOnly(m: Mesh): number {
  const p = m.getVerticesData('position'), f = m.getIndices(); if (!p || !f) return 0;
  const n: number[] = []; VertexData.ComputeNormals(p, f, n); const keep: number[] = [];
  for (let i = 0; i < f.length; i += 3) { const a = f[i]; if (n[a * 3] * p[a * 3] + n[a * 3 + 2] * p[a * 3 + 2] < 0) keep.push(f[i], f[i + 1], f[i + 2]); }
  m.setIndices(keep); return keep.length / 3;
}

/** A cool edge on a stand-in's one shared material. */
export function stormRim(m: StandardMaterial): void {
  const f = new FresnelParameters(); f.isEnabled = true; f.bias = 0.25; f.power = 2.2; f.leftColor = new Color3(0.62, 0.80, 1).scale(FIGHT.rim); f.rightColor = m.emissiveColor.clone();
  m.emissiveColor = Color3.White(); m.emissiveFresnelParameters = f;
}

/** The court's light, following the fight: `foe` where the biggest foe stands (else the storm's middle). */
export function mountFightLight(scene: Scene, court: Material): { sync(storm: { x: number; z: number; r: number } | null, foe: { x: number; z: number } | null, dt: number): void; dispose(): void } {
  const p = new StormCourtPlugin(court); p.isEnabled = true;
  const depth = () => (scene as unknown as { geometryBufferRenderer?: { renderTransparentMeshes: boolean } | null }).geometryBufferRenderer;
  return {
    dispose() { const g = depth(); if (g) g.renderTransparentMeshes = true; },
    sync(st, foe, dt) {
      const g = depth(); if (g?.renderTransparentMeshes) g.renderTransparentMeshes = false;
      p.zone[3] += ((st ? (foe ? 1 : FIGHT.alone) : 0) - p.zone[3]) * Math.min(1, dt * 2);
      if (!st) return;
      p.zone[0] = st.x; p.zone[1] = st.z; p.zone[2] = st.r;
      const c = scene.activeCamera?.globalPosition, x = foe?.x ?? st.x, z = foe?.z ?? st.z; if (!c) return;
      const dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1; p.lamp[0] = x + (dx / l) * FIGHT.behindM; p.lamp[1] = FIGHT.upM; p.lamp[2] = z + (dz / l) * FIGHT.behindM;
    },
  };
}
