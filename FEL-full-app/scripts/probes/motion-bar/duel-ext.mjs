// lane/motion-dunks: A MADE BASKET IN THE DUNK DUEL, and the five seconds after it (../release/basket.mts has no duel). The real mode, its own presses: the card
// skipped, the run held, the slam pressed on its centre; again until one goes in. MAKE line: frames drawn after it, page errors, how white the post got.
//   ANY_MODE=1 MB_CONTEST=1 EXT=scripts/probes/motion-bar/duel-ext.mjs node scripts/probes/hoops-gap/drive.mjs dunkduel ext <out>
import fs from 'node:fs';
import path from 'node:path';
export default async function ({ ev, runFrames, say, result, OUT }) {
  const emit = (e) => ev((e) => window.__bus.emit(e), e), tap = async (b) => { await emit({ t: 'button', btn: b, pressed: true }); await runFrames(4); await emit({ t: 'button', btn: b, pressed: false }); };
  const st = () => ev(() => { const p = window.__FEL_DEV__.scene.metadata.felHoops.probe(), L = (window.__LOG || []).map((l) => l.m); return { ph: p.phase, t: p.clipTime, made: L.filter((m) => /JUICE-LOOK\] punch/.test(m)).length }; });
  const shot = async (n) => { await ev(() => { const s = window.__FEL_DEV__.scene; window.__pic = ''; s.onAfterRenderObservable.addOnce(() => { window.__pic = s.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9); }); }); await runFrames(2); const u = await ev(() => window.__pic); fs.mkdirSync(OUT, { recursive: true }); if (u) fs.writeFileSync(path.join(OUT, `duel-${n}.jpg`), Buffer.from(u.split(',')[1], 'base64')); };
  let tries = 0, s = await st();
  for (let k = 0; k < 2400 && !s.made; k++) {
    if (s.ph === 'handoff') { await tap('A'); await runFrames(6); }
    else if (s.ph === 'approach') { tries++; await emit({ t: 'stick', side: 'L', x: 0, y: -1 }); await runFrames(20); await emit({ t: 'trigger', side: 'R', value: 1 }); await runFrames(4); }
    else if (s.ph === 'cinematic' && s.t >= 1.22) { await emit({ t: 'button', btn: 'A', pressed: true }); await runFrames(3); await emit({ t: 'button', btn: 'A', pressed: false }); for (let j = 0; j < 60 && !(s = await st()).made && s.ph === 'cinematic'; j++) await runFrames(1); await emit({ t: 'trigger', side: 'R', value: 0 }); }
    else await runFrames(s.ph === 'cinematic' ? 1 : 3);
    s = await st();
  }
  let after = 0; if (s.made) { await runFrames(3); await shot('make'); for (let k = 0; k < 10; k++) { await runFrames(30); after += 30; if (k === 0) await shot('after'); } }
  result.duel = { tries, made: s.made, after }; say(`MAKE ${JSON.stringify(result.duel)}`);
}
