// touch-3v3 / deck1 — the 1v1's GLASS and its drift, in the real game, pressed with real touches (an `ext` of hoops-gap/drive.mjs; ./deck3.mjs
// has the build line). GLASS tapped, then a jump shot held and let go in the green: the ball is routed off the glass. POST UP tapped in a hard
// cut on a sprint: the drift keeps its speed and the button switches itself off; the same with L2 held on a controller.
// ONLY=drift leaves the shots out (they can end the game before the drift is played).
import fs from 'node:fs';
import path from 'node:path';
export default async function deck1({ ev, page, runFrames, say, OUT }) {
  const TAG = process.env.TAG ?? 'x', out = { glass: [] };
  const cdp = await page.context().newCDPSession(page);
  const S = (f) => ev((src) => new Function('s', `return (${src})(s)`)(window.__FEL_DEV__.scene.metadata.onevone), f.toString());
  const labels = () => ev(() => [...document.querySelectorAll('[data-verb]')].map((b) => `${b.dataset.verb}:${b.childNodes[0].textContent}${b.dataset.latched === '1' ? '*' : ''}`).join(' '));
  const at = (k) => ev((v) => { const r = document.querySelector(`[data-verb="${v}"]`)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, k);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ id: 1, x, y, radiusX: 6, radiusY: 6, force: 1 })) });
  const sent = () => ev(() => window.__sent.splice(0).map((e) => `${e.btn ?? e.side}${e.pressed === undefined ? e.value : e.pressed ? '+' : '-'}`).join(' '));
  const logs = (re) => ev((r) => window.__LOG.filter((l) => new RegExp(r).test(l.m)).map((l) => l.m), re);
  const tap = async (k) => { const p = await at(k); if (!p) return false; await T('touchStart', [p]); await runFrames(4); await T('touchEnd', []); await runFrames(2); return true; };
  const emit = (e) => ev((x) => window.__hg.emit(x), e);
  const stick = (x, y) => emit({ t: 'stick', side: 'L', x, y });
  const place = (x, z) => ev(([a, b]) => { let n = window.__FEL_DEV__.hero(); while (n && n.parent) n = n.parent; n.position.x = a; n.position.z = b; }, [x, z]);
  const ball = async () => { await S((s) => s.offense()); await runFrames(60); };
  const save = () => fs.writeFileSync(path.join(OUT, `ones-${TAG}.json`), JSON.stringify(out, null, 1));
  await ev(() => {   // nothing is drawn (no picture is taken); the watchdog's 64 x 64 sample reads as lit
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) if (C.prototype[k]) C.prototype[k] = function () {};
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...r) { const d = gid.call(this, x, y, w, h, ...r); if (w === 64 && h === 64) d.data.fill(128); return d; };
    window.__deckOn = true;
  });
  await runFrames(300);
  for (const by of process.env.ONLY === 'drift' ? [] : ['finger', 'pad', 'none']) {   // `none`: the glass is not called, so the shot must not be routed off it (the control)
    for (let i = 0; i < 3; i++) {
      await ball(); await place(3.6, 3.4); await runFrames(3); await sent(); const n = (await logs('called glass')).length, l0 = await labels();
      if (by === 'finger') await tap('B'); else if (by === 'pad') await emit({ t: 'button', btn: 'R1', pressed: true });
      const l1 = await labels(), x = await at('X'); await T('touchStart', [x]); await runFrames(6); const l2 = await labels();
      for (let k = 0; k < 60; k++) { const m = await ev(() => window.__hg.meterNow()); if (m.t >= m.c) break; await runFrames(1); }
      await T('touchEnd', []); await runFrames(4); if (by === 'pad') await emit({ t: 'button', btn: 'R1', pressed: false });
      out.glass.push({ by, inRange: l0, tapped: l1, shooting: l2, called: (await logs('called glass')).length - n, sent: await sent() });
      await runFrames(150); save(); if (out.glass.at(-1).called > 0) break;
    }
  }
  for (const by of ['finger', 'pad']) {
    await runFrames(240); await ball(); await emit({ t: 'trigger', side: 'R', value: 1 }); await place(0, 11); await stick(0, -1); await runFrames(40); await sent();
    const k0 = await S((x) => x.kinetic()), p = await at('A'), sp = [];
    await stick(1, 0); if (by === 'finger') await T('touchStart', [p]); else await emit({ t: 'trigger', side: 'L', value: 1 });
    for (let i = 0; i < 24; i++) { await runFrames(1); if (i % 3 === 0) sp.push(+(await S((x) => x.kinetic())).meSpeed.toFixed(1)); if (i === 7 && by === 'finger') await T('touchEnd', []); }
    out[`drift_${by}`] = { before: +k0.meSpeed.toFixed(1), drifts: (await S((x) => x.kinetic())).drifts - k0.drifts, speeds: sp, sent: await sent(), labels: await labels() };
    await emit({ t: 'trigger', side: 'L', value: 0 }); await stick(0, 0); await emit({ t: 'trigger', side: 'R', value: 0 }); await runFrames(30); save();
    if (by === 'finger') { await tap('A'); await runFrames(6); out.plantAfter = { brace: (await S((x) => x.post())).brace, labels: await labels() }; await tap('A'); }   // the next press plants, as ever
  }
  save(); say(JSON.stringify(out));
}
