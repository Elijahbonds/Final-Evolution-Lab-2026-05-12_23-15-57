/** SEA GLASS, drawn (open-world pass, phase 7; zoneFinds.ts is the data): ONE mesh, a thin instance per piece still to find —
 *  a small eight-sided gem, turning and bobbing at knee height, unlit so it reads against sand and through shallow water. */
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, type Scene } from '@babylonjs/core';
import { SEA_Y } from './zoneLayout';
import { hasFound, type Find } from './zoneFinds';

/** [TUNE], unseen: the gem's size (m), how high it floats over the ground or the water (m), its turn (rad/s) and bob (m). */
export const GEM = { size: 0.42, upM: 0.75, spin: 1.6, bobM: 0.1, color: '#5EEAD4' } as const;

export class FindsView {
  readonly mesh: Mesh;
  private readonly mat: StandardMaterial;
  private left: Find[] = [];
  private buf = new Float32Array(16);
  private t = 0;
  private readonly m = new Matrix(); private readonly q = new Quaternion(); private readonly sc = new Vector3(); private readonly at = new Vector3();
  constructor(scene: Scene, private readonly finds: readonly Find[], mask: number) {
    this.mesh = MeshBuilder.CreatePolyhedron('coast_glass', { type: 1, size: 1 }, scene);   // an octahedron: 8 triangles
    this.mat = new StandardMaterial('coast_glass_mat', scene);
    this.mat.disableLighting = true; this.mat.emissiveColor = Color3.FromHexString(GEM.color); this.mat.alpha = 0.92;
    this.mesh.material = this.mat; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true;   // instances all over the zone
    this.setFound(mask);
  }

  get shown(): number { return this.left.length; }

  /** The pieces still to find are the ones drawn. */
  setFound(mask: number): void {
    this.left = this.finds.filter((f) => !hasFound(mask, f.bit));
    this.buf = new Float32Array(Math.max(1, this.left.length) * 16);
    this.mesh.thinInstanceSetBuffer('matrix', this.buf, 16, false);
    this.mesh.thinInstanceCount = this.left.length;
    this.mesh.setEnabled(this.left.length > 0);
    this.frame(0);
  }

  frame(dt: number): void {
    this.t += dt;
    if (!this.left.length) return;
    this.left.forEach((f, i) => {
      Quaternion.RotationYawPitchRollToRef(this.t * GEM.spin + f.bit, 0, 0, this.q);
      this.sc.setAll(GEM.size / 2);
      // over the ground, or over the water where the piece lies in the shallows
      this.at.set(f.x, Math.max(f.y, SEA_Y) + GEM.upM + Math.sin(this.t * 2 + f.bit) * GEM.bobM, f.z);
      Matrix.ComposeToRef(this.sc, this.q, this.at, this.m);
      this.m.copyToArray(this.buf, i * 16);
    });
    this.mesh.thinInstanceBufferUpdated('matrix');
  }

  dispose(): void { this.mesh.dispose(); this.mat.dispose(); }
}
