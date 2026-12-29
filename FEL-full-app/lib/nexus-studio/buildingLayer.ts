// BUILDINGS IN NEXUS (lane/homes-cities; docs/HOMES-CITIES-PLAN.md section 3 "one set of rules, two screens"): a placed template, or a home
// brought in whole, drawn by the same code and from the same kit as the city's (lib/homes). All of a venue's buildings are one set of
// meshes: at most three draws, however many stand there. The stage and the modes call this one function, as every Studio layer.

import type { Scene, TransformNode } from '@babylonjs/core';
import { Layer, buildHome, type HomeGeometry } from '../homes/build';
import type { BuildDoc } from '../homes/doc';
import { PARTS, isDoor } from '../homes/catalog';
import { homeSkin, layersView, loadHomeKit, type HomeSkin, type LayersView } from '../homes/view';
import { anyTemplate } from '../homes/allTemplates';
import type { ExportBuilding } from './exportVenue';

/** The document a placed building stands for: its template (or its own), in the colours it was given. */
export function buildingDoc(b: Pick<ExportBuilding, 'template' | 'wall' | 'trim' | 'roof' | 'doc'>): BuildDoc | null {
  const d = b.doc ? (JSON.parse(JSON.stringify(b.doc)) as BuildDoc) : anyTemplate(b.template)?.make() ?? null;
  if (!d) return null;
  if (b.wall !== undefined) for (const p of d.parts) if (PARTS[p.p].group === 'wall' && !isDoor(p.p)) p.col = b.wall;
  if (b.trim !== undefined) d.trim = b.trim;
  if (b.roof !== undefined) for (const r of d.roofs) r.col = b.roof;
  return d;
}

export interface BuildingLayer { ready: Promise<number>; dispose(): void }
export function mountBuildingLayer(scene: Scene, parent: TransformNode | null, tier: string, items: readonly ExportBuilding[]): BuildingLayer {
  if (!items.length) return { ready: Promise.resolve(0), dispose() {} };
  const phone = tier === 'mobile';
  let gone = false, skin: HomeSkin | null = null, view: LayersView | null = null;
  const ready = loadHomeKit(phone, true).then((kit) => {
    if (gone || scene.isDisposed) return 0;
    const all: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() };
    let n = 0;
    for (const b of items) {
      const d = buildingDoc(b);
      if (!d) continue;
      const g = buildHome(d, kit, { mode: 'yard' });
      for (const k of ['solid', 'glow', 'shade'] as const) all[k].place(g[k], b.at, b.yaw, b.scale);
      n++;
    }
    skin = homeSkin(scene, phone, false); view = layersView(scene, skin, phone, 'studio_buildings'); view.root.parent = parent; view.draw(all);
    return n;
  }).catch((e) => { console.warn('[STUDIO] the buildings did not load', e); return 0; });
  return { ready, dispose() { gone = true; view?.dispose(); skin?.dispose(); view = null; skin = null; } };
}
