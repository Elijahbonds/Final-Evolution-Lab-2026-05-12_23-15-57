// models-p: the F11 diagnosis — every visible baked hair part, its geometry, skin and skeleton as they stand (window.__MP.diag()).
import { EngineStore, Vector3, type AbstractMesh, type Mesh } from '@babylonjs/core';

function diag(): unknown[] {
  const scene = EngineStore.LastCreatedScene;
  if (!scene) return [];
  return scene.meshes.filter((m) => /^Hair_/.test(m.name) && m.isVisible && m.isEnabled() && m.getTotalVertices() > 0).map((am: AbstractMesh) => {
    const m = am as Mesh;
    const P = m.getVerticesData('position') ?? [], mi = m.getVerticesData('matricesIndices') ?? [], mw = m.getVerticesData('matricesWeights') ?? [];
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
    const sk = m.skeleton;
    const bones = new Map<string, number>();
    for (let v = 0; v < mi.length; v += 4) for (let k = 0; k < 4; k++) if (mw[v + k] > 0.05) { const n = sk?.bones[mi[v + k]]?.name ?? `#${mi[v + k]}`; bones.set(n, (bones.get(n) ?? 0) + 1); }
    const head = sk?.bones.find((b) => b.name === 'Head');
    const headTn = head?.getTransformNode();
    const wm = m.computeWorldMatrix(true);
    return {
      name: m.name, geo: m.geometry?.uniqueId, geoUsers: m.geometry?.meshes.length, verts: P.length / 3,
      localBox: [lo.map((x) => +x.toFixed(3)), hi.map((x) => +x.toFixed(3))],
      bones: Object.fromEntries(bones), skel: sk?.uniqueId, skelBones: sk?.bones.length, skelDisposed: (sk as unknown as { _isDisposed?: boolean })?._isDisposed ?? null,
      headNodeY: headTn ? +headTn.getAbsolutePosition().y.toFixed(3) : null, headNode: headTn?.name ?? null, headNodeDisposed: headTn?.isDisposed() ?? null,
      inv: head ? head.getAbsoluteInverseBindMatrix().m.slice(12, 15).map((x) => +x.toFixed(3)) : null,
      parent: m.parent?.name ?? null, pos: m.position.asArray().map((x) => +x.toFixed(3)), scl: m.scaling.asArray().map((x) => +x.toFixed(3)),
      worldT: Vector3.TransformCoordinates(Vector3.Zero(), wm).asArray().map((x) => +x.toFixed(3)),
      morph: m.morphTargetManager?.numTargets ?? 0, gpuSkin: m.computeBonesUsingShaders, boneTex: sk?.useTextureToStoreBoneMatrices ?? null, sameSkelAsBody: null as null | boolean, mat: m.material?.name, layer: m.layerMask,
    };
  });
}
/** every skinned part Babylon has moved to CPU skinning (a failed shader's fallback), with how many meshes share its geometry */
function cpuSkinned(): unknown[] {
  const scene = EngineStore.LastCreatedScene;
  if (!scene) return [];
  return scene.meshes.filter((m) => m.skeleton && !m.computeBonesUsingShaders).map((m) => ({ name: m.name, mat: m.material?.name ?? null, geoUsers: (m as Mesh).geometry?.meshes.length ?? 0 }));
}
(window as unknown as { __MP: unknown }).__MP = { diag, cpuSkinned };
