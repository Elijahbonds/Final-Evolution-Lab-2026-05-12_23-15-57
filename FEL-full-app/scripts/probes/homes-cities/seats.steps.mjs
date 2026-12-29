// GAME=1: the game's own camera and card, as a player sees it.
// lane/homes-cities: every seat of the kit up close, from the front, the side and the feet. FEEL='{"homes.on":1,"homes.build":1}' node play.mjs <out> seats.steps.mjs phone|desk   (ONLY=bed,chair  HOME_SAVE=file: a home to stand in place of the first one  ALL=1 forces every mesh to be drawn: the control for culling)
import fs from 'node:fs';
export default async (P) => {
  if (process.env.BODY) await P.page.route('**/api/v1/hero-body**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ body: process.env.BODY, guest: false }) }));   // BODY=kit-female
  if (process.env.HOME_SAVE) await P.page.addInitScript((t) => localStorage.setItem('fel.homes.v1', t), fs.readFileSync(process.env.HOME_SAVE, 'utf8'));
  P.page.on('request', (r) => { if (/models\/.*(hero|kit|body).*\.glb/i.test(r.url())) P.log('body file', r.url().split('/').slice(-2).join('/')); });
  await P.open(`spot=sts.home&daypart=midday${process.env.Q ?? ''}`); await P.warp(337.2, 287, -Math.PI / 2); await P.frames(60);
  const only = process.env.ONLY?.split(',');
  for (const k of ['sofa', 'armchair', 'chair', 'bed', 'stool', 'yard_bench']) {
    if (only && !only.includes(k)) continue;
    const items = (await P.doc()).items, i = items.find((q) => q.k === k); if (!i) { P.log('none:', k); continue; }
    // the plot stands a quarter turn round: a point of the plan in the city, and the thing's front there
    const W = (x, z) => [333 + z, 288 - x], f = [[0, 1], [1, 0], [0, -1], [-1, 0]][i.t], out = k === 'bed' ? 1.35 : 0.85, side = k === 'bed' ? [f[1], -f[0]] : f, a = W(i.at[0] + side[0] * out, i.at[2] + side[1] * out), c = W(i.at[0], i.at[2]);
    await P.warp(a[0], a[1], Math.atan2(c[0] - a[0], c[1] - a[1])); if ((await P.city()).y > 1) { const e = W(i.at[0] - side[0] * out, i.at[2] - side[1] * out); await P.warp(e[0], e[1], Math.atan2(c[0] - e[0], c[1] - e[1])); } await P.frames(60);   // (that side is a wall: the other) const u = await P.ui(); if (!u.live) { const w = await P.city(); P.log('no card at', k, JSON.stringify(a), 'stands', w.x.toFixed(2), w.y.toFixed(2), w.z.toFixed(2), JSON.stringify(u)); continue; }
    await P.tap('home-live'); await P.frames(60);
    if (process.env.ALL) await P.page.evaluate(() => { const s = window.__HOME__.scene(), b = s.getTransformNodeByName('venice_player'); for (const m of b.getChildMeshes()) m.alwaysSelectAsActiveMesh = true; });
    const w = (dx, dz) => { const p = W(i.at[0] + dx, i.at[2] + dz); return p; }, F = f, R = [f[1], -f[0]];
    const shot = async (n, fr, si, y, ty, tf = 0) => { if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(n)) return; const p = w(F[0] * fr + R[0] * si, F[1] * fr + R[1] * si), t = w(F[0] * tf, F[1] * tf); await P.view([p[0], y, p[1]], [t[0], ty, t[1]]); await P.frames(4); await P.shot(`${k}-${n}`); };
    if (process.env.GAME) { await P.frames(40); await P.shot(`${k}-game`); } else if (k === 'bed') { await shot('feet', 2.3, 0.6, 1.5, 0.75, 0.5); await shot('side', 0.2, 2.3, 1.35, 0.7, 0.2); await shot('top', 0.3, 0.9, 2.9, 0.7, 0.1); await shot('head', -0.1, 2.4, 2.3, 0.75, -0.35); await shot('whole', 0.6, 2.6, 3.3, 0.6, 0.1); } else { await shot('front', 2.1, 0.5, 1.1, 0.5, 0.2); await shot('side', 0.3, 2.1, 1.0, 0.5, 0.2); }
    P.log(k, await P.page.evaluate(() => { const s = window.__HOME__.scene(), b = s.getTransformNodeByName('venice_player'); const a = new Set(s.getActiveMeshes().data.slice(0, s.getActiveMeshes().length)), all = b.getChildMeshes().filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices()); return JSON.stringify({ parts: all.length, left_out: all.filter((m) => !a.has(m)).map((m) => m.name.slice(0, 30)), ring: s.getMeshByName('player_ring')?.isVisible, body: b.getDescendants(false).find((q) => /Body_|FEL_Body/i.test(q.name))?.name }); }));
    await P.view(null); await P.tap('home-live'); await P.frames(40);
  }
};
