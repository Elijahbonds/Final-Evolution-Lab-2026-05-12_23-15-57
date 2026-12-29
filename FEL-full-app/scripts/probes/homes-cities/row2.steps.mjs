// lane/homes-cities: the second row and its rooms (PART=row), and the homes you can start from (PART=homes). node play.mjs <out> row2.steps.mjs phone
const B = [1152, 600];
export default async (P) => {
  if (process.env.PART === 'homes') {
    await P.open('spot=sts.home&daypart=midday'); await P.frames(20);
    for (const id of (process.env.IDS ?? 'loft,garden').split(',')) {
      await P.warp(337.2, 287, -Math.PI / 2); await P.frames(30); await P.tap('home-build'); await P.frames(20); await P.tap('home-tab-homes'); await P.tap(`home-template-${id}`); await P.tap(`home-template-${id}`); await P.frames(50); await P.tap('home-done'); await P.frames(30);
      await P.view([357, 8.5, 306], [334, 1.5, 285]); await P.frames(10); await P.shot(`${id}-out`); await P.view(null);
      const door = (await P.spots()).find((s) => s.id === 'sts.home'); await P.warp(door.x, door.z, Math.PI); await P.frames(40); await P.tap('home-enter'); await P.frames(60); await P.view([B[0] + 5.5, 8.6, B[1] + 10.5], [B[0] - 0.2, 0, B[1] - 0.8]); await P.shot(`${id}-in`); await P.view(null); await P.tap('home-exit').catch(() => {}); await P.frames(40);
    }
    return;
  }
  await P.open('spot=sts.street.workshop&daypart=evening'); await P.page.waitForFunction(() => window.__CITY__.state().street?.drawn, null, { timeout: 15000 }); await P.frames(40); P.log(JSON.stringify((await P.city()).street));
  await P.view([436, 5, 308], [452, 2.6, 330]); await P.frames(10); await P.shot('1-row'); await P.view([462, 4, 311], [446, 2.6, 330]); await P.shot('1-row-b'); await P.view(null);
  for (const id of ['tailor', 'library', 'coaches', 'workshop', 'cards']) { const s = (await P.page.evaluate(() => window.__CITY__.spots())).find((q) => q.id === `sts.street.${id}`); await P.warp(s.x, s.z, 0); await P.frames(30); await P.shot(`3-${id}-door`); await P.tap('street-enter'); await P.frames(50); await P.view([B[0] + 3.5, 4.8, B[1] + 8.8], [B[0] - 0.2, 0.6, B[1] - 1.2]); await P.shot(`2-${id}`); await P.view(null); await P.frames(6); await P.tap('street-exit'); await P.frames(30); }
};
