// lane/motion-dunks: MANY LOBS, THE SAME ONES EVERY RUN. The contest's practice runway: each kind of throw from each distance, then the slam in its
// window. Counts what the ball met (the iron, the glass, the floor) and how each ended. Run it on two builds with the same SEED to compare a ring size.
//   ANY_MODE=1 NODRAW=1 WD_OFF=1 SEED=7 EXT=scripts/probes/motion-bar/lobs-ext.mjs TAG=new node scripts/probes/hoops-gap/drive.mjs dunk ext <out>
//   env: LOB_KINDS=plain,glass,bounce,shoot,cart LOB_AT=7,6,5,4.4,3.8,3.2 (metres from the ring at the throw)
import fs from 'node:fs';
const KIND = { glass: ['up', 'Y'], bounce: ['down', 'Y'], shoot: [null, 'X'], cart: ['down', 'X'], kick: [null, 'B'] };   // and: stand (off the glass asked for standing, before the run) · oopglass, alleyoop (the passer's)
export default async function ({ ev, runFrames, say, OUT }) {
  const kinds = (process.env.LOB_KINDS || 'glass,bounce,shoot,cart,kick').split(','), at = (process.env.LOB_AT || '7,6.2,5.5,5,4.6,4.2,3.8,3.4').split(',').map(Number), rows = [];
  const emit = (e) => ev((e) => window.__bus.emit(e), e), btn = (b, on) => emit({ t: 'button', btn: b, pressed: on }), tap = async (b, n = 5) => { await btn(b, true); await runFrames(n); await btn(b, false); };
  const n = () => ev(() => (window.__LOG || []).length), since = (f) => ev((f) => (window.__LOG || []).slice(f).map((l) => l.m).filter((m) => /^\[(LOB|DUNK-PRACTICE|DUNK-LAUNCH|DUNK-SCORE)\]/.test(m)).map((m) => m.slice(0, 160)), f);
  const far = () => ev(() => { let r = window.__FEL_DEV__.hero(); while (r.parent) r = r.parent; const m = window.__FEL_DEV__.scene.meshes.find((m) => /(^|_)rim$/i.test(m.name) && m.isEnabled()); return r.getAbsolutePosition().z - m.getAbsolutePosition().z; });
  await runFrames(90); await tap('R1'); await runFrames(60);
  for (const kind of kinds) for (const d of at) {
    const f = await n(), oop = { alleyoop: 1, oopglass: 2 }[kind] || 0;
    for (let k = 0; k < oop; k++) { await emit({ t: 'dpad', dir: 'right', pressed: true }); await runFrames(3); await emit({ t: 'dpad', dir: 'right', pressed: false }); await runFrames(8); } if (oop) await runFrames(60);
    if (kind === 'stand') { await emit({ t: 'dpad', dir: 'up', pressed: true }); await runFrames(2); await tap('Y', 4); await emit({ t: 'dpad', dir: 'up', pressed: false }); await runFrames(Math.round(d * 4)); }
    await emit({ t: 'stick', side: 'L', x: 0, y: -1 }); await runFrames(6); await emit({ t: 'trigger', side: 'R', value: 1 });
    let near = 99; for (let k = 0; k < 200 && near > d; k++) { await runFrames(1); near = await far(); }
    const [dir, b] = KIND[kind] || []; if (b) { if (dir) await emit({ t: 'dpad', dir, pressed: true }); await runFrames(2); await tap(b, 4); if (dir) await emit({ t: 'dpad', dir, pressed: false }); }
    let up = false; for (let k = 0; k < 60 && !up; k++) { await runFrames(3); up = (await since(f)).some((m) => /DUNK-LAUNCH/.test(m)); } await emit({ t: 'trigger', side: 'R', value: 0 }); await emit({ t: 'stick', side: 'L', x: 0, y: 0 });
    let open = false; for (let k = 0; k < 90 && up && !open; k++) { await runFrames(1); open = await ev(() => /open|beat/.test(String((window.__hudNow || {}).slamBeat || ''))); } if (open) { await runFrames(2); await tap('A'); }
    let L = []; for (let k = 0; k < 45; k++) { await runFrames(10); L = await since(f); if (L.some((m) => /DUNK-PRACTICE/.test(m))) break; } await runFrames(170);
    const has = (re) => L.some((m) => re.test(m)); rows.push({ kind, d, near: Math.round(near * 100) / 100, thrown: has(/^\[LOB\]/), clank: has(/CLANK/), glass: has(/OFF THE GLASS at/), caught: has(/CAUGHT/), lost: has(/LOST/), made: has(/PRACTICE\] made/), end: (L.find((m) => /PRACTICE/.test(m)) || '').slice(16), L });
  }
  const c = (k) => rows.filter((r) => r[k]).length; say(`lobs ${c('thrown')} · clank ${c('clank')} · glass ${c('glass')} · caught ${c('caught')} · lost ${c('lost')} · made ${c('made')} of ${rows.length}`);
  fs.writeFileSync(`${OUT}-lobs-${process.env.TAG || 'run'}.json`, JSON.stringify(rows, null, 1));
}
