// KAELOR-WINGS (lane/kaelor-wings): quick NullEngine numbers, no browser: the trimmed garden partner's meshes per species and finish, and
// the road body's reach and top (the capsule: 1.05 m, 1.8 m). Run: npx tsx scripts/probes/kaelor-wings/measure.ts
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AdventureActor } from '@/lib/babylon/adventure/contracts';
import { setFeelOverride, setFeelUser, setFeelSession } from '@/lib/feel-panel/feel';
import { buildGardenBody, animateBody } from '@/lib/sanctuary/body';
import { KAELOR_FINISHES } from '@/lib/sanctuary/kaelorLine';
import { buildRoadCreatureBody, partnerRoadSpec } from '@/lib/babylon/adventure/world/creatureBody';

setFeelUser(true); setFeelSession(null);
const sc = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 2, -8), sc);
const LINE: Record<string, 'war' | 'swift' | 'sage' | null> = { ember: 'war', sand: 'swift', tide: 'sage', court: null };
let n = 0;
for (const shape of ['quad', 'strider', 'round'] as const) {
  const plain = buildGardenBody(sc, { id: `p${n++}`, shape, element: 'fire', stage: 2, branch: 'war', trim: true, reads: false });
  const row: string[] = [`${shape} off(war)=${plain.meshes.length}`];
  plain.dispose();
  for (const f of KAELOR_FINISHES) {
    const g = buildGardenBody(sc, { id: `m${n++}`, shape, element: 'fire', stage: 2, branch: LINE[f], trim: true, reads: false, kaelor: { opened: KAELOR_FINISHES } });
    row.push(`${f}=${g.meshes.length}`);
    g.dispose();
  }
  console.log(row.join('  '));
}
setFeelOverride('art.creatureBodyV1', 1); setFeelOverride('art.kaelorLine', 1);
for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) {
  const def = { kind: 'creature', element: 'fire', name: 'P', creature: { speciesId: sp, stage: 2 } } as never;
  const row: string[] = [sp];
  for (const f of KAELOR_FINISHES) {
    const spec = { ...partnerRoadSpec(def, null), branch: LINE[f], kaelor: { opened: KAELOR_FINISHES } };
    const a = { id: `r_${sp}_${f}`, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: 0.4, height: 1.8 } as unknown as AdventureActor;
    const body = buildRoadCreatureBody(sc, a, spec, 2);
    sc.render();
    const p = body.meshes[0].getVerticesData(VertexBuffer.PositionKind)!;
    let r = 0, top = 0;
    for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); }
    const s = body.garden.root.scaling.y;
    row.push(`${f} reach ${(r * s).toFixed(3)} top ${(top * s).toFixed(3)} meshes ${body.meshes.length} v ${body.meshes[0].getTotalVertices()}`);
    body.dispose();
  }
  console.log(row.join(' | '));
}
void animateBody;
