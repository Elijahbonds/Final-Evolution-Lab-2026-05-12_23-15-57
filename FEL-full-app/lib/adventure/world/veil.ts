/**
 * THE CLOUD BETWEEN TWO PLACES (lane/travel, world.seams): a soft bank round the camera that hides the place and never you. One mesh, one draw call,
 * built the first time it is needed and gone when the air is clear. The next place starts with the same bank, so the change of place is not seen;
 * its colour goes from the air you leave to the air you come into. Streaks of it pass you at your own pace: you are always moving.
 */
import { DynamicTexture, Mesh, MeshBuilder, Material, StandardMaterial, Color3, Texture, type Scene } from '@babylonjs/core';

/** Metres past you, as the camera sees it: you are always in front of the cloud and the place always behind it. [TUNE] */
export const PAST_M = 7;
type Rgb = readonly [number, number, number];

export class Veil {
  private mesh: Mesh | null = null;
  private mat: StandardMaterial | null = null;
  private tex: DynamicTexture | null = null;
  constructor(private readonly scene: Scene) {}

  /** `k` 0 clear .. 1 nothing but cloud; `far` metres from the camera to you; `drift` metres flown since the last frame; `mix` 0 this place's air .. 1 the other's. */
  frame(k: number, at: { x: number; y: number; z: number }, far: number, drift: number, air: Rgb, other: Rgb, mix: number): void {
    if (k <= 0.001) { this.clear(); return; }
    const m = this.mesh ?? this.build(), mat = this.mat!, tex = this.tex!;
    m.isVisible = true;
    m.position.set(at.x, at.y, at.z);
    m.scaling.setAll(far + PAST_M);
    mat.alpha = Math.min(0.998, k * 1.02);   // never a whole 1: that would draw it with the solid things, under them
    mat.emissiveColor.set(air[0] + (other[0] - air[0]) * mix, air[1] + (other[1] - air[1]) * mix, air[2] + (other[2] - air[2]) * mix);
    tex.vOffset = (tex.vOffset + drift * 0.016) % 1;
    tex.uOffset = (tex.uOffset + drift * 0.002) % 1;
  }

  clear(): void { if (this.mesh) this.mesh.isVisible = false; }

  private build(): Mesh {
    const s = this.scene;
    const tex = (this.tex = new DynamicTexture('seam_cloud', { width: 256, height: 256 }, s, true));
    const g = tex.getContext() as unknown as CanvasRenderingContext2D;
    g.fillStyle = '#cfd2d8'; g.fillRect(0, 0, 256, 256);
    // soft puffs that wrap at every edge (a small fixed seed: the same bank everywhere)
    let t = 11; const rnd = (): number => { t = (t * 16807) % 2147483647; return t / 2147483647; };
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 12 + rnd() * 40, light = rnd() < 0.5;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        const p = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r), c = light ? '255,255,255' : '158,166,182';
        p.addColorStop(0, `rgba(${c},0.55)`); p.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = p; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r);
      }
    }
    tex.update();
    tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.uScale = 3; tex.vScale = 2;
    const mat = (this.mat = new StandardMaterial('seam_cloud', s));
    mat.disableLighting = true; mat.diffuseTexture = tex; mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black();
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND; mat.backFaceCulling = false; mat.fogEnabled = false; mat.disableDepthWrite = true;
    const m = (this.mesh = MeshBuilder.CreateSphere('seam_cloud', { diameter: 2, segments: 12, sideOrientation: Mesh.BACKSIDE }, s));
    m.material = mat; m.isPickable = false; m.applyFog = false; m.alphaIndex = 9000; m.infiniteDistance = false; m.alwaysSelectAsActiveMesh = true;
    m.metadata = { felNoFade: true, felNoInk: true };
    return m;
  }
  dispose(): void { this.mesh?.dispose(); this.mat?.dispose(); this.tex?.dispose(); this.mesh = null; this.mat = null; this.tex = null; }
}
