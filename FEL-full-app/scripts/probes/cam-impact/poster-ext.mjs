// cam-impact / poster-ext — a POSTER on the 1v1 rig, frame by frame (lane/cam-impact, 2026-12-04). An `ext` scenario for
// scripts/probes/hoops-gap/drive.mjs: the mode's own probe seam sets the poster geometry (scene.metadata.onevone.poster(): my ball, a
// run-up, the rival on his feet between me and the ring), the stick drives at the rim with TURBO held, SHOOT is tapped inside the
// dunk range, and the stick is held (no new press, so nothing ends the slow beat early). Every frame it keeps a row:
//   frame, the gameplay clock's scale (the harness's timeScale: 0 = a hit-stop, 0.4 = the big play's slow beat), the scene's animation
//   clock, the hero root x y z, the ball x y z, the cinematic flag, the frame's draw calls and active meshes (the phone budget's two);
// and a drawn strip (HG.strip) from the tap: POSTER_STRIP_N pictures, one every POSTER_STRIP_EVERY game frames. ./strip-sheet.mjs labels it.
//   gate-run.sh 900 scripts/probes/hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/cam-impact/poster-ext.mjs TAG=post7 SEED=7 VIEW=260x562"
//   env: POSTER_N (attempts, 2), POSTER_RUN_MS (run-up before the tap, 450), POSTER_STRIP_N (40), POSTER_STRIP_EVERY (2)
export default async function poster({ ev, waitGame, saveStrip, say, checkpoint, result }) {
  const N = Number(process.env.POSTER_N ?? 2), RUN_MS = Number(process.env.POSTER_RUN_MS ?? 450);
  const SN = Number(process.env.POSTER_STRIP_N ?? 40), SE = Number(process.env.POSTER_STRIP_EVERY ?? 2);
  say('poster: ' + await ev(() => {
    const dev = window.__FEL_DEV__, scene = dev.scene; const top = (n) => { while (n && n.parent) n = n.parent; return n; };
    const rows = window.__posterRows = [];
    scene.onAfterRenderObservable.add(() => {
      if (rows.length > 20000) return;
      try {
        const h = top(dev.hero()); const hp = h.getAbsolutePosition(); const b = scene.getMeshByName('ball'); const bp = b ? b.getAbsolutePosition() : null;
        const r3 = (v) => Math.round(v * 1000) / 1000;
        const dc = scene.getEngine()._drawCalls;   // this frame's draw calls so far (the scene has rendered) and the active meshes: the budget's two
        rows.push([window.__hg.frame, r3(scene.metadata.felTimeScale ?? 1), r3(scene.animationTimeScale ?? 1), r3(hp.x), r3(hp.y), r3(hp.z), bp ? r3(bp.x) : null, bp ? r3(bp.y) : null, bp ? r3(bp.z) : null, scene.metadata.felCinematic ? 1 : 0, dc ? dc.current : null, scene.getActiveMeshes().length]);
      } catch (e) { /* the recorder never breaks the game */ }
    });
    return 'recorder on';
  }));
  result.attempts = [];
  await waitGame(1500);   // the first possession is up (the intro skipped by the first press below)
  for (let i = 0; i < N; i++) {
    const ok = await ev(() => { const s = window.__FEL_DEV__.scene.metadata.onevone; if (s.possession() !== 'mine') s.offense(); return s.poster(); });
    if (!ok) { say(`poster ${i}: the seam refused`); continue; }
    const f0 = await ev(() => window.__hg.frame);
    await ev(() => {
      const HG = window.__hg, dev = window.__FEL_DEV__; const top = (n) => { while (n && n.parent) n = n.parent; return n; };
      const steer = () => { const p = top(dev.hero()).position; HG.steer(0 - p.x, -0.6 - p.z, 1); };
      HG.turbo(true); steer(); HG.later(0.15, steer);
    });
    await waitGame(RUN_MS);
    const fTap = await ev(() => window.__hg.frame);
    ev((a) => window.__hg.strip(a[0], a[1], a[2]), [`poster-${i}`, SN, SE]);
    await ev(() => window.__hg.tap('X', 0.09));
    await waitGame(SN * SE * 1000 / 60 + 400);
    await ev(() => { window.__hg.turbo(false); window.__hg.stick(0, 0); });
    const saved = await saveStrip(`poster-${i}`);
    const lines = await ev((f) => (window.__LOG || []).filter((l) => l.f >= f && /BIGPLAY|1V1-DUNK|CONTACT|poster|REJECTED|swat/i.test(l.m)).map((l) => [l.f, l.m.slice(0, 160)]), f0);
    result.attempts.push({ i, f0, fTap, saved, lines });
    say(`poster ${i}: tap at ${fTap}, ${saved} pictures; ${lines.map((l) => l[1]).filter((m) => /BIGPLAY|poster|contact/i.test(m)).slice(0, 4).join(' | ')}`);
    await checkpoint('poster ' + i);
    await waitGame(2500);   // the replay and the reset
  }
  result.posterRows = await ev(() => window.__posterRows);
  result.bigPlays = await ev(() => window.__FEL_DEV__.scene.metadata.felBigPlays ?? null);
  await checkpoint('poster');
}
