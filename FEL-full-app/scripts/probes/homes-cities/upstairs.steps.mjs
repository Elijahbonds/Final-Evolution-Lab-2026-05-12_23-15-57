// lane/homes-cities (homes.upstairs): add the second floor with the tool, build on it, walk up and down the stairs, land on the roof.
// FEEL='{"homes.on":1,"homes.build":1,"homes.upstairs":1}' node play.mjs <out> upstairs.steps.mjs phone      (T= the finished home to start from)
const W = (x, z) => [333 + z, 288 - x];   // the plot's metres to the city's (plot.ts toWorld)
const Tn = (x, z, t) => [[x, z], [z, -x], [-x, -z], [-z, x]][t];
export default async (P) => {
  await P.open('spot=sts.home&daypart=midday'); await P.frames(20); P.log('cost out, one floor', JSON.stringify(await P.cost()));
  await P.warp(...W(1, -1), Math.PI); await P.frames(40); await P.page.evaluate(() => window.__HOME__.ask({ do: 'open', place: 'in' })); await P.frames(20);
  await P.tap('home-tab-build'); await P.shot('1-shelf'); await P.tap('home-storey-on'); await P.frames(10); const u = await P.ui(); P.log('said', u.said, 'floors', u.floors, 'used', u.used); await P.shot('2-added');
  await P.tap('home-floor-go'); await P.frames(20); await P.tap('home-tab-bedroom'); await P.tap('home-thing-bed'); await P.frames(4);
  for (const [x, z] of [[3, -5], [-3, -5], [3, 0], [-3, 0]]) { await P.page.evaluate(() => 0); const ok = (await P.ui()).ok; if (ok) break; await P.drag(200, 300, 200 + x * 12, 300 + z * 12); }
  await P.tap('home-place'); P.log('bed', JSON.stringify((await P.ui()).said)); await P.shot('3-upstairs-tool'); await P.tap('home-done'); await P.frames(20);
  const s = (await P.doc()).items.find((i) => i.k === 'stairs'), at = (x, z) => { const [a, b] = Tn(x, z, s.t); return W(s.at[0] + a, s.at[2] + b); }; P.log('stairs', JSON.stringify(s));
  await P.warp(...at(0, 2.6), 0); await P.frames(50); await P.shot('4-foot'); P.log('cost in', JSON.stringify(await P.cost()));
  for (const [n, z] of [['5-halfway', 0], ['6-top', -2.7]]) { await P.walk(...at(0, z), 160); const c = await P.city(); P.log(n, 'y', c.y.toFixed(2)); await P.shot(n); }
  P.log('cost up', JSON.stringify(await P.cost())); await P.frames(50); await P.shot('7-upstairs');
  await P.walk(...at(0, 2.7), 240); P.log('down y', (await P.city()).y.toFixed(2)); await P.frames(30); await P.shot('8-down');
  await P.view([333 + 24, 9, 288 + 16], [333, 3, 288]); await P.warp(...W(1, 9), Math.PI); await P.frames(50); await P.shot('9-street'); P.log('cost out', JSON.stringify(await P.cost())); await P.view(null);
  await P.page.evaluate(([x, z]) => { const h = window.__HOME__; h.air ? h.air(x, 14, z) : 0; }, W(2, -3)); await P.frames(90); P.log('roof y', (await P.city()).y.toFixed(2)); await P.shot('10-roof');
};
