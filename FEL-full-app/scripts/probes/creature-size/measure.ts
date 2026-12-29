// CREATURE-SIZE (lane/creature-size, 2026-12-23): how big each road creature and story foe reads at play distance, with no browser: the
// same builders the modes call, on Babylon's null engine, through the models-audit gallery's own phone play camera (390 x 844; the story's
// follow camera, 8.2 m out, beta 1.17, the subject turned 30 degrees; scripts/probes/models-audit/gallery-entry.ts view 'play').
//   npx tsx scripts/probes/creature-size/measure.ts [<feel json for the new side>]
// Per subject, the old stand-in (both art switches 0) and the new body (both 1):
//   box     the gallery's ruler (its subjectPx): the old stand-in by its meshes' bounding boxes (over-reads a rounded shape), a baked body
//           by its vertices as drawn
//   h / w   the drawn vertices' height and width on the screen (CSS px), what the eye sees
//   area    the silhouette's filled area (px²): how solid it reads
//   top / bottom / reach    metres: the highest and lowest vertex, the furthest from the axis; out = how far past the solid's radius
import { FreeCamera, ArcRotateCamera, Matrix, NullEngine, Scene, Vector3, VertexBuffer, Viewport, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import type { AdventureActor, PartnerDef } from '../../../lib/babylon/adventure/contracts';
import { buildMonsterBody, type PlaceholderBody } from '../../../lib/babylon/adventure/world/view';
import { partnerCreatureBody, zoneCreatureBody } from '../../../lib/babylon/adventure/world/creatureBody';
import { MONSTERS } from '../../../lib/babylon/adventure/combat/monsters/defs';
import { PLACEHOLDER_BOSS } from '../../../lib/babylon/adventure/combat/bosses/defs';
import { CHAMPION, WISP } from '../../../lib/babylon/adventure/world/ch1/bestiary';
import { ZONE_CREATURES } from '../../../lib/adventure/coast/zoneCreatures';

const W = 390, H = 844;
const EXTRA: Record<string, number> = JSON.parse(process.argv[2] ?? '{}');
const YAWS = [30];

interface Shot { box: number; h: number; w: number; area: number; top: number; bottom: number; reach: number }
function measure(sc: Scene, cam: ArcRotateCamera, b: PlaceholderBody): Shot {
  const vp = new Viewport(0, 0, W, H), I = Matrix.Identity();
  const drawn = (m: AbstractMesh): Vector3[] => { const p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.computeWorldMatrix(true), out: Vector3[] = []; for (let i = 0; i < p.length; i += 3) out.push(Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), w)); return out; };
  b.root.rotation.y = 0; b.root.computeWorldMatrix(true); sc.render(); sc.render();
  let top = -Infinity, bottom = Infinity, reach = 0;
  for (const m of b.meshes) for (const v of drawn(m)) { top = Math.max(top, v.y); bottom = Math.min(bottom, v.y); reach = Math.max(reach, Math.hypot(v.x, v.z)); }
  const minY = Math.min(0, bottom), midY = (top + minY) / 2;
  const out: Shot = { box: 0, h: 0, w: 0, area: 0, top, bottom, reach };
  for (const yaw of YAWS) {
    b.root.rotation.y = (yaw * Math.PI) / 180;
    cam.alpha = Math.PI / 2; cam.beta = 1.17; cam.radius = 8.2; cam.target.set(0, Math.min(1.2, midY), 0);
    sc.render();
    const view = cam.getViewMatrix(true), proj = Matrix.PerspectiveFovLH(cam.fov, W / H, cam.minZ, cam.maxZ, true), tm = view.multiply(proj);
    const px = (v: Vector3) => Vector3.Project(v, I, tm, vp);
    let mnY = Infinity, mxY = -Infinity, mnX = Infinity, mxX = -Infinity, bMn = Infinity, bMx = -Infinity;
    const grid = new Uint8Array(W * H);
    for (const m of b.meshes) {
      const ps = drawn(m).map(px), ix = m.getIndices()!;
      for (const p of ps) { mnY = Math.min(mnY, p.y); mxY = Math.max(mxY, p.y); mnX = Math.min(mnX, p.x); mxX = Math.max(mxX, p.x); }
      if (m.metadata?.felBaked) for (const p of ps) { bMn = Math.min(bMn, p.y); bMx = Math.max(bMx, p.y); }
      else { m.computeWorldMatrix(true); m.refreshBoundingInfo({}); for (const c of m.getBoundingInfo().boundingBox.vectorsWorld) { const p = px(c); bMn = Math.min(bMn, p.y); bMx = Math.max(bMx, p.y); } }
      for (let i = 0; i < ix.length; i += 3) {
        const A = ps[ix[i]], B = ps[ix[i + 1]], C = ps[ix[i + 2]];
        const d = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
        if (Math.abs(d) < 1e-9) continue;
        for (let y = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))); y <= Math.min(H - 1, Math.ceil(Math.max(A.y, B.y, C.y))); y++)
          for (let x = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))); x <= Math.min(W - 1, Math.ceil(Math.max(A.x, B.x, C.x))); x++) {
            const qx = x + 0.5, qy = y + 0.5;
            const u = ((qx - A.x) * (C.y - A.y) - (C.x - A.x) * (qy - A.y)) / d, v = ((B.x - A.x) * (qy - A.y) - (qx - A.x) * (B.y - A.y)) / d;
            if (u >= 0 && v >= 0 && u + v <= 1) grid[y * W + x] = 1;
          }
      }
    }
    out.box = bMx - bMn; out.h = mxY - mnY; out.w = mxX - mnX; let n = 0; for (const g of grid) n += g; out.area = n;
  }
  return out;
}

