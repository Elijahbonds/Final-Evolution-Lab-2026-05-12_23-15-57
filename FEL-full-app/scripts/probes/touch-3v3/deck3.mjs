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
  const pic = (n) => page.screenshot({ path: path.join(OUT, `threes-${TAG}-${n}.jpg`), type: 'jpeg', quality: 82 });
  const ball = async () => { await S((s) => s.offense()); await runFrames(90); };
  const stick = (x, y) => ev(([a, b]) => window.__hg.emit({ t: 'stick', side: 'L', x: a, y: b }), [x, y]);

  await ev(() => { window.__deckOn = true; }); await runFrames(30); await ball(); await sent();
  out.ball = await labels(); await pic('ball');
  const passes = async (dx, dy) => { await ball(); await sent(); await tap('A', dx, dy); const s = await sent(); await runFrames(4); return { sent: s, after: await S((x) => x.carrier()) }; };
  out.lob = await passes(0, -34); await runFrames(120);
  out.tap = await passes(0, 0); await runFrames(75);
  out.off = [await S((x) => x.carrier()), await labels()]; await pic('off');
  if (TAG.startsWith('new')) {
    await ball(); await sent(); await tap('A', 34, 2); out.fake = { sent: await sent(), carrier: await S((x) => x.carrier()), log: (await logs('3V3-FAKE')).slice(-1) };
    await pic('fake');
    await ball(); await sent(); await tap('Y'); await runFrames(10); out.post = { label: await labels(), post: await S((x) => x.post()) }; await tap('Y'); out.postOff = [(await S((x) => x.post())).brace, await sent()];
    // the pass out of the post lets POST UP go with the ball
    await tap('Y'); await sent(); await tap('A'); await runFrames(60); out.passFromPost = { sent: await sent(), labels: await labels(), brace: (await S((x) => x.post())).brace };
    // the drift: a sprint, a hard cut, and a tap of POST UP in it
    await ball(); await S((s) => s.tank()); await ev(() => window.__hg.emit({ t: 'trigger', side: 'R', value: 1 })); await stick(1, 0); await runFrames(45); await sent();
    const k0 = await S((x) => x.kinetic()), p = await at('Y'); await stick(-0.8, -0.6); await T('touchStart', [p]); await runFrames(3);
    const sp = []; for (let i = 0; i < 8; i++) { sp.push(+(await S((x) => x.kinetic())).meSpeed.toFixed(1)); await runFrames(3); if (i === 2) await T('touchEnd', []); }
    out.drift = { before: +k0.meSpeed.toFixed(1), drifts: (await S((x) => x.kinetic())).drifts - k0.drifts, speeds: sp, sent: await sent(), labels: await labels() };
    await stick(0, 0); await ev(() => window.__hg.emit({ t: 'trigger', side: 'R', value: 0 }));
  }
  await S((s) => s.defend()); await runFrames(60); await sent(); out.def = await labels(); await pic('def');
  if (TAG.startsWith('new')) {
    await tap('A'); out.sit = { brace: (await S((x) => x.post())).brace, labels: await labels(), sent: await sent() }; await tap('A'); await sent();
    // a finger on CHARGE while the ball changes hands: the name stays until the lift, the press is let go at once, and SCREEN is not called
    const b = await at('B'); await T('touchStart', [b]); await runFrames(4); const held = await labels(); await S((s) => s.offense()); await runFrames(20);
    const during = await labels(), let1 = await sent(); await T('touchEnd', []); await runFrames(3);
    out.finger = { held, during, sentByTheChange: let1, afterLift: await labels(), sentByTheLift: await sent(), screens: (await logs('screen called')).length };
  }
  // a shot up: BOX OUT
  await ball(); { const x = await at('X'); await T('touchStart', [x]); await runFrames(34); await T('touchEnd', []); for (let i = 0; i < 40 && !(await S((s) => s.boxing())); i++) await runFrames(2); await runFrames(4); }
  out.shotUp = [await S((s) => s.boxing()), await labels()]; await pic('shot');
  if (TAG.startsWith('new') && out.shotUp[0]) { await sent(); const b = await at('B'); await T('touchStart', [b]); await runFrames(3); out.box = [(await S((x) => x.post())).brace, await sent()]; await T('touchEnd', []); }
  fs.writeFileSync(path.join(OUT, `threes-${TAG}.json`), JSON.stringify(out, null, 1)); say(JSON.stringify(out));
}
