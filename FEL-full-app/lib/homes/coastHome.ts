/** HOMES: your second home, standing on the coast (lane/homes-cities; homes.coast). The same controller as in Stormside (cityHome.ts), on the coast's plot and
 *  save, and the plot's own ground: one level floor of grass with a stone edge (one draw). CoastZoneMode mounts it; nothing is made with the switch off. */
import type { TransformNode, Scene } from '@babylonjs/core';
import { Layer, box, quad, type HomeGeometry } from './build';
import { mountCityHome, type CityHome, type CityHomeOpts } from './cityHome';
import { COAST_PLOT, COAST_STORE } from './coastPlot';
import { homeSkin, layersView } from './view';

/** How far the plot's floor reaches down into the slope (m). */
const DEEP = 1.1;
export function plotGround(): HomeGeometry {
  const g: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() }, { w, d } = COAST_PLOT.site, x = w / 2, z = d / 2, e = 0.35, L = g.solid;
  quad(L, [[-x + e, 0, -z + e], [x - e, 0, -z + e], [x - e, 0, z - e], [-x + e, 0, z - e]], [0, 1, 0], 10, [[0, 0], [w, 0], [w, 1], [0, 1]], [0.46, 0.62, 0.36]);
  for (const [a, b, c, f] of [[-x, x, -z, -z + e], [-x, x, z - e, z], [-x, -x + e, -z + e, z - e], [x - e, x, -z + e, z - e]] as const) box(L, a, b, -DEEP, 0.02, c, f, 3, [0.78, 0.73, 0.63]);
  return g;
}
export function mountCoastHome(o: Omit<CityHomeOpts, 'plot' | 'store' | 'parent'> & { parent: TransformNode }): CityHome {
  const S = COAST_PLOT.site, phone = o.tier === 'mobile', skin = homeSkin(o.scene as Scene, phone, false), ground = layersView(o.scene, skin, phone, 'home_coast_ground'), home = mountCityHome({ ...o, plot: COAST_PLOT, store: COAST_STORE });
  ground.root.parent = o.parent; ground.root.position.set(S.x, S.y, S.z); ground.root.rotation.y = (S.t * Math.PI) / 2; ground.root.computeWorldMatrix(true); ground.draw(plotGround());
  return { ...home, dispose() { home.dispose(); ground.dispose(); skin.dispose(); } };
}