const actor = (id: string, r: number, h: number, element: string | null = null): AdventureActor => ({ id, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, grounded: true, radius: r, height: h, stats: { hp: { cur: 100, max: 100 }, element } } as unknown as AdventureActor);
const pup = (species: string, stage: number): PartnerDef => ({ id: species, kind: 'creature', name: 'P', element: species === 'strideraptor' ? 'wind' : species === 'gardenite' ? 'earth' : 'fire', creature: { speciesId: species, stage } } as unknown as PartnerDef);
type Sub = [string, number, (sc: Scene) => PlaceholderBody, Record<string, number>?];
const subs: Sub[] = [];
for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) for (const st of [0, 1, 2]) subs.push([`partner ${sp} s${st}`, 0.4, (sc) => partnerCreatureBody(sc, actor('p', 0.4, 1.8), pup(sp, st), st, null), { 'art.kaelorLine': 0 }]);
for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) subs.push([`partner ${sp} s2 kaelor`, 0.4, (sc) => partnerCreatureBody(sc, actor('p', 0.4, 1.8), pup(sp, 2), 2, null), { 'art.kaelorLine': 1 }]);
for (const sp of ['cinderpup', 'strideraptor', 'gardenite']) subs.push([`BR partner ${sp} s2`, 0.5, (sc) => partnerCreatureBody(sc, actor('p', 0.5, 1.4), pup(sp, 2), 2, null), { 'art.kaelorLine': 0 }]);
for (const z of ZONE_CREATURES) subs.push([`coast ${z.id} s${z.stage}`, 0.4, (sc) => zoneCreatureBody(sc, { id: `coast_c_${z.id}` } as AdventureActor, z.id, z.element, z.stage)]);
for (const k of ['brute', 'skitter', 'caster', 'flyer', 'swarm'] as const) subs.push([k, MONSTERS[k].radius, (sc) => buildMonsterBody(sc, actor(k, MONSTERS[k].radius, MONSTERS[k].height, MONSTERS[k].element), k)]);
subs.push(['glint', WISP.radius, (sc) => buildMonsterBody(sc, actor('g', WISP.radius, WISP.height, 'light'), 'flyer')]);
subs.push(['stonebanner', CHAMPION.radius, (sc) => buildMonsterBody(sc, actor('c', CHAMPION.radius, CHAMPION.height, null), 'brute')]);
subs.push(['stillwarden', PLACEHOLDER_BOSS.radius, (sc) => buildMonsterBody(sc, actor('b', PLACEHOLDER_BOSS.radius, PLACEHOLDER_BOSS.height, 'earth'), 'boss')]);

setFeelUser(true); setFeelSession(null);
const run = (s: Sub, on: number): Shot => {
  const f = { ...(s[3] ?? {}), ...(on ? EXTRA : {}), 'art.creatureBodyV1': on, 'art.foeBodiesV1': on };
  for (const [k, v] of Object.entries(f)) setFeelOverride(k, v);
  const e = new NullEngine({ renderWidth: W, renderHeight: H, textureSize: 256, deterministicLockstep: false, lockstepMaxSteps: 1 });
  const sc = new Scene(e); const cam = new ArcRotateCamera('cam', Math.PI / 2, 1.17, 8.2, new Vector3(0, 0.6, 0), sc); cam.minZ = 0.05; sc.activeCamera = cam; void FreeCamera;
  const b = s[2](sc);
  const r = measure(sc, cam, b);
  b.dispose(); sc.dispose(); e.dispose();
  for (const k of Object.keys(f)) resetFeelOverride(k);
  return r;
};
const n = (x: number, d = 0): string => x.toFixed(d).padStart(d ? 6 : 5);
console.log('subject'.padEnd(28), '| old: box     h     w   area    top bottom  reach    | new: box     h     w   area    top bottom  reach    | new/old: box    h    w  area');
for (const s of subs) {
  const o = run(s, 0), w = run(s, 1);
  const c = (x: Shot) => `${n(x.box)} ${n(x.h)} ${n(x.w)} ${n(x.area).padStart(6)} ${n(x.top, 2)} ${n(x.bottom, 2)} ${n(x.reach, 2)}`;
  console.log(s[0].padEnd(28), '|    ', c(o), '  |    ', c(w), '  |        ', [w.box / o.box, w.h / o.h, w.w / o.w, w.area / o.area].map((q) => q.toFixed(2)).join(' '));
}
export type { TransformNode };
