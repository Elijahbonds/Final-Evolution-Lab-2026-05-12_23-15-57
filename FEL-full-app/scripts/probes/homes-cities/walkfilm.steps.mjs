// lane/homes-cities: the unbroken walk as a film: street, cafe, street, corner, gate, home, yard; a picture every EACH game frames (60 a second). OUT=<dir> node play.mjs <out> walkfilm.steps.mjs phone
//   ffmpeg -framerate 15 -i <dir>/%05d.jpg -c:v libx264 -pix_fmt yuv420p walk.mp4   (EACH=4)
export default async (P) => {
  const each = Number(process.env.EACH ?? 4), out = process.env.OUT; let n = 0;
  await P.open('spot=sts.street.cafe&daypart=midday'); await P.page.waitForFunction(() => window.__CITY__.state().street?.drawn, null, { timeout: 15000 }); await P.frames(60); await P.cut(false); await P.hold(true);
  const spots = await P.page.evaluate(() => window.__CITY__.spots()), at = (id) => spots.find((q) => q.id === id), d = at('sts.street.cafe'), k = at('sts.street.cafe.desk'), h = at('sts.home');
  const roll = async (frames) => { for (let i = 0; i < frames / each; i++) { await P.step(each); await P.page.screenshot({ path: `${out}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 80 }); } };
  const go = async (x, z, tag, near = 0.9, max = 200) => { let c = await P.city(), f = 0; while (Math.hypot(c.x - x, c.z - z) > near && f < max) { await P.page.evaluate(([a, b]) => window.__CITY__.walkToPoint(a, b), [x, z]); await roll(20); f += 20; c = await P.city(); } console.error(n, tag, c.x.toFixed(1), c.z.toFixed(1), f >= max ? '!! not there' : ''); };
  await roll(40); await go(d.x, d.z + 5.2, 'in', 1.1); await go(k.x + (d.x - k.x) * 0.3, k.z - 1, 'keeper', 0.9); await roll(70);
  await go(d.x, d.z + 5, 'back', 1.1); await go(d.x, d.z - 1.5, 'street', 1.2); await go(354, 319, 'corner', 2.5); await go(351.5, 292, 'to the gate', 2.5); await go(350.6, h.z, 'gate', 0.8); await roll(24); await go(350.6, h.z, 'gate', 0.45, 80); await roll(16); await go(343, h.z, 'path', 1.5, 160); await go(h.x - 4.4, h.z, 'home', 1.2, 200); await roll(70); await go(h.x - 3.4, h.z, 'turn', 0.9, 80); await go(h.x + 3, h.z, 'out', 1.2); await go(h.x + 3, h.z - 8, 'yard', 1.5); await roll(60);
};
