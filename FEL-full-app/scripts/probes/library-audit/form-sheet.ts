// lane/workout-moves (2026-12-28): SEE A LOOP WITH WHAT IT STANDS ON AND WHAT IT HOLDS, without a browser. The library's kit body, the prop the
// stage draws (demo.ts PROP_SHAPES), the hands closed and the gear carried (lib/babylon/library/heldGear.ts), a row a loop.
//   npx tsx scripts/probes/library-audit/form-sheet.ts <out.bin> [male|female] "<clip>[:frames][@gear]" …     gear: bar handle dumbbells kettlebells
// Or an exercise by its id, with the machine, cable or sled it is joined to (rigs.ts): "#tire-flip:4"; "#squat:4!partner" or "!anchor" shows its long-band way.
//   python3 scripts/probes/library-audit/form-raster.py <out.bin> <out.jpg> [yaw=60] [pitch=8] [cell=300] [cols=5] [height=2.2] [y=0]
import fs from 'node:fs';
import path from 'node:path';
import { Mesh, MeshBuilder, Quaternion, Vector3, VertexBuffer, type AbstractMesh } from '@babylonjs/core';
import { DEMO_PROPS, PROP_SHAPES } from '../../../lib/library/demo';
import { demoClipFor } from '../../../lib/library/demo';
import { handGear } from '../../../lib/library/heldGearKnob';
import { bandClip, rigFor } from '../../../lib/library/rigs';
import { gearFor } from '../../../lib/babylon/library/heldGear';
import { mountRig } from '../../../lib/babylon/library/rigDraw';
import { loadLibraryFiles } from '../../../lib/library/files';
import { bindFrame } from '../../../lib/babylon/anim/bindFrame';
import { loadRig, type Body } from './rig';

