// lane/motion-dunks: WHAT A DUNK COSTS A FRAME, the same presses with a knob on and off (../hoops-gap/drive.mjs `ext`, TIER=mobile VIEW=390x844).
//   ANY_MODE=1 WD_OFF=1 NODRAW=1 EXT=scripts/probes/motion-bar/perf-ext.mjs FEEL='{"anim.wholeDunkOn":1}' TAG=on node scripts/probes/hoops-gap/drive.mjs dunk ext <out>
// Times the frame's own work on the main thread (before the clips run to after the draw calls are made) on the real clock, over the flights only.
import fs from 'node:fs';
const TRICK = { spin360: ['right', 'B'], betweenlegs: ['down', 'B'] };
export default async function ({ ev, runFrames, say, OUT }) {
  const emit = (e) => ev((e) => window.__bus.emit(e), e), btn = (b, on) => emit({ t: 'button', btn: b, pressed: on }), tap = async (b, n = 5) => { await btn(b, true); await runFrames(n); await btn(b, false); }, stick = (y) => emit({ t: 'stick', side: 'L', x: 0, y });
  const logs = (f, re) => ev(([f, re]) => (window.__LOG || []).slice(f).filter((l) => l.m.includes(re)).length, [f, re]), n = () => ev(() => (window.__LOG || []).length), [dir, b] = TRICK[process.env.MB_TRICK || 'betweenlegs'];
  await ev(() => { const s = window.__FEL_DEV__.scene, T = window.__cost = { on: false, ms: [], draws: [], bones: 0 }; let t = 0; const now = window.__realNow, e = s.getEngine();
    s.onBeforeAnimationsObservable.add(() => { t = now(); }, undefined, true); s.onAfterRenderObservable.add(() => { if (T.on) { T.ms.push(now() - t); T.draws.push(s.getActiveMeshes().length); } }); });
  await runFrames(90); await tap('R1'); await runFrames(60);
  for (let k = 0; k < Number(process.env.TIMES || 6); k++) {
    const f = await n(); await stick(-1); await runFrames(30); await emit({ t: 'trigger', side: 'R', value: 1 }); await emit({ t: 'trigger', side: 'L', value: 1 });
    let up = 0; for (let i = 0; i < 90 && !up; i++) { await runFrames(3); up = await logs(f, 'DUNK-LAUNCH'); } await emit({ t: 'trigger', side: 'L', value: 0 }); await emit({ t: 'trigger', side: 'R', value: 0 }); await stick(0);
    await ev(() => { window.__cost.on = true; }); await emit({ t: 'dpad', dir, pressed: true }); await runFrames(5); await tap(b, 4); await runFrames(3); await emit({ t: 'dpad', dir, pressed: false }); await runFrames(52); await tap('A'); await runFrames(60);
    await ev(() => { window.__cost.on = false; }); await runFrames(420);
  }
  const heap = () => ev(() => { if (window.gc) window.gc(); return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e4) / 100 : 0; });   // MB in use after a clean-up (BROWSER_ARGS='--js-flags=--expose-gc --enable-precise-memory-info')
  const g = await ev(() => window.__cost), q = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))] * 100) / 100; };
  const r = { tag: process.env.TAG, frames: g.ms.length, p50: q(g.ms, 0.5), p95: q(g.ms, 0.95), slow5: (() => { const s = [...g.ms].sort((x, y) => y - x).slice(0, Math.ceil(g.ms.length * 0.05)); return Math.round(s.reduce((x, y) => x + y, 0) / s.length * 100) / 100; })(), heapMB: await heap(), meshes50: q(g.draws, 0.5), meshes95: q(g.draws, 0.95) }; say(`COST ${JSON.stringify(r)}`); fs.writeFileSync(`${OUT}-cost-${process.env.TAG || 'run'}.json`, JSON.stringify(r));
}
