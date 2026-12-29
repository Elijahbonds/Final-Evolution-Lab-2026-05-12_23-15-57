// lane/homes-cities (homes.coast): the second home on the real Coast page: from the beach, inside, the build tool, the roof; and its cost against the bare Coast.
// FEEL='{"homes.on":1,"homes.build":1,"homes.coast":1}' node play.mjs <out> coast.steps.mjs phone          (ONLY=off: the same places with the switch at 0)
const S = [113, 2.74, -80], W = (x, z) => [S[0] - z, S[2] + x];
export default async (P) => {
  const on = process.env.ONLY !== 'off', { page } = P, ev = (f, a) => page.evaluate(f, a);
  await page.goto(P.url('agent=1').replace('view=city', 'view=coast'), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction((o) => window.__COAST__?.state() && (!o || window.__HOME__), on, { timeout: 60000, polling: 300 }); await P.frames(20); await P.cut(true);
  const drive = async (x, z, max = 1500) => { await ev(([a, b]) => window.__COAST__.drive({ x: a, z: b }), [x, z]); for (let i = 0; i < max / 25; i++) { await P.frames(25); const c = await ev(() => window.__COAST__.state()); if (Math.hypot(c.x - x, c.z - z) < 1.5) break; } await ev(() => window.__COAST__.drive(null)); await P.frames(6); };
  const cost = async (n) => { await P.frames(10); P.log(n, JSON.stringify(await ev(() => { const s = window.__FEL_DEV__?.scene ?? window.__HOME__?.scene(); if (!s) return null; const e = s.getEngine(); let d = 0; const o = s.onAfterRenderObservable.add(() => { d = e._drawCalls?.current ?? 0; }); s.render(); s.onAfterRenderObservable.remove(o); return { meshes: s.getActiveMeshes().length, draws: d }; }))); };
  P.log('start', JSON.stringify(await ev(() => { const { x, y, z } = window.__COAST__.state(); return { x, y, z }; }))); await cost('cost at the dock');
  if (on) { await P.warp(...W(0, 24), Math.PI / 2); await ev(() => 0); } else { await drive(86, -20); await drive(86, -80); }
  if (on) await page.waitForFunction(() => window.__HOME__.ui().ready, null, { timeout: 30000, polling: 200 });
  await P.frames(60); await cost('cost at the gate'); await P.shot(on ? '1-beach' : '0-off'); if (!on) return;
  await drive(...W(-1, 9)); await P.frames(20); P.log('yard', (await P.ui()).at, 'y', (await ev(() => window.__COAST__.state().y)).toFixed(2)); await P.shot('2-path');
  await drive(...W(-1, 1), 300); await drive(...W(-1, -3), 300); await P.frames(40); P.log('in', (await P.ui()).at); await cost('cost inside'); await P.shot('3-inside');
  await ev(() => window.__HOME__.ask({ do: 'open', place: 'in' })); await P.frames(30); P.log('building', (await P.ui()).building); await P.shot('4-tool'); await P.tap('home-done'); await P.frames(20);
  await P.warp(...W(2.5, -1.5), -Math.PI / 2); await P.frames(60); await P.shot('5-window');
  await ev(([x, z]) => window.__HOME__.air(x, 16, z), W(-2, -4)); await P.frames(100); P.log('roof y', (await ev(() => window.__COAST__.state().y)).toFixed(2)); await P.shot('6-roof');
  P.log('saved', await ev(() => Object.keys(localStorage).filter((k) => /homes/.test(k)).join()));
};
