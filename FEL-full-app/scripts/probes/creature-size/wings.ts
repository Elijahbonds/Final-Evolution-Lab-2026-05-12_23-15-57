// CREATURE-SIZE (lane/creature-size, 2026-12-23): the grown partner's wings on the road, every species and Kaelor finish: the body's height,
// the farthest any vertex stands from its axis at rest (the capsule limit is 1.05 m), and the wing's own size against the size
// lane/kaelor-wings shipped it at (1 = the same). H=1.4 for a Battle Royale summon.   npx tsx scripts/probes/creature-size/wings.ts
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import type { AdventureActor, PartnerDef } from '../../../lib/babylon/adventure/contracts';
import { buildRoadCreatureBody, partnerRoadSpec } from '../../../lib/babylon/adventure/world/creatureBody';
import { KAELOR_FINISHES } from '../../../lib/sanctuary/kaelorLine';

setFeelUser(true); setFeelSession(null); setFeelOverride('art.creatureBodyV1', 1); setFeelOverride('art.kaelorLine', 1);
const H = Number(process.env.H ?? 1.8);
const LINE = { ember: 'war', sand: 'swift', tide: 'sage' } as Record<string, 'war' | 'swift' | 'sage'>;
const sc = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 3, -14), sc);
for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) for (const f of KAELOR_FINISHES) {
  const def = { kind: 'creature', element: 'fire', name: 'P', creature: { speciesId: sp, stage: 2 } } as unknown as PartnerDef;
  const a = { id: `k_${sp}_${f}`, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: 0.4, height: H } as unknown as AdventureActor;
  const b = buildRoadCreatureBody(sc, a, { ...partnerRoadSpec(def, null), branch: LINE[f] ?? null, kaelor: { opened: ['ember', 'sand', 'tide', 'court'] } } as never, 2);
  sc.render();
  const m = b.meshes[0], p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true);
  let r = 0, top = 0;
  for (let i = 0; i < p.length; i += 3) { const v = Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w); r = Math.max(r, Math.hypot(v.x, v.z)); top = Math.max(top, v.y); }
  const s = b.garden.root.scaling;
  console.log(`${sp.padEnd(13)} ${f.padEnd(6)} body x${s.x.toFixed(2)} / y${s.y.toFixed(2)} | top ${top.toFixed(3)} m | reach ${r.toFixed(3)} m | wing x${(b.garden.wings[0].scaling.x * s.x).toFixed(3)} of its size today${b.garden.tail ? ` | tail x${(b.garden.tail.scaling.x * s.x).toFixed(3)}` : ''}`);
  b.dispose();
}
