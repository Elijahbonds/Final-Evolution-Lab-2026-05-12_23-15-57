// lane/homes-cities: one older room walked into and out of, unbroken, a picture every EACH game frames. ID=ev.hall OUT=<dir> FEEL='{"homes.doors":1}' node play.mjs <out> doorfilm.steps.mjs phone
export default async (P) => {
  const each = Number(process.env.EACH ?? 6), out = process.env.OUT, id = process.env.ID ?? 'ev.hall'; let n = 0;
  await P.open(`spot=${id}&daypart=midday`); await P.frames(60); await P.cut(false); await P.hold(true);
  const spots = await P.page.evaluate(() => window.__CITY__.spots()), d = spots.find((q) => q.id === id), k = spots.find((q) => q.id === `room.${id}`), face = d.z + 2.5;
  const roll = async (frames) => { for (let i = 0; i < frames / each; i++) { await P.step(each); await P.page.screenshot({ path: `${out}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 80 }); } };
  const go = async (x, z, near, max = 240) => { let c = await P.city(), f = 0; while (Math.hypot(c.x - x, c.z - z) > near && f < max) { await P.page.evaluate(([a, b]) => window.__CITY__.walkToPoint(a, b), [x, z]); await roll(18); f += 18; c = await P.city(); } console.error(n, c.x.toFixed(1), (c.z - face).toFixed(1), JSON.stringify(c.hollow)); };
  await roll(12); await go(d.x, face - 6, 1); await go(d.x, face + 3, 1); await go(k.x, k.z, 1.2); await roll(36); await go(d.x, face + 3, 1); await go(d.x, face - 4, 1); await go(d.x + 6, face - 8, 1.2); await roll(24);
};