process.chdir(path.join(__dirname, '..', '..', '..'));
const SHOW = /^(Body|Hair_buzz|Hair_ponytail|Kit_shoes_shoes_evo|Kit_shorts_shorts_court|Kit_tops_top_bonds|eyes)/;
(async () => {
  const [out, ...rest] = process.argv.slice(2), body: Body = rest[0] === 'male' || rest[0] === 'female' ? (rest.shift() as Body) : 'male';
  const { scene, sk, build } = await loadRig(body), bf = bindFrame(sk);
  const held = await import('../../../lib/babylon/library/heldGear').then((m) => m.mountHeld(scene, { root: scene.rootNodes[0] as never, meshes: scene.meshes, skeleton: sk })).catch((e) => { if (!/find module/i.test(String(e))) console.error(String(e)); return null; });
  const parts = scene.meshes.filter((m): m is Mesh => m instanceof Mesh && !!m.skeleton && m.getTotalVertices() > 0 && (SHOW.test(m.name) || SHOW.test(m.parent?.name ?? '')));
  const chunks: Buffer[] = [], cells: { clip: string; t: number; mesh: { name: string; verts: number; tris: number }[] }[] = [];
  const put = (m: AbstractMesh, skinned: boolean, name: string) => {
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!, ix = m.getIndices()!, o = new Float32Array(pos.length), wm = m.computeWorldMatrix(true), v = new Vector3(), r = new Vector3();
    const w = skinned ? m.getVerticesData(VertexBuffer.MatricesWeightsKind)! : null, j = skinned ? m.getVerticesData(VertexBuffer.MatricesIndicesKind)! : null, mats = skinned ? m.skeleton!.getTransformMatrices(m as Mesh) : null;
    for (let i = 0; i < pos.length / 3; i++) {
      v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      if (skinned) { const a = v.clone(); v.setAll(0); for (let e = 0; e < 4; e++) { const k = w![i * 4 + e]; if (!k) continue; const q = j![i * 4 + e] * 16; v.x += k * (a.x * mats![q] + a.y * mats![q + 4] + a.z * mats![q + 8] + mats![q + 12]); v.y += k * (a.x * mats![q + 1] + a.y * mats![q + 5] + a.z * mats![q + 9] + mats![q + 13]); v.z += k * (a.x * mats![q + 2] + a.y * mats![q + 6] + a.z * mats![q + 10] + mats![q + 14]); } }
      Vector3.TransformCoordinatesToRef(v, wm, r); o[i * 3] = r.x; o[i * 3 + 1] = r.y; o[i * 3 + 2] = r.z;
    }
    chunks.push(Buffer.from(Uint32Array.from(ix).buffer), Buffer.from(o.buffer)); return { name, verts: pos.length / 3, tris: ix.length / 3 };
  };
  const rigs = mountRig(scene, sk), lib = rest.some((x) => x[0] === '#') ? loadLibraryFiles() : [];
  for (const spec of rest) {
    let clip: string, n = '5', gear: string | undefined, rig: ReturnType<typeof rigFor> = null;
    if (spec[0] === '#') {
      const [, id, k = '5', band] = /^#([a-z0-9-]+)(?::(\d+))?(?:!(anchor|partner))?$/.exec(spec)!, e = lib.find((x) => x.id === id); if (!e) { console.error('no entry', id); continue; }
      const own = demoClipFor(e), c = band ? bandClip(e, own) : own; if (!c) { console.error('no demo', id); continue; } clip = c; n = k; rig = rigFor(e, c, (band as never) ?? null); gear = band ? undefined : gearFor(c, handGear(e)) ?? undefined; console.error(id, clip, gear ?? '-', rig?.key ?? '-');
    } else { const m = /^([a-z0-9_]+)(?::(\d+))?(?:@(\w+))?$/.exec(spec)!; clip = m[1]; n = m[2] ?? '5'; gear = m[3]; }
    const g = build(clip); if (!g) { console.error('no clip', clip); continue; }
    rigs?.show(rig);
    held?.show(clip, (gear as never) ?? null);
    const box = DEMO_PROPS[clip] ? PROP_SHAPES[DEMO_PROPS[clip]].map((b, i) => { const m = b.ball ? MeshBuilder.CreateSphere(`prop${i}`, { diameter: b.h, segments: 12 }, scene) : b.cyl ? MeshBuilder.CreateCylinder(`prop${i}`, { height: b.w, diameter: b.h, tessellation: 20 }, scene) : MeshBuilder.CreateBox(`prop${i}`, { width: b.w, height: b.h, depth: b.d }, scene); m.position.set((b.x ?? 0), b.y, b.z); m.rotation.x = b.rx ?? 0; if (b.cyl) m.rotation.z = Math.PI / 2; return m; }) : [];
    for (let k = 0; k < +n; k++) {
      const f = g.from + ((g.to - g.from) * k) / Math.max(1, +n - 1);
      for (const [nd, b] of bf.bind) { nd.position.copyFrom(b.p); nd.rotationQuaternion = b.q.clone(); }
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(f) as Quaternion | Vector3; if (ta.animation.targetProperty === 'rotationQuaternion') ta.target.rotationQuaternion = (v as Quaternion).clone().normalize(); else ta.target.position = (v as Vector3).clone(); }
      scene.render(); sk.prepare(true);
      const mesh = parts.map((m) => put(m, true, SHOW.test(m.name) ? m.name : m.parent!.name));
      for (const m of box) mesh.push(put(m, false, 'prop'));
      for (const m of scene.meshes) if (/^(held|rig_)/.test(m.name) && m.isEnabled() && m.getTotalVertices()) mesh.push(put(m, false, m.name.startsWith('rig_') ? m.material!.name : m.name));
      cells.push({ clip, t: (f - g.from) / 30, mesh });
    }
    for (const m of box) m.dispose(); g.dispose();
  }
  fs.writeFileSync(out, Buffer.concat(chunks)); fs.writeFileSync(out + '.json', JSON.stringify(cells)); process.exit(0);
})();
