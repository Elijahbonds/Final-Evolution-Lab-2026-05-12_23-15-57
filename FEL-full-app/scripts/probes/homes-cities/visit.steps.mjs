// lane/homes-cities (homes.visits): another home stands on your plot while you visit; you use its things, change nothing, and yours comes back.
// FEEL='{"homes.on":1,"homes.build":1,"homes.visits":1}' node play.mjs <out> visit.steps.mjs phone
const W = (x, z) => [333 + z, 288 - x];
export default async (P) => {
  await P.open('spot=sts.home&daypart=midday'); const mine = JSON.stringify(await P.doc()), kept = () => P.page.evaluate(() => localStorage.getItem('fel.homes.v1')); const before = await kept();
  await P.shot('1-yours');
  await P.page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.__HOME__.doc())); for (const p of d.parts) if (/^wall/.test(p.p)) p.col = 7; for (const r of d.roofs) { r.kind = 'flat'; r.col = 6; } d.items = d.items.filter((i) => i.k !== 'hoop'); window.__HOME__.ask({ do: 'visit', doc: d }); });
  await P.frames(30); P.log('visiting', (await P.ui()).visiting, 'build button', await P.page.getByTestId('home-build').count()); await P.shot('2-theirs');
  await P.page.evaluate(() => window.__HOME__.ask({ do: 'open', place: 'yard' })); await P.frames(6); P.log('building', (await P.ui()).building);
  await P.warp(...W(1, -1), Math.PI); await P.frames(50); P.log('in', (await P.ui()).at); await P.shot('3-inside');
  await P.page.evaluate(() => window.__HOME__.ask({ do: 'visit', doc: null })); await P.frames(40); const c = await P.city(); P.log('back at', c.x.toFixed(1), c.z.toFixed(1), 'at', (await P.ui()).at, 'same home', JSON.stringify(await P.doc()) === mine, 'save untouched', (await kept()) === before); await P.shot('4-home');
};
