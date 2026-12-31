// touch-3v3 / sling — football's slingshot on a phone, in the real mode, pressed with real touches (an `ext` of hoops-gap/drive.mjs, ANY_MODE=1,
// mode `football`; ./deck3.mjs has the build line). The mode's own instrument (`place`) keeps the runner behind a blocker while the meter
// fills; every press is a finger. A finger already down on TRUCK as the meter fills must stay TRUCK; the next tap of the slot is SLING.
import fs from 'node:fs';
import path from 'node:path';
export default async function sling({ ev, page, runFrames, say, OUT }) {
  const TAG = process.env.TAG ?? 'x', out = {};
  const cdp = await page.context().newCDPSession(page);
  const st = () => ev(() => { const s = window.__FEL_DEV__.scene.metadata.football.state(); return { gauge: s.gauge, slings: s.slings, launch: s.launch, preSnap: s.preSnap, downed: s.downed, ended: s.ended, caught: s.kickCaught, z: s.z, vz: s.vz, drafting: s.drafting, cool: s.slingCool }; });
  const label = (k) => ev((v) => document.querySelector(`[data-verb="${v}"]`)?.childNodes[0].textContent ?? '', k);
  const at = (k) => ev((v) => { const r = document.querySelector(`[data-verb="${v}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, k);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ id: 1, x, y, radiusX: 6, radiusY: 6, force: 1 })) });
  const tap = async (k) => { await T('touchStart', [await at(k)]); await runFrames(3); await T('touchEnd', []); await runFrames(2); };
  const sent = () => ev(() => window.__sent.splice(0).map((e) => `${e.btn ?? e.side}${e.pressed === undefined ? (e.value > 0 ? '>' : 0) : e.pressed ? '+' : '-'}`).filter((x, i, a) => x !== a[i - 1]).join(' '));
  await ev(() => { window.__deckOn = true; }); await runFrames(10);
  const live = async () => { for (let i = 0; i < 60; i++) { const s = await st(); if (s.ended || (!s.preSnap && !s.downed && s.caught)) return s; if (s.preSnap) await tap('A'); await runFrames(15); } return st(); };
  const fill = async (to) => { for (let i = 0; i < 400; i++) { const s = await live(); if (s.ended || s.gauge >= to) return s; await ev(() => { const m = window.__FEL_DEV__.scene.metadata.football, s = m.state(), f = Math.sign(s.vz) || 1, b = s.blockers.filter((q) => !q.busy)[0] ?? s.blockers[0]; if (b) m.place(b.x, b.z - f * 1.8); }); await runFrames(2); } return st(); };
  out.fill = await fill(70); out.before = await label('B'); await sent();
  await T('touchStart', [await at('B')]); await runFrames(4); out.fingerFill = await fill(100); out.underFinger = await label('B');   // held through the fill
  await T('touchEnd', []); await runFrames(3); out.held = await sent(); out.afterLift = await label('B'); out.full = await st();
  if (out.full.gauge < 100) { out.full = await fill(100); await runFrames(3); out.afterLift = await label('B'); }
  await page.screenshot({ path: path.join(OUT, `sling-${TAG}-full.jpg`), type: 'jpeg', quality: 88 });
  await sent(); await tap('B'); out.pressed = await sent(); out.after = await st(); out.labelAfter = await label('B');
  out.log = await ev(() => window.__LOG.filter((l) => /slingshot/i.test(l.m)).map((l) => l.m));
  fs.writeFileSync(path.join(OUT, `sling-${TAG}.json`), JSON.stringify(out, null, 1)); say(JSON.stringify(out));
}
