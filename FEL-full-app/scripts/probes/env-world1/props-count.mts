// env-world1: how many dressing props World 1 carries, by model, and their vertices once merged (the phone's fold)
import * as dressNs from '../../../lib/babylon/adventure/world/dress.ts';
import * as w1Ns from '../../../lib/babylon/adventure/world/ch1/world1.ts';
const { dressPlan, DRESS_MODELS } = ((dressNs as any).default ?? dressNs) as typeof dressNs;
const { buildWorld1 } = ((w1Ns as any).default ?? w1Ns) as typeof w1Ns;
import { NodeIO } from '@gltf-transform/core';
const plan = dressPlan(buildWorld1());
const by: Record<string, number> = {};
for (const p of plan) by[p.model] = (by[p.model] ?? 0) + 1;
const io = new NodeIO();
let total = 0;
for (const [m, n] of Object.entries(by)) {
  const doc = await io.read(`public/models/props/nature/${(DRESS_MODELS as any)[m].file}`);
  let v = 0; const mats = new Set<string>();
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) { v += prim.getAttribute('POSITION')!.getCount(); mats.add(prim.getMaterial()?.getName() ?? '?'); }
  total += v * n;
  console.log(m, 'x', n, 'verts', v, 'mats', [...mats].join(','));
}
console.log('total verts merged', total);
