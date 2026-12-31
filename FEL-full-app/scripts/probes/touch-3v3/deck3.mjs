// touch-3v3 / deck3 — the 3v3 deck in the real game, pressed with real touches (an `ext` scenario of hoops-gap/drive.mjs; page = ./entry.tsx).
// FEEL '{"hoops.threesDeck":1}' = the new deck, '{}' = the 3v3 as it is. It takes a picture with the ball, off the ball, with a shot up and on
// defense; then, with the switch on, each new press is made with a finger and read back from the game (its own dev seams and log).
//   ENTRY=../touch-3v3/entry.tsx node scripts/probes/hoops-gap/build.mjs <site> dev --dev      (and a td.css beside it: see touch-2k/deck2k.mjs)
//   PHONE=1 TIER=mobile VIEW=390x844 FEEL='{"hoops.threesDeck":1}' TAG=new EXT=scripts/probes/touch-3v3/deck3.mjs node …/drive.mjs threevthree ext <out>
import fs from 'node:fs';
import path from 'node:path';
export default async function deck3({ ev, page, runFrames, say, OUT }) {
  const TAG = process.env.TAG ?? 'x', out = {};
  const cdp = await page.context().newCDPSession(page);
  const S = (f) => ev((src) => new Function('s', `return (${src})(s)`)(window.__FEL_DEV__.scene.metadata.threevthree), f.toString());
  const labels = () => ev(() => [...document.querySelectorAll('[data-verb]')].map((b) => `${b.dataset.verb}:${b.childNodes[0].textContent}${b.dataset.latched === '1' ? '*' : ''}`).join(' '));
  const at = (k) => ev((v) => { const r = document.querySelector(`[data-verb="${v}"]`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, k);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ id: 1, x, y, radiusX: 6, radiusY: 6, force: 1 })) });
  const sent = () => ev(() => window.__sent.splice(0).map((e) => `${e.btn ?? e.side}${e.pressed === undefined ? e.value : e.pressed ? '+' : '-'}${e.pass ? `(${e.pass})` : ''}`).join(' '));
  const logs = (re) => ev((r) => window.__LOG.filter((l) => new RegExp(r).test(l.m)).map((l) => l.m), re);
  const tap = async (k, dx = 0, dy = 0) => { const p = await at(k); if (!p) return false; await T('touchStart', [p]); await runFrames(1); if (dx || dy) { await T('touchMove', [[p[0] + dx, p[1] + dy]]); await runFrames(1); } else await runFrames(4); await T('touchEnd', []); await runFrames(2); return true; };
  // only the pictures are drawn (a drawn phone frame takes half a second on the software renderer); the watchdog's 64 × 64 sample reads as lit
  await ev(() => {
    window.__drawOn = false;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C.prototype[k]; if (o) C.prototype[k] = function (...a) { if (window.__drawOn) return o.apply(this, a); }; }
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64 && !window.__drawOn) d.data.fill(128); return d; };
  });
  const pic = async (n) => {
    await ev(() => { window.__drawOn = true; for (const d of document.querySelectorAll('div')) if (/^\s*\d+ fps/.test(d.textContent) && !d.querySelector('canvas')) d.style.display = 'none'; }); await runFrames(3);
    await page.screenshot({ path: path.join(OUT, `threes-${TAG}-${n}.jpg`), type: 'jpeg', quality: 88 }); await ev(() => { window.__drawOn = false; });
  };
  const save = () => fs.writeFileSync(path.join(OUT, `threes-${TAG}.json`), JSON.stringify(out, null, 1));
  const ball = async () => { await S((s) => s.offense()); await runFrames(90); };
  /** Stand me on the floor there (and the nearest defender between me and the rim): the seams have no walk to a spot. */
  const place = (x, z, guard) => ev(([a, b, g]) => { const top = (n) => { while (n && n.parent) n = n.parent; return n; }; const me = top(window.__FEL_DEV__.hero()); me.position.x = a; me.position.z = b;
    if (g) { const f = window.__hg.bodies && window.__FEL_DEV__.scene.metadata.threevthree.jobs().find((j) => j.id === 'foe0'); if (f?.root) { const r = top(f.root); r.position.x = a * 0.55; r.position.z = b * 0.55 - 0.2; } } }, [x, z, !!guard]);
  const stick = (x, y) => ev(([a, b]) => window.__hg.emit({ t: 'stick', side: 'L', x: a, y: b }), [x, y]);

  await ev(() => { window.__deckOn = true; }); await runFrames(420); await ball(); await sent();
  out.ball = await labels(); await pic('ball');
  const passes = async (dx, dy) => { await ball(); await sent(); await tap('A', dx, dy); const s = await sent(); await runFrames(4); return { sent: s, after: await S((x) => x.carrier()) }; };
  out.lob = await passes(0, -34); await runFrames(120);
  out.tap = await passes(0, 0); for (let i = 0; i < 6 && !/^mate/.test(await S((x) => x.carrier())); i++) { await runFrames(12); if (i === 4) { await passes(0, 0); await runFrames(30); } }
  out.off = [await S((x) => x.carrier()), await labels()]; await pic('off'); save();
  // the drift: a sprint at the rim, a hard cut across, and a tap of POST UP in it; then the same with L2 held on a controller (that one with the
  // switch off too: the control)
  for (const by of TAG.startsWith('new') ? ['finger', 'pad'] : ['pad']) {
    await runFrames(240); await ball(); await S((s) => s.tank()); await ev(() => window.__hg.emit({ t: 'trigger', side: 'R', value: 1 })); await place(0, 11); await stick(0, -1); await runFrames(40); await sent();
    const k0 = await S((x) => x.kinetic()), p = await at('Y'), sp = [];
    await stick(1, 0); if (by === 'finger') await T('touchStart', [p]); else await ev(() => window.__hg.emit({ t: 'trigger', side: 'L', value: 1 }));
    for (let i = 0; i < 24; i++) { await runFrames(1); if (i % 3 === 0) sp.push(+(await S((x) => x.kinetic())).meSpeed.toFixed(1)); if (i === 7 && by === 'finger') await T('touchEnd', []); }
    out[`drift_${by}`] = { before: +k0.meSpeed.toFixed(1), drifts: (await S((x) => x.kinetic())).drifts - k0.drifts, speeds: sp, sent: await sent(), labels: await labels() };
    await ev(() => window.__hg.emit({ t: 'trigger', side: 'L', value: 0 })); await stick(0, 0); await ev(() => window.__hg.emit({ t: 'trigger', side: 'R', value: 0 })); save();
  }
  if (TAG.startsWith('new')) {
    await ball(); await sent(); await tap('A', 34, 2); out.fake = { sent: await sent(), carrier: await S((x) => x.carrier()), log: (await logs('3V3-FAKE')).slice(-1) };
    await pic('fake');
    await ball(); await sent(); await tap('Y'); await runFrames(10); out.post = { label: await labels(), post: await S((x) => x.post()) }; await tap('Y'); out.postOff = [(await S((x) => x.post())).brace, await sent()];
    // the pass out of the post lets POST UP go with the ball
    await tap('Y'); await sent(); await tap('A'); await runFrames(60); out.passFromPost = { sent: await sent(), labels: await labels(), brace: (await S((x) => x.post())).brace };
    // the glass: in range of the board GLASS stands where SCREEN was; tapped, it holds to the release of the shot
    for (let i = 0; i < 4 && !(out.glass?.called > 0); i++) {
      await ball(); await place(2.6, 2.2); await runFrames(3); const l0 = await labels(); if (i === 0) await pic('glass'); const n = (await logs('called glass')).length; await tap('B'); const l1 = await labels();
      const x = await at('X'); await T('touchStart', [x]); await runFrames(6); const l2 = await labels();
      for (let k = 0; k < 60; k++) { const m = await ev(() => window.__hg.meterNow()); if (m.t >= m.c) break; await runFrames(1); }
      await T('touchEnd', []); await runFrames(4); out.glass = { inRange: l0, tapped: l1, shooting: l2, called: (await logs('called glass')).length - n };
    }
    // the post: beside a defender on the block
    await runFrames(200); await ball(); await place(1.6, 2.4, true); await runFrames(2); await tap('Y'); await runFrames(12); out.block = { post: await S((x) => x.post()), labels: await labels() }; await pic('post'); await tap('Y');
  }
  save(); await S((s) => s.defend()); await runFrames(60); await sent(); out.def = await labels(); await pic('def');
  if (TAG.startsWith('new')) {
    await tap('A'); out.sit = { brace: (await S((x) => x.post())).brace, labels: await labels(), sent: await sent() }; await tap('A'); await sent();
    // a finger on CHARGE while the ball changes hands: the name stays until the lift, the press is let go at once, and SCREEN is not called
    const b = await at('B'); await T('touchStart', [b]); await runFrames(4); const held = await labels(); await S((s) => s.offense()); await runFrames(20);
    const during = await labels(), let1 = await sent(); await T('touchEnd', []); await runFrames(3);
    out.finger = { held, during, sentByTheChange: let1, afterLift: await labels(), sentByTheLift: await sent(), screens: (await logs('screen called')).length };
  }
  save();
  // a shot up: BOX OUT
  for (let n = 0; n < 5 && !(await S((s) => s.boxing())); n++) {
    await ball(); const x = await at('X'); await T('touchStart', [x]); await runFrames(4);
    for (let k = 0; k < 70; k++) { const m = await ev(() => window.__hg.meterNow()); if (m.t >= m.c) break; await runFrames(1); }
    await T('touchEnd', []); for (let i = 0; i < 30 && !(await S((s) => s.boxing())); i++) await runFrames(1); await runFrames(4);
  }
  out.shotUp = [await S((s) => s.boxing()), await labels()]; await pic('shot');
  if (TAG.startsWith('new') && out.shotUp[0]) { await sent(); const b = await at('B'); await T('touchStart', [b]); await runFrames(3); out.box = [(await S((x) => x.post())).brace, await sent()]; await T('touchEnd', []); }
  save(); say(JSON.stringify(out));
}
