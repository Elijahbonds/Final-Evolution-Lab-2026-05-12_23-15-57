// lane/workout-moves: how much room a closed hand leaves for the bar, on the real kit bodies (the nearest skin to the bar's own line, cm).   npx tsx …/grip.ts
import { Vector3, VertexBuffer } from '@babylonjs/core';
import { findBone } from '../../../lib/babylon/anim/boneLookup';
import { GRIP_AT, closeHand, handFrame } from '../../../lib/babylon/library/heldGear';
import { BODY_LIST, loadRig } from '../library-audit/rig';
(async () => {
  for (const b of BODY_LIST) {
    const { scene } = await loadRig(b), mesh = scene.meshes.filter((m) => m.skeleton && /^body|skin/i.test(m.name)).sort((x, y) => y.getTotalVertices() - x.getTotalVertices())[0], sk = mesh.skeleton!;
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind)!, J = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind)!, W = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind)!;
    const at = (n: string) => Vector3.TransformCoordinates(Vector3.Zero(), findBone(sk, n)!.getAbsoluteInverseBindMatrix().clone().invert());
    for (const s of ['Left', 'Right']) {
      const up = at('Head').subtract(at('Hips')), a = at('RightHand').subtract(at('RightForeArm')).normalize(); up.subtractInPlace(a.scale(Vector3.Dot(up, a))).normalize();
      const h = handFrame(pos, J, W, findBone(sk, `${s}Hand`)!.getIndex(), at(`${s}Hand`), up)!, out = Array.from(pos); closeHand(pos, out, h);
      const c = h.at.add(h.along.scale(h.len * GRIP_AT.along)).add(h.palm.scale(h.len * GRIP_AT.palm)); let near: [number, number, number, number][] = [];
      for (const v of h.verts) { const q = new Vector3(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]).subtract(c), x = Vector3.Dot(q, h.along), y = Vector3.Dot(q, h.palm); near.push([Math.hypot(x, y) / h.len, x / h.len, y / h.len, Vector3.Dot(q, h.thumb) / h.len]); }
      near.sort((x, y) => x[0] - y[0]); const cm = (x: number) => (x * 20).toFixed(1);
      console.log(b, s, 'hand', h.len.toFixed(3), 'nearest (cm for a 20 cm hand; along, palm, thumb side):', near.slice(0, 4).map((x) => x.map(cm).join(' ')).join(' | '), 'under 1.4 cm:', near.filter((x) => x[0] * 20 < 1.4).length, 'of', near.length);
    }
  }
  process.exit(0);
})();
