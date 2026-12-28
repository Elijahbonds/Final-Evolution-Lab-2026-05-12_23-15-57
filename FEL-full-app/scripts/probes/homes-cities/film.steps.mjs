// lane/homes-cities: the film for the owner, in parts. PART=yard|inside|build|street DSF=2 node play.mjs <out> film.steps.mjs phone, then strip.mjs
const near = async (P, use, dx, dz, yaw) => { const s = (await P.spots()).find(use); await P.warp(s.x + dx, s.z + dz, yaw); await P.frames(26); };
export const parts = {
  async today(P) { await P.page.goto(P.url('at=stormside', '{"homes.on":0}')); await P.page.waitForFunction(() => window.__CITY__ && window.__FEL_DEV__, null, { polling: 300 }); await P.frames(40); await P.view([356, 4.6, 306], [334, 2.4, 287]); await P.frames(10); await P.shot('0-today'); },
  async yard(P) {
    await P.open('spot=sts.home&daypart=midday'); await P.page.waitForFunction(() => window.__CITY__.state().home?.yard, null, { timeout: 15000 }); await P.frames(20);
    await P.view([356, 4.6, 306], [334, 2.4, 287]); await P.frames(8); await P.shot('1-new'); await P.view(null);
    await P.warp(337.2, 287, -Math.PI / 2); await P.frames(36); await P.shot('2-door');
    const h = (await P.spots()).find((s) => s.x > 336 && s.z < 284 && s.id.includes('use')); await P.warp(h.x, h.z + 0.4, Math.PI); await P.frames(90);
    for (let k = 0; k < 4; k++) {   // let go when the mark is in the middle
      await P.page.evaluate(() => new Promise((ok) => { let was = null; const go = () => { const m = document.querySelector('[data-testid=city-walkup] span[class*="w-1.5"]'), x = m ? parseFloat(m.style.left) : 0; if (Math.abs(x - 50) < 4.5) { document.querySelector('[data-testid=home-shoot]').click(); ok(); } else requestAnimationFrame(go); was = x; }; go(); }));
      await P.frames(24); if (!k) await P.shot('3-shot'); await P.frames(34); const s = (await P.ui()).shots; P.log(JSON.stringify(s)); if (s.last === 'swish') break; await P.frames(60); }
    await P.frames(16); await P.shot('4-made');
  },
  async inside(P) {
    // a sample record, so the wall shows what a player who finished two chapters and won garden runs would see
    await P.open('spot=sts.home&daypart=evening'); await P.warp(337.2, 287, -Math.PI / 2); await P.frames(30); await P.tap('home-enter'); await P.frames(50); await P.shot('1-in');
    await near(P, (s) => /use/.test(s.id) && s.z < 597 && s.x > 1154, 0, 1.6, Math.PI); await P.shot('2-trophies');
    await P.warp(1152 + 2, 600 + 1.6, Math.PI / 2 + 0.3); await P.frames(30); await P.shot('3-gym');
    { const i = (await P.doc()).items.find((q) => q.k === 'sofa'), t = (await P.spots()).find((q) => q.id.endsWith(`.use.${i.id}`)); await P.warp(t.x, t.z - 0.95, 0); await P.frames(40); await P.tap('home-live'); await P.frames(50); }   // on the sofa, not the floor
    await P.view([1152 + 7, 6.5, 600 - 6.5], [1152 + 1.6, 0.2, 600 - 0.4]); await P.shot('4-seated');
  },
  async build(P) {
    await P.open('spot=sts.home&daypart=midday'); await P.warp(337.2, 287, -Math.PI / 2); await P.frames(30); await P.tap('home-enter'); await P.frames(50); await P.tap('home-build'); await P.frames(30);
    const put = async (tab, k, dx, dy, col, turns = 0) => { await P.tap(`home-tab-${tab}`); await P.tap(`home-thing-${k}`); await P.drag(195, 430, 195 + dx, 430 + dy, 5); for (let i = 0; i < turns; i++) await P.tap('home-turn'); await P.tap(`home-paint-${col}`); };
    await put('living', 'armchair', 30, -30, 8, 2); await P.shot('1-hold'); await P.tap('home-place'); P.log('1', (await P.ui()).said);
    await put('small', 'cushion', -60, 10, 3); await P.tap('home-place'); P.log('2', (await P.ui()).said);
    await put('living', 'sofa', 0, -50, 5); await P.shot('2-no'); P.log('sofa', (await P.ui()).why); await P.tap('home-drop');
    await P.tap('home-tab-colour'); await P.tap('home-walls-13'); await P.tap('home-floor-19'); await P.frames(20); await P.shot('3-colours'); await P.tap('home-done'); await P.frames(30); await P.view([1152 + 6, 6.4, 600 + 8.5], [1152 + 0.6, 0, 600 - 0.6]); await P.shot('4-after');
  },
  async street(P) {
    await P.open('spot=sts.street.cafe&daypart=evening'); await P.page.waitForFunction(() => window.__CITY__.state().street?.drawn, null, { timeout: 15000 }); await P.frames(40);
    await P.view([356.5, 4.2, 314], [378, 2.6, 329]); await P.frames(10); await P.shot('1-row'); await P.view(null);
    for (const id of ['cafe', 'barber', 'gym']) { const s = (await P.page.evaluate(() => window.__CITY__.spots())).find((q) => q.id === `sts.street.${id}`); await P.warp(s.x, s.z, 0); await P.frames(28); await P.tap('street-enter'); await P.frames(46); await P.view([1152 + 3.5, 4.6, 600 + 8.6], [1152 - 0.3, 0.7, 600 - 1]); await P.shot(`2-${id}`); await P.view(null); await P.frames(6); await P.tap('street-exit'); await P.frames(30); }
  },
};
export default (P) => parts[process.env.PART](P);
