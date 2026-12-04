// lane/ai-defender / chase-ext — DRAWN frame strips of the rival defending: a recovery (the beaten man's cut-off or trail, from its first
// frame) and a block (from his block jump's first frame through the ball off his hand). An `ext` scenario for
// scripts/probes/hoops-gap/drive.mjs: my possessions played by the rig's bot (the seam sets each one, as the `poss` loop does), with two
// in-page triggers on the mode's own log lines:
//   "[1V1-DEF] recover cutoff|trail"            → strip `chase-<k>`  (CHASE_N pictures, one every CHASE_EVERY game frames)
//   "[1V1-DEF] ai block jump" / "chase-down …"  → strip `jump-<k>`   (JUMP_N pictures, one every JUMP_EVERY game frames)
// A possession's strips are saved only when it showed the thing (a block for a jump strip; a recovery that ended at a release or a
// chase-down jump for a chase strip). It stops when it has STRIPS_WANT of each, or after POSS possessions. Every possession's log lines
// and banners are kept (result.poss, the same shape as the `poss` loop's) so ./defense-table.mjs reads them too.
//   gate-run.sh 900 scripts/probes/hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/ai-defender/chase-ext.mjs TAG=strip7 SEED=7 VIEW=260x562 POSS=10"
//   env: POSS (10), CHASE_N (24), CHASE_EVERY (3), JUMP_N (16), JUMP_EVERY (2), STRIPS_WANT (1), POSS_CAP_MS (9000), POSS_TAIL_MS (1500),
//        KINDS (chase,jump: which strips to look for)
//        LUCK (unset: the game's own dice; a value: the mode's dev seam `luck(v)` forces every AI roll to v — 0.3 makes the rival CHOOSE to
//        jump at every shot he reads in range (hoops.aiBlockJumpChance 0.45 > 0.3); whether his hand meets the ball is still geometry)
export default async function chase({ ev, runFrames, saveStrip, say, checkpoint, result }) {
  const POSS = Number(process.env.POSS ?? 10), WANT = Number(process.env.STRIPS_WANT ?? 1);
  const CAP = Number(process.env.POSS_CAP_MS ?? 9000), TAIL = Number(process.env.POSS_TAIL_MS ?? 1500);
  const KINDS = (process.env.KINDS ?? 'chase,jump').split(',');
  const cfg = { kinds: KINDS, cn: Number(process.env.CHASE_N ?? 24), ce: Number(process.env.CHASE_EVERY ?? 3), jn: Number(process.env.JUMP_N ?? 16), je: Number(process.env.JUMP_EVERY ?? 2) };
  say('chase: ' + await ev((c) => {
    const HG = window.__hg; const o = console.info;
    HG.adStrips = []; HG.adK = 0; HG.adBusy = { chase: false, jump: false };
    console.info = (...a) => {
      o(...a);
      try {
        const m = String(a[0] ?? '');
        if (!HG.adOn) return;
        const kind = /\[1V1-DEF\] recover (cutoff|trail)/.test(m) ? 'chase' : /\[1V1-DEF\] ai block jump$|chase-down jump armed/.test(m) ? 'jump' : null;
        if (!kind || HG.adBusy[kind] || !c.kinds.includes(kind)) return;
        const name = `${kind}-${++HG.adK}`; HG.adBusy[kind] = true; HG.adStrips.push({ name, kind, f: HG.frame, poss: HG.adPoss });
        HG.strip(name, kind === 'chase' ? c.cn : c.jn, kind === 'chase' ? c.ce : c.je).then(() => { HG.adBusy[kind] = false; });
      } catch (e) { /* the probe never breaks the game */ }
    };
    return 'triggers on';
  }, cfg));
  const frameNow = () => ev(() => window.__hg.frame);
  if (process.env.LUCK !== undefined) { await ev((v) => window.__FEL_DEV__.scene.metadata.onevone.luck(v), Number(process.env.LUCK)); say('luck ' + process.env.LUCK); result.luck = Number(process.env.LUCK); }
  result.poss = []; result.kept = [];
  let haveChase = KINDS.includes('chase') ? 0 : WANT, haveJump = KINDS.includes('jump') ? 0 : WANT;
  for (let k = 0; k < POSS && (haveChase < WANT || haveJump < WANT); k++) {
    await ev(() => { window.__hg.bot.on = false; });
    await ev(() => { const s = window.__FEL_DEV__.scene.metadata.onevone; s.offense(); });
    await runFrames(36);
    const f0 = await frameNow();
    await ev((kk) => { window.__hg.adPoss = kk; window.__hg.adOn = true; window.__hg.bot.on = true; }, k);
    let endAt = null;
    for (;;) {
      await runFrames(30);
      const st = await ev((f) => { const L = (window.__LOG || []).filter((l) => l.f >= f); return { shot: L.some((l) => /my release|blocked at the release|drive contest/.test(l.m)), over: L.some((l) => /strip by the ai|ai reach resolve strip|STOLEN|resetPossession|charge|REF\]/.test(l.m)) }; }, f0);
      const g = ((await frameNow()) - f0) * 1000 / 60;
      if (endAt === null && (st.shot || st.over)) endAt = g + TAIL;
      if ((endAt !== null && g >= endAt) || g >= CAP) break;
    }
    await ev(() => { window.__hg.bot.on = false; window.__hg.adOn = false; });
    await runFrames(Math.max(cfg.cn * cfg.ce, cfg.jn * cfg.je));   // let a strip that started late finish
    const f1 = await frameNow();
    const rec = await ev((a) => ({ log: (window.__LOG || []).filter((l) => l.f >= a[0] && l.f <= a[1]).map((l) => l.m), banners: (window.__hud || []).filter((h) => h.f >= a[0] && h.f <= a[1] && h.banner).map((h) => String(h.banner)) }), [f0, f1]);
    result.poss.push({ side: 'off', f0, f1, sec: +((f1 - f0) / 60).toFixed(2), ...rec });
    const strips = await ev((kk) => window.__hg.adStrips.filter((s) => s.poss === kk), k);
    const blocked = rec.log.some((m) => /blocked at the release/.test(m));
    const chased = rec.log.some((m) => /chase-down jump armed/.test(m)) || (rec.log.some((m) => /recover (cutoff|trail)/.test(m)) && rec.log.some((m) => /my release \w+ contest (0\.[1-9]|0\.0[1-9]|1\.)/.test(m)));
    for (const s of strips) {
      const keep = (s.kind === 'jump' && blocked) || (s.kind === 'chase' && chased);
      if (!keep) continue;
      const n = await saveStrip(s.name); result.kept.push({ ...s, n, banners: rec.banners.slice(0, 4), lines: rec.log.filter((m) => /\[1V1-DEF\] (recover|ai block jump|ai chase|my release|blocked|ai reads|ai hand up)|BEAT|ankle|spin shoulder/.test(m)).slice(0, 14) });
      if (s.kind === 'chase') haveChase++; else haveJump++;
    }
    say(`poss ${k}: ${rec.banners.slice(0, 3).join(' | ')} — strips ${strips.map((s) => s.name).join(',') || 'none'}; kept chase ${haveChase} jump ${haveJump}`);
    await checkpoint('chase poss ' + k);
  }
}
