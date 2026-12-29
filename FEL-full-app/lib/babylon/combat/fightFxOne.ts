// lane/fight-b (perf.fightPhoneOneFx, phone only): the chi auras and the floor marks in two draws. combatFx draws each aura as a column and a
// light pool, each shockwave as a ring and each slam's crack as a decal, every one a mesh with its own material: two lit fighters, a ring and
// three cracks are eight draws. Here the additive ones (columns, pools, rings) are ONE mesh on one painted sheet and the cracks ONE mesh on
// their own texture. Nothing about them changes: combatFx keeps moving, fading and tinting its own meshes, which only stop being drawn
// (isVisible false), and this copies their corners, tint and strength every tick. Additive light adds up the same in any order.
//
// One difference, by design invisible: the column's ribbons drift by turning the column instead of sliding its texture, because a sheet
// cannot slide one of its pictures. The turn is the old turn plus the slide's own speed (AURA_TURN), so they cross the view at the old pace.
import { BoundingInfo, Color3, Matrix, Mesh, StandardMaterial, Vector3, VertexBuffer, VertexData, type Scene, type Texture } from '@babylonjs/core';

/** The column's turn, rad/s: combatFx's 1.1 and its texture slide (0.35 of a turn a second). */
export const AURA_TURN = 1.1 + 0.35 * Math.PI * 2;
/** Where each picture sits on the sheet, in texture space (v up): u0, v0, u1, v1, held 2 px inside so the mips do not bleed. */
export const SHEET = { w: 256, h: 512, column: [2 / 256, 0.5 + 2 / 512, 254 / 256, 1 - 2 / 512], pool: [2 / 256, 0.25 + 2 / 512, 126 / 256, 0.5 - 2 / 512], ring: [130 / 256, 0.25 + 2 / 512, 254 / 256, 0.5 - 2 / 512] } as const;

export interface FxPiece { mesh: Mesh; mat: StandardMaterial; rect: readonly [number, number, number, number] | null }
export interface FxSheet { tick(): void; meshes: Mesh[]; dispose(): void }

/** One drawn mesh standing for `pieces`: their world corners, tint (emissive) and strength (alpha) copied each tick; a piece that is off is
 *  folded to a point. The pieces are no longer drawn themselves. `uncast` keeps the mesh out of the shadow map. */
export function mountFxSheet(scene: Scene, name: string, pieces: readonly FxPiece[], mat: StandardMaterial, uncast: (m: Mesh) => void): FxSheet {
  const slots = pieces.map((p) => ({ p, src: p.mesh.getVerticesData(VertexBuffer.PositionKind)!, n: p.mesh.getTotalVertices(), at: 0 }));
  let verts = 0; const idx: number[] = [], uvs: number[] = [];
  for (const s of slots) {
    s.at = verts;
    const uv = s.p.mesh.getVerticesData(VertexBuffer.UVKind)!, r = s.p.rect ?? [0, 0, 1, 1];
    for (let v = 0; v < s.n; v++) uvs.push(r[0] + uv[v * 2] * (r[2] - r[0]), r[1] + uv[v * 2 + 1] * (r[3] - r[1]));
    for (const i of s.p.mesh.getIndices()!) idx.push(s.at + i);
    verts += s.n; s.p.mesh.isVisible = false;
  }
  const P = new Float32Array(verts * 3), C = new Float32Array(verts * 4);
  const one = new Mesh(name, scene), data = new VertexData();
  data.positions = P; data.colors = C; data.uvs = uvs; data.indices = idx; data.applyToMesh(one, true);
  one.useVertexColors = true; one.hasVertexAlpha = true; one.material = mat; one.isPickable = false; one.setEnabled(false); uncast(one);
  const q = new Vector3(), v3 = new Vector3(), lo = new Vector3(), hi = new Vector3();
  return {
    meshes: [one],
    tick() {
      let any = false; lo.setAll(Infinity); hi.setAll(-Infinity);
      for (const s of slots) {
        const on = s.p.mesh.isEnabled() && s.p.mat.alpha > 0;
        if (!on) { P.fill(0, s.at * 3, (s.at + s.n) * 3); C.fill(0, s.at * 4, (s.at + s.n) * 4); continue; }
        any = true;
        const W: Matrix = s.p.mesh.computeWorldMatrix(true), e = s.p.mat.emissiveTexture ? WHITE : s.p.mat.emissiveColor, a = s.p.mat.alpha;
        for (let v = 0; v < s.n; v++) {
          v3.set(s.src[v * 3], s.src[v * 3 + 1], s.src[v * 3 + 2]); Vector3.TransformCoordinatesToRef(v3, W, q);
          const i = (s.at + v) * 3, c = (s.at + v) * 4;
          P[i] = q.x; P[i + 1] = q.y; P[i + 2] = q.z; C[c] = e.r; C[c + 1] = e.g; C[c + 2] = e.b; C[c + 3] = a;
          lo.minimizeInPlace(q); hi.maximizeInPlace(q);
        }
      }
      if (one.isEnabled() !== any) one.setEnabled(any);
      if (!any) return;
      for (const s of slots) if (!s.p.mesh.isEnabled()) for (let v = s.at; v < s.at + s.n; v++) { P[v * 3] = lo.x; P[v * 3 + 1] = lo.y; P[v * 3 + 2] = lo.z; }   // (a folded piece sits on a live corner, never at the world's middle)
      one.updateVerticesData(VertexBuffer.PositionKind, P); one.updateVerticesData(VertexBuffer.ColorKind, C);
      one.setBoundingInfo(new BoundingInfo(lo, hi, one.getWorldMatrix()));
    },
    dispose() { one.dispose(); mat.dispose(); },
  };
}
const WHITE = Color3.White();

/** The sheet's glow: unlit and additive, its colour and strength the vertices'. */
export function sheetGlow(scene: Scene, name: string, tex: Texture): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true; m.emissiveColor = Color3.White(); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black();
  m.opacityTexture = tex; m.backFaceCulling = false; m.alphaMode = 1; m.disableDepthWrite = true;   // (1 = Engine.ALPHA_ADD, glowMat's)
  return m;
}
