/**
 * ENV · WEATHER — the rain (lane/env-weather, 2026-12-15; env.rainFx). Babylon.
 *
 * WHY NOT PARTICLES: the phone rows have no room for them — `venice_hub` allows 0 live particles, `adventure-story` 80 with 48 in use —
 * and WeatherFx's camera emitter is 500 on a phone. So the rain is a SHEET: an open cylinder (or two, on desktop and TV) round the
 * camera, its streaks drawn by the fragment shader from a hash per column (no texture: 0 MB; no particle; one draw a layer). The
 * streaks fall on the shader's clock and slant with the storm's wind; the sheet fades at its top and foot so its edge never shows.
 * Near things hide the rain behind them (it tests depth, never writes it). Its name starts with '__': never a shadow caster, never
 * baked, never scanned as scenery.
 */
import { Color3, Effect, Mesh, MeshBuilder, ShaderMaterial, type Scene } from '@babylonjs/core';
import { RAIN } from './plan';

const SHADER = 'felEnvRain';
const VERT = `precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main() { vUV = uv; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
// three drops a column, each its own phase, speed, length and place across the column; a slant shifts the columns with height
const FRAG = `precision highp float;
varying vec2 vUV;
uniform float time; uniform float alpha; uniform float cols; uniform float speed; uniform float slant; uniform float seed;
uniform vec3 tint;
float h(float n) { return fract(sin(n * 12.9898 + seed) * 43758.5453); }
void main() {
  float u = vUV.x * cols + vUV.y * slant * cols;
  float c = floor(u), fx = fract(u);
  float a = 0.0;
  for (int k = 0; k < 3; k++) {
    float kk = float(k);
    float rr = h(c * 3.1 + kk * 17.0);
    float xo = 0.15 + 0.7 * h(c * 5.7 + kk * 3.0);
    float line = 1.0 - smoothstep(0.0, 0.028, abs(fx - xo));
    float v = fract(vUV.y * 2.0 + time * speed * (0.8 + 0.45 * rr) + rr);
    float len = 0.09 + 0.08 * h(c + kk * 9.0);
    float s = smoothstep(0.0, len * 0.25, v) * (1.0 - smoothstep(len * 0.25, len, v));
    a = max(a, line * s * (0.45 + 0.55 * rr));
  }
  float edge = smoothstep(0.0, 0.18, vUV.y) * (1.0 - smoothstep(0.7, 1.0, vUV.y));
  gl_FragColor = vec4(tint, a * alpha * edge);
}`;

export interface RainSheet {
  /** Follow the camera; `alpha` 0 hides the sheet (not drawn). */
  update(dt: number, cam: { x: number; y: number; z: number }, alpha: number, storm: number): void;
  freeze(f: boolean): void;
  readonly meshes: readonly Mesh[];
  dispose(): void;
}

/** The sheet for this tier, or null where the engine cannot take a GLSL shader material (WebGPU: the rain stays off). */
export function mountRain(scene: Scene, phone: boolean): RainSheet | null {
  const engine = scene.getEngine() as { isWebGPU?: boolean };
  if (engine.isWebGPU) { console.info('[FEL-WEATHER] rain sheet: off under WebGPU (a GLSL material)'); return null; }
  Effect.ShadersStore[`${SHADER}VertexShader`] = VERT;
  Effect.ShadersStore[`${SHADER}FragmentShader`] = FRAG;
  const specs = phone ? RAIN.layers.phone : RAIN.layers.desktop;
  const mats: ShaderMaterial[] = [];
  const meshes = specs.map((s, i) => {
    const m = MeshBuilder.CreateCylinder(`__envw_rain_${i}`, { height: s.h, diameter: s.r * 2, tessellation: phone ? 20 : 28, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const mat = new ShaderMaterial(`__envw_rain_mat_${i}`, scene, { vertex: SHADER, fragment: SHADER }, {
      attributes: ['position', 'uv'], uniforms: ['worldViewProjection', 'time', 'alpha', 'cols', 'speed', 'slant', 'seed', 'tint'], needAlphaBlending: true,
    });
    mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.alphaMode = 2;   // ALPHA_COMBINE
    mat.setFloat('cols', s.cols); mat.setFloat('seed', 1.7 + i * 3.1); mat.setFloat('speed', RAIN.speed * (i ? 0.85 : 1));
    mat.setColor3('tint', new Color3(0.78, 0.84, 0.9)); mat.setFloat('alpha', 0); mat.setFloat('time', 0); mat.setFloat('slant', 0);
    m.material = mat; m.isPickable = false; m.receiveShadows = false; m.doNotSyncBoundingInfo = true;
    m.alwaysSelectAsActiveMesh = true;   // it rides the camera: never culled by its own box
    m.setEnabled(false);
    mats.push(mat);
    return m;
  });
  let t = 0, frozen = false;
  return {
    meshes,
    update(dt, cam, alpha, storm) {
      if (!frozen) t += dt;
      const on = alpha > 0.002;
      meshes.forEach((m, i) => {
        if (m.isEnabled() !== on) m.setEnabled(on);
        if (!on) return;
        m.position.set(cam.x, cam.y + specs[i].h * 0.18, cam.z);
        const mat = mats[i];
        mat.setFloat('time', t % 1000);
        mat.setFloat('alpha', alpha * (i ? 0.7 : 1));
        mat.setFloat('slant', RAIN.slant * Math.max(0, Math.min(1, storm)) * 0.1);
      });
    },
    freeze(f) { frozen = f; },
    dispose() { for (const m of meshes) { try { m.dispose(false, true); } catch { /* gone with the scene */ } } },
  };
}
