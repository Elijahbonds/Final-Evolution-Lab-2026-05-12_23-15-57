// lane/homes-cities: the windows at night (homes.night), landing on the street's roofs, and somebody at the desk of an older room (homes.doorsFolk).
// FEEL='{"homes.on":1,"homes.city":1,"homes.night":1}', then '{"homes.doors":1,"homes.doorsFolk":1}': node play.mjs <out> leftovers.steps.mjs phone
export default async (P) => {
  if (/homes.on":1/.test(process.env.FEEL)) {
  await P.open('spot=sts.home&daypart=night'); await P.warp(352, 300, -2.1); await P.view([352, 4, 300], [333, 2.2, 287]); await P.frames(30); await P.shot('1-night-home');
  await P.warp(372, 318, 0); await P.frames(80); await P.view([362, 4, 314], [380, 2.6, 330]); await P.frames(10); await P.shot('2-night-street'); await P.view(null);
  await P.page.evaluate(() => window.__HOME__.air(362, 16, 332)); await P.frames(110); const c = await P.city(); P.log('street roof y', c.y.toFixed(2)); await P.shot('3-street-roof');
  return; }   // the rooms without homes.on: P.open waits for a home that is too far away to load
  await P.open('spot=sr.records&daypart=midday'); await P.frames(40); const s = await P.page.evaluate(() => window.__CITY__.spots()), door = s.find((q) => q.id === 'sr.records'), desk = s.find((q) => q.id === 'room.sr.records');
  for (const [x, z] of [[door.x, door.z - 3], [door.x, door.z + 5], [desk.x, desk.z]]) { for (let i = 0; i < 14; i++) { await P.page.evaluate(([a, b]) => window.__CITY__.walkToPoint(a, b), [x, z]); await P.frames(20); const c = await P.city(); if (Math.hypot(c.x - x, c.z - z) < 1) break; } }
  await P.frames(60); const e = await P.city(); P.log('at the desk', e.x.toFixed(1), e.z.toFixed(1), JSON.stringify(e.hollow)); await P.view([desk.x + 2.4, 2.1, desk.z - 2.4], [desk.x, 1.1, desk.z + 1.6]); await P.frames(10); await P.shot('4-keeper');
};
