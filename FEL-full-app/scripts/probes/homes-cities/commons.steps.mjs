// lane/homes-cities: the dearest place of the city on a phone, the Commons' stop: draws and active meshes over a full turn, and what they are at the worst turn.
// FEEL='{"travel.whistle":1}' LIST=1 node play.mjs <out> commons.steps.mjs phone|side   (PLANE=1: the plane parked beside you; WING=1: your partner called)
export default async (P) => { for (const at of (process.env.AT ?? 'commons').split(',')) {
  await P.page.goto(P.url(`at=${at}${process.env.Q ?? ''}`), { waitUntil: 'domcontentloaded', timeout: 60000 }); await P.page.waitForFunction(() => window.__CITY__ && window.__FEL_DEV__?.scene, null, { timeout: 90000, polling: 300 }); await P.frames(150);
  if (process.env.PLANE) { await P.page.evaluate(() => { const p = window.__CITY__.plane?.(), q = window.__CITY__.state(); p?.s.pos.set(q.x, q.y, q.z + 5); }); await P.frames(30); }
  if (process.env.WING) {   // jump twice to fly, key 2 whistles; then down again with your partner beside you
    const key = async (k, n = 6) => { await P.page.keyboard.down(k); await P.frames(n); await P.page.keyboard.up(k); await P.frames(6); };
    await key('Space', 4); await P.frames(6); await P.page.keyboard.down('Space'); await P.frames(40); await P.page.keyboard.up('Space'); await key('2'); await P.frames(120);
    P.log('partner', await P.page.evaluate(() => JSON.stringify([window.__CITY__.state().y, window.__FEL_DEV__.scene.meshes.filter((m) => m.isEnabled() && /wing|partner|creature|kaelor/i.test(m.name)).map((m) => m.name).slice(0, 8)]))); }
  const r = await P.page.evaluate(async (N) => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), q = window.__CITY__.state(), out = []; const names = (m) => m.name;
    for (let i = 0; i < N; i++) { const yaw = (i / N) * Math.PI * 2; let d = 0, m = 0, was = -1, list = [];
      const cam = s.onBeforeCameraRenderObservable.add(() => { const c = s.activeCamera; c.position.set(q.x - Math.sin(yaw) * 7.5, 3, q.z - Math.cos(yaw) * 7.5); c.setTarget(new c.position.constructor(q.x, 1.4, q.z)); c.getViewMatrix(true); });
      const o = s.onAfterRenderObservable.add(() => { const c = e._drawCalls.current; if (was >= 0) d = Math.max(d, c - was); was = c; const a = s.getActiveMeshes(); if (a.length >= m) { m = a.length; list = a.data.slice(0, a.length).map(names); } });
      for (let k = 0; k < 6; k++) await new Promise((q) => requestAnimationFrame(q)); s.onAfterRenderObservable.remove(o); s.onBeforeCameraRenderObservable.remove(cam); out.push({ i, d, m, list }); }
    const rt = s.textures.filter((t) => t.renderList && t.renderList.length).map((t) => `${t.name}:${t.renderList.length}`); return { out, rt }; }, Number(process.env.N ?? 16));
  const w = r.out.reduce((a, b) => (b.d > a.d || (b.d === a.d && b.m > a.m) ? b : a)), mm = Math.max(...r.out.map((q) => q.m)); P.log(at, process.env.FEEL ?? '', 'worst', `${w.d}/${mm}`, 'each', r.out.map((q) => `${q.d}/${q.m}`).join(' '), 'targets', r.rt.join(' ')); if (process.env.LIST) console.log(w.list.sort().join('\n'));
} };
