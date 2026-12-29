// lane/homes-cities: the things that answer on the spot. FEEL='{"homes.on":1,"homes.build":1}' node play.mjs <out> live.steps.mjs phone
const B = [1152, 600];
export default async (P) => {
  await P.open('spot=sts.home&daypart=evening'); await P.warp(337.2, 287, -Math.PI / 2); await P.frames(30); await P.tap('home-enter'); await P.frames(60);
  const items = await P.page.evaluate(() => window.__HOME__.doc().items), spots = await P.spots();
  const go = async (k, n = 0, out = 1) => { const i = items.filter((q) => q.k === k)[n], s = spots.find((q) => q.id.endsWith(`.use.${i.id}`)), f = [[0, 1], [1, 0], [0, -1], [-1, 0]][i.t]; await P.warp(s.x + f[0] * out, s.z + f[1] * out, Math.atan2(-f[0], -f[1])); await P.frames(34); return { s, f, i }; };
  const cam = async ({ s, f }, side = 1.9, back = 3, y = 1.9) => { await P.view([s.x + f[0] * back + f[1] * side, y, s.z + f[1] * back - f[0] * side], [s.x, 0.7, s.z]); };
  const only = process.env.ONLY?.split(',');
  for (const [k, n, out] of [['sofa', 0, 0.95], ['armchair', 0, 0.95], ['chair', 0, 0.8], ['bed', 0, 1.5], ['lamp_floor', 0, 0.6], ['stove', 0, 0.8], ['fridge', 0, 0.9], ['music', 0, 0.8]]) {
    if ((only && !only.includes(k)) || !items.some((q) => q.k === k)) continue;
    const at = await go(k, n, out), ui = await P.ui(); P.log(k, JSON.stringify(ui.live), ui.useAt);
    if (!ui.live) { await P.shot(`${k}-card`); continue; }
    await P.tap('home-live'); await P.frames(50); if (k !== 'music') await cam(at, k === 'fridge' ? -2.2 : 1.9); await P.shot(k);
    P.log('  now:', JSON.stringify((await P.ui()).live)); if (['sofa', 'chair', 'bed'].includes(k)) { await P.tap('home-live'); await P.frames(50); await P.shot(`${k}-up`); }
    await P.view(null);
  }
};
