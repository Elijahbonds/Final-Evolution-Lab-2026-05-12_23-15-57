// lane/homes-cities: the copy on the account, on the real page. The rig is signed in; the routes are answered here, by a table of one row.
// FEEL='{"homes.on":1,"homes.build":1,"homes.account":1}' node play.mjs <out> account.steps.mjs phone
export default async (P) => {
  let row = null; const puts = [];
  await P.page.route('**/api/studio/projects**', async (r) => {
    const q = r.request(), one = /projects\/[^/?]+/.test(q.url()), m = q.method(), meta = () => ({ projectId: 'home_v1', name: 'Your home', rev: row.rev, bytes: 1, updatedAt: '2026-12-28T00:00:00Z' }), send = (status, body) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (!one) return send(200, { account: 'probe', saving: { enabled: true, allowed: true }, projects: row ? [meta()] : [], quota: {} });
    if (m === 'PUT') { const b = JSON.parse(q.postData()); puts.push(b.baseRev); if (b.baseRev !== (row?.rev ?? 0)) return send(409, { error: 'conflict', current: row && meta() }); row = { rev: b.baseRev + 1, project: b.project }; return send(200, { ...meta(), stripped: 0 }); }
    if (m === 'DELETE') { row = null; return send(200, { deleted: true }); }
    return row ? send(200, { project: row.project, ...meta() }) : send(404, { error: 'not_found' });
  });
  const go = async () => { await P.open('spot=sts.home&daypart=midday'); await P.warp(337.2, 287, -Math.PI / 2); await P.frames(40); };
  const homes = async () => { await P.tap('home-build'); await P.frames(20); await P.tap('home-tab-homes'); await P.page.getByTestId('home-account').scrollIntoViewIfNeeded(); };
  const says = () => P.page.getByTestId('home-account').innerText();
  await go(); await P.tap('home-build'); await P.frames(20); await P.tap('home-tab-colour'); await P.tap('home-walls-13'); await P.frames(40); await P.tap('home-done'); await P.frames(20); P.log('sent before a tap:', puts.length);
  await homes(); P.log(await says()); await P.shot('1-keep'); await P.tap('home-account-keep'); await P.frames(20); P.log(await says()); await P.shot('2-kept');
  await P.tap('home-tab-colour'); await P.tap('home-walls-6'); await P.frames(40); await P.tap('home-done'); await P.frames(30); P.log('followed:', JSON.stringify(puts), 'rev', row.rev);
  await P.page.evaluate(() => localStorage.clear()); await go(); await P.shot('3-new-phone'); P.log(await says()); await P.tap('home-account-bring'); await P.frames(40); await P.shot('4-brought');
  P.log('the same home:', await P.page.evaluate((d) => JSON.stringify(window.__HOME__.doc()) === JSON.stringify(d), row.project.venues[0].objects[0].doc));
};
