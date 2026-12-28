/**
 * THE COAST'S THINGS THAT BREAK, drawn and wired (lane/world-change, slice 4). The props are drawn by zoneView as before: this only says how
 * each stands now (gone, fallen, in pieces, growing). Two new draws: the crates and the ring's blocks, one mesh each, an instance a block.
 */
import { Color3, Matrix, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexBuffer, Mesh, type Scene } from '@babylonjs/core';
import { EffectsKit } from '@/lib/babylon/visual/EffectsKit';
import { BURN_SEC, Breaks, FALL_SEC, fallOf, type Thing } from '@/lib/adventure/change/breaks';
import { noise } from '@/lib/adventure/change/patch';
import { CRATE_ENERGY, ROOF_HALF, ROOF_ID, RUIN_AT, coastThings, inRing, inRuinWay, propId } from './zoneBreaks';
import type { PropCopy, ZoneView } from './zoneView';
import { terrainY, type PropPlace } from './zoneLayout';

export interface CoastBreaks { breaks: Breaks; frame(dt: number, tSec: number, me: { x: number; z: number }): void; dispose(): void }

export function mountCoastBreaks(scene: Scene, view: ZoneView['dressing'], o: { extraProps?: readonly PropPlace[]; give: (energy: number) => void; shake: (amp: number, ms: number) => void; bloomAt: (x: number, z: number) => void }): CoastBreaks {
  let now = 0, sec = 0, found = false;
  const at = new Vector3();
  const burst = (t: Thing, kind: 'dust' | 'sparks', k: number, tint: string, up = 0.5): void => { at.set(t.x, t.y + t.h * up, t.z); EffectsKit.burst(scene, at, kind, k, tint); };
  const breaks = new Breaks(coastThings(o.extraProps), (what, t) => {
    if (what === 'caught') { burst(t, 'sparks', 1.4, '#ff8a3d'); return; }
    if (what === 'grown') return;
    if (t.kind === 'ruin' && t.id !== ROOF_ID && Number(t.id.slice(4)) % 4) return;   // one puff for every four blocks
    if (t.kind === 'bush') burst(t, 'dust', 0.9, '#5a4a40', 0.3);
    else { burst(t, 'dust', t.kind === 'palm' ? 0.9 : 1.8, t.kind === 'crate' ? '#b98a5a' : t.kind === 'palm' ? '#cbb189' : '#b9b2a8', t.kind === 'palm' ? 0.05 : 0.5); o.shake(0.09, 160); }
    if (t.kind === 'crate') { burst(t, 'sparks', 1.2, '#ffd75e'); o.give(CRATE_ENERGY); }
  });

  const rubble = (p: PropPlace): PropCopy[] => [0, 1, 2].map((k) => { const a = noise(p.x, k) * 6.28, d = p.scale * (0.18 + 0.16 * k), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; return { x, y: terrainY(x, z) - 0.05, z, yaw: a, scale: p.scale * (0.2 + noise(k, p.z) * 0.12) }; });
  view.look((p) => {
    if (inRuinWay(p)) return [];
    const f = breaks.fates.get(propId(p));
    if (!f) return null;
    if (p.model.startsWith('rock')) return rubble(p);
    if (p.model === 'bush') { const g = breaks.grownOf(propId(p), now); return g > 0.02 ? [{ ...p, scale: p.scale * g }] : []; }
    return [{ ...p, tip: fallOf(now - f.at), toYaw: f.yaw }];
  });
  view.relay();

  // the crates and the ring: a box each, coloured by vertex
  const own: { dispose(): void }[] = [];
  const box = (name: string, paint: (n: Vector3, p: Vector3) => Color3, w: number, h: number): Mesh => {
    const m = MeshBuilder.CreateBox(name, { width: w, depth: w, height: h }, scene), mat = new StandardMaterial(`${name}_mat`, scene);
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!, nrm = m.getVerticesData(VertexBuffer.NormalKind)!, col: number[] = [];
    for (let v = 0; v < pos.length; v += 3) { const c = paint(new Vector3(nrm[v], nrm[v + 1], nrm[v + 2]), new Vector3(pos[v], pos[v + 1], pos[v + 2])); col.push(c.r, c.g, c.b, 1); }
    m.setVerticesData(VertexBuffer.ColorKind, col); m.bakeTransformIntoVertices(Matrix.Translation(0, h / 2, 0));
    mat.specularColor = Color3.Black(); m.material = mat; m.isPickable = false; m.receiveShadows = true; m.setEnabled(false); own.push(m, mat);
    return m;
  };
  const crate = crateMesh(scene, own);
  const block = box('coast_ruin', (n, p) => (n.y > 0.5 ? new Color3(0.5, 0.62, 0.42) : new Color3(0.62, 0.6, 0.55).scale(p.y > 0 ? 1 : 0.7)), 1.56, 1);
  const M = new Matrix(), Q = new Quaternion(), S = new Vector3(), T = new Vector3();
  const lay = (m: Mesh, list: readonly Thing[], of: (t: Thing) => { yaw: number; h: number; w?: number } | null): void => {
    const buf: number[] = [];
    for (const t of list) { const k = of(t); if (!k) continue; Quaternion.RotationYawPitchRollToRef(k.yaw, 0, 0, Q); S.set(k.w ?? 1, k.h, k.w ?? 1); T.set(t.x, t.y, t.z); Matrix.ComposeToRef(S, Q, T, M); buf.push(...M.asArray()); }
    m.setEnabled(buf.length > 0);
    if (buf.length) { m.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, false); m.thinInstanceRefreshBoundingInfo(false); }
  };
  const crates = breaks.things.filter((t) => t.kind === 'crate'), blocks = breaks.things.filter((t) => t.kind === 'ruin');
  const laySolids = (): void => {
    lay(crate, crates, (t) => (breaks.whole(t.id) ? { yaw: (noise(t.x, t.z) - 0.5) * 0.24, h: 1 } : { yaw: noise(t.x, 3) * 3, h: 0.13, w: 1.15 }));   // broken: its boards lie flat
    // a broken block leaves its foot, low enough to step over
    lay(block, blocks, (t) => (t.id === ROOF_ID ? (breaks.whole(t.id) ? { yaw: 0, h: t.h, w: (ROOF_HALF * 2 + 0.9) / 1.56 } : null) : { yaw: Math.atan2(t.x - RUIN_AT[0], t.z - RUIN_AT[1]), h: breaks.whole(t.id) ? t.h : 0.45 + noise(t.x, t.z) * 0.55 }));
  };
  laySolids();
  let rev = breaks.rev;

  return {
    breaks,
    frame(dt, tSec, me) {
      now = tSec; sec += dt;
      breaks.step(now);
      const fall = [...breaks.fates.values()].some((f) => now - f.at < FALL_SEC + 0.6);
      if (breaks.rev !== rev || fall || (sec > 1 && breaks.moving(now))) { if (breaks.rev !== rev) laySolids(); rev = breaks.rev; view.relay(); }
      if (sec > 1) sec = 0;
      for (const f of breaks.fires) if (Math.floor((now - f.at) / 0.4) !== Math.floor((now - dt - f.at) / 0.4) && now - f.at < BURN_SEC) burst(f.t, 'sparks', 1.1, '#ff8a3d');
      if (!found && inRing(me.x, me.z)) { found = true; o.give(1000); o.bloomAt(RUIN_AT[0], RUIN_AT[1]); }
    },
    dispose() { view.look(null); for (const d of own) d.dispose(); },
  };
}

