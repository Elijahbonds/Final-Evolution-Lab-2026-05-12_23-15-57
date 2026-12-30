// lane/homes-cities: buildings on the Nexus editor's own stage (lib/nexus-studio/stage.ts mountStage, the function the viewport calls). ENTRY=nexus-entry.mjs node look.mjs <out> ...
import { mountStage } from '@/lib/nexus-studio/stage';
import { exportVenue } from '@/lib/nexus-studio/exportVenue';
import { newVenue } from '@/lib/nexus-studio/doc';
import { catalogItem, instantiate } from '@/lib/nexus-studio/catalog';
import { starterHome } from '@/lib/homes/templates';
(async () => {
  const q = new URLSearchParams(location.search), v = newVenue('Corner court', { spec: 'onevone', target: 'onevone' }, q.get('mood') ?? 'daylight');
  const put = (id, p, ry, o = {}) => v.objects.push({ ...instantiate(catalogItem(id), p, ry), ...o });
  put('building:store', [-22, 0, -14], Math.PI / 2 - 0.2); put('building:cafe', [-23, 0, -2], Math.PI / 2, { wall: 7 }); put('building:barber', [-22, 0, 9], Math.PI / 2 + 0.2); put('building:flats', [0, 0, -32], 0, { wall: 13, roof: 1 }); put('building:gym', [22, 0, -10], -Math.PI / 2, { roof: 3 });
  put('building:cottage', [32, 0, 14], -Math.PI / 2, { doc: { ...starterHome(), trim: 14 } });
  const t0 = performance.now(), st = await mountStage({ canvas: document.getElementById('c'), exp: exportVenue(v), tier: q.get('phone') === '1' ? 'mobile' : 'desktop' }), n = (k, d) => Number(q.get(k) ?? d);
  st.orbit.alpha = (n('a', 60) * Math.PI) / 180; st.orbit.beta = (n('b', 65) * Math.PI) / 180; st.orbit.radius = n('r', 50); st.orbit.target.set(n('x', 0), n('y', 1.5), n('z', 0));
  for (let i = 0; i < 40; i++) { st.scene.render(); await new Promise((r) => setTimeout(r, 60)); if (i > 8 && st.scene.getMeshByName('studio_buildings_solid') || st.scene.getMeshByName('venue_props_studio_buildings_solid')) break; }
  for (let i = 0; i < 4; i++) st.scene.render();
  window.__ready = { buildings: st.scene.meshes.filter((m) => /studio_buildings/.test(m.name)).map((m) => [m.name, m.getTotalIndices() / 3]), ms: Math.round(performance.now() - t0) };
})().catch((e) => { window.__ready = { err: String(e?.stack ?? e) }; });
