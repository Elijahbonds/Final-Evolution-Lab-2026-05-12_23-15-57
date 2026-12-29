// lane/homes-cities: a face and the shoes up close, standing and seated. BODY=kit-female HOME_SAVE=<save> FEEL='{}' DSF=2 node play.mjs <out> face.steps.mjs phone
import fs from 'node:fs';
export default async (P) => {
  if (process.env.BODY) await P.page.route('**/api/v1/hero-body**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ body: process.env.BODY, guest: false }) }));
  if (process.env.HOME_SAVE) await P.page.addInitScript((t) => localStorage.setItem('fel.homes.v1', t), fs.readFileSync(process.env.HOME_SAVE, 'utf8'));
  await P.open('spot=sts.home&daypart=midday'); await P.warp(341, 287, -Math.PI / 2); await P.frames(60);
  const bone = (n) => P.page.evaluate((q) => { const s = window.__HOME__.scene(), b = s.getTransformNodeByName('venice_player'), t = b.getDescendants(false).find((d) => new RegExp(`(^|:|_)${q}(_c\\d+)?$`).test(d.name)); if (!t) return null; t.computeWorldMatrix(true); const p = t.getAbsolutePosition(), f = t.forward; return [p.x, p.y, p.z]; }, n);
  const near = async (tag, yaw) => { const h = await bone('Head'), f = await bone('LeftFoot'); if (!h || !f) { P.log('no bone', h, f); return; } const t = await bone('LeftToeBase'), tl = Math.hypot(t[0] - f[0], t[2] - f[2]) || 1, d = [(t[0] - f[0]) / tl, (t[2] - f[2]) / tl], side = [d[1], -d[0]];
    await P.view([h[0] + d[0] * 1.5, h[1] + 0.1, h[2] + d[1] * 1.5], [h[0], h[1] + 0.03, h[2]]); await P.frames(4); await P.shot(`${tag}-face`);
    await P.view([f[0] + side[0] * 0.8 + d[0] * 0.2, f[1] + 0.25, f[2] + side[1] * 0.8 + d[1] * 0.2], [f[0] + d[0] * 0.1, f[1] + 0.02, f[2] + d[1] * 0.1]); await P.frames(4); await P.shot(`${tag}-shoe`); await P.view(null);
    P.log(tag, await P.page.evaluate(() => { const s = window.__HOME__.scene(), a = s.getActiveMeshes(), n = new Set(a.data.slice(0, a.length)); return s.meshes.filter((m) => /eyes|Sole|shoes_evo|__felBody/i.test(m.name)).map((m) => `${m.name}:${n.has(m) ? 'drawn' : 'not'}:on${+m.isEnabled()}:vis${+m.isVisible}:l${m.layerMask.toString(16)}:${m.material?.name}`).join('\n'); })); };
  await near("stand", -Math.PI / 2); if (process.env.STAND) return;
  const k = process.env.SEAT ?? 'armchair', i = (await P.doc()).items.find((q) => q.k === k), W = (x, z) => [333 + z, 288 - x], f = [[0, 1], [1, 0], [0, -1], [-1, 0]][i.t], a = W(i.at[0] + f[0] * 0.85, i.at[2] + f[1] * 0.85), c = W(i.at[0], i.at[2]); await P.warp(a[0], a[1], Math.atan2(c[0] - a[0], c[1] - a[1])); await P.frames(70); await P.tap('home-live'); await P.frames(70); await near('seat', Math.atan2(a[0] - c[0], a[1] - c[1]));
};