/** A slatted crate: a dark box with paler boards standing off it, one mesh. */
function crateMesh(scene: Scene, own: { dispose(): void }[]): Mesh {
  const parts: Mesh[] = [];
  const part = (w: number, h: number, d: number, x: number, y: number, z: number, c: Color3): void => {
    const m = MeshBuilder.CreateBox('crate_part', { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices();
    m.setVerticesData(VertexBuffer.ColorKind, Array.from({ length: m.getTotalVertices() }, () => [c.r, c.g, c.b, 1]).flat()); parts.push(m);
  };
  const dark = new Color3(0.42, 0.28, 0.17), pale = new Color3(0.72, 0.52, 0.32), S = 1.02;
  part(S, S, S, 0, S / 2, 0, dark);
  for (const e of [-1, 1]) for (const y of [0.09, 0.93]) { part(1.1, 0.16, 0.06, 0, y, e * 0.52, pale); part(0.06, 0.16, 1.1, e * 0.52, y, 0, pale); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) part(0.15, 1.02, 0.15, a * 0.48, 0.51, b * 0.48, pale);
  for (const x of [-0.34, 0, 0.34]) part(0.28, 0.05, 1.06, x, 1.05, 0, pale);
  const m = Mesh.MergeMeshes(parts, true, true)!, mat = new StandardMaterial('coast_crate_mat', scene);
  mat.specularColor = Color3.Black(); m.name = 'coast_crates'; m.material = mat; m.isPickable = false; m.receiveShadows = true; m.setEnabled(false); own.push(m, mat);
  return m;
}
