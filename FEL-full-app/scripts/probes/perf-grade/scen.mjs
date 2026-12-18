// perf-grade rig scenario (lane/perf-grade): run by ../hoops-gap/drive.mjs as `ext` with EXT=<this file>, PAGE=grade (./build.mjs).
// A PLAYED game of the real 1v1 / 3v3 on the rig's deterministic clock, to PLAY_TO points (the dev seam playTo: the real ending,
// checkGameOver / the horn, then ctx.end, then the host's result and GameShell's card), by hoops-gap's page bot (BOT=good) or by
// nobody at all (BOT=passive: the player never touches the pad). Records what the live chip showed through the game, the end card's
// grade, its parts and tip, and whether the chip and the card sit inside the phone screen in both orientations (JPGs to SHOTS).
//   env: PLAY_TO (1v1 5, 3v3 7)  BOT (good)  MAX_FR (12000: 200 s of game)  PORTRAIT (390x844)  LANDSCAPE (844x390)
export default async function scen({ ev, page, runFrames, waitGame, shot, say, checkpoint, result, MODE }) {
  const playTo = Number(process.env.PLAY_TO ?? (MODE === 'onevone' ? 5 : 7));
  const bot = process.env.BOT ?? 'good';
  const MAX_FR = Number(process.env.MAX_FR ?? 12000);
  const views = [['portrait', process.env.PORTRAIT ?? '390x844'], ['landscape', process.env.LANDSCAPE ?? '844x390']].map(([n, v]) => [n, ...v.split('x').map(Number)]);
  const tag = process.env.TAG ?? bot;
  const setView = async ([, w, h]) => { await page.setViewportSize({ width: w, height: h }); await runFrames(4); await new Promise((r) => setTimeout(r, 400)); };
  const inside = (sel) => ev((s) => {
    const el = document.querySelector(s); if (!el) return null;
    const r = el.getBoundingClientRect(); const W = window.innerWidth, H = window.innerHeight;
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: W, vh: H, inX: r.left >= 0 && r.right <= W + 0.5, inY: r.top >= 0 && r.bottom <= H + 0.5, docOverflowX: document.documentElement.scrollWidth > W };
  }, sel);

  await ev((n) => window.__FEL_DEV__.scene.metadata.perfGrade.playTo(n), playTo);
  say(`play to ${playTo}, bot ${bot}`);
  if (bot === 'good') await ev(() => { window.__hg.bot.on = true; });
  const letters = []; let chipShots = 0; let lastLetter = null;
  const ftTag = MODE === 'onevone' ? '1V1' : '3V3';
  // 3v3: hoops-gap's page bot throws no pass the game takes (0 passes, 0 teammate shots on the rig's 3v3, seed 7), so the good run
  // adds a teammate's habit: with the ball in my hands, a pass press on about half the checks (PASS_P), through the real input bus
  const passP = MODE === 'threevthree' && bot === 'good' ? Number(process.env.PASS_P ?? 0.5) : 0;
  let pr = 0x2545f491 ^ Number(process.env.SEED ?? 7);
  const prand = () => { pr ^= pr << 13; pr ^= pr >>> 17; pr ^= pr << 5; return (pr >>> 0) / 4294967296; };
  for (;;) {
    await runFrames(passP > 0 ? 60 : 120);
    if (passP > 0 && prand() < passP && await ev(() => { try { return window.__FEL_DEV__.scene.metadata.threevthree.carrier() === 'me'; } catch { return false; } })) {
      await ev(() => window.__hg.press('A')); await runFrames(4); await ev(() => window.__hg.release('A'));
      result.passPresses = (result.passPresses ?? 0) + 1;
    }
    // a trip to the line: the page bot does not shoot free throws, so shoot them out as hoops-gap's possession loop does (press, let
    // go at the line meter's green), or the game stands at the line until the frame cap
    for (let n = 0; n < 4; n++) {
      const ftOpen = await ev((t) => { const L = (window.__LOG || []).filter((l) => new RegExp('\\[' + t + '-FT\\]').test(l.m)); if (!L.length) return false; return !/done:|ended the game/.test(L[L.length - 1].m); }, ftTag);
      if (!ftOpen) break;
      const was = await ev(() => { const b = window.__hg.bot.on; window.__hg.bot.on = false; return b; });
      await waitGame(900);
      await ev(() => window.__hg.press('X')); await waitGame(450);
      for (let w = 0; w < 30; w++) { const m = await ev(() => window.__hg.meterNow()); if (m.t >= m.c || m.t === 0) break; await waitGame(50); }
      await ev(() => window.__hg.release('X')); await waitGame(1800);
      await ev((b) => { window.__hg.bot.on = b; }, was);
      result.freeThrows = (result.freeThrows ?? 0) + 1;
    }
    const s = await ev(() => ({ f: window.__frameNo, ph: window.__phase, done: !!window.__perf.result(), letter: window.__perf.letter(), chip: document.querySelector('[data-perf-chip]')?.getAttribute('data-perf-chip') ?? null, hud: [window.__hudNow.score, window.__hudNow.foeScore] }));
    // the scene's own counters (the mode's perf readout: draws, meshes, vram) at fixed frames, for the grade-on / grade-off compare
    if (!result.sceneAt && s.f >= Number(process.env.SCENE_AT ?? 1800)) result.sceneAt = await ev(() => {
      const sc = window.__FEL_DEV__.scene, en = sc.getEngine();
      return { f: window.__frameNo, activeMeshes: sc.getActiveMeshes().length, meshes: sc.meshes.length, materials: sc.materials.length, textures: sc.textures.length, drawCalls: en._drawCalls ? en._drawCalls.current : null, readout: (document.body.innerText.match(/draws\s+\d+\s+meshes\s+\d+|vram\s+~?\d+MB/g) || []).join(' ') };
    });
    if (s.letter !== lastLetter) { letters.push({ f: s.f, letter: s.letter, chip: s.chip, score: s.hud }); lastLetter = s.letter; say(`frame ${s.f}: live ${s.letter} (chip ${s.chip}) score ${s.hud.join('-')}`); }
    // the chip in both orientations, once it shows a letter and again later in the game
    if (s.chip && chipShots < 2 && (chipShots === 0 || s.f > letters.find((l) => l.chip)?.f + 2400)) {
      chipShots++;
      result.chipRects = result.chipRects || [];
      for (const v of views) { await setView(v); result.chipRects.push({ view: v[0], f: s.f, rect: await inside('[data-hud="perf-grade"]') }); await shot(`${tag}-chip${chipShots}-${v[0]}`); }
      await setView(views[0]);
    }
    if (s.done || s.ph === 'ended' || s.f >= MAX_FR) { result.endedBy = s.done ? 'the game ended' : `frame cap ${MAX_FR}`; break; }
  }
  await ev(() => { window.__hg.bot.on = false; });
  result.liveLetters = letters;
  const end = await ev(() => ({ result: window.__perf.result(), grade: window.__perf.end(), live: window.__perf.endLive(), session: window.__session ?? null }));
  result.end = end;
  say(`end: ${end.result ? `${end.result.score}-${end.result.opponentScore} ${end.result.won ? 'WIN' : 'LOSS'}` : 'none'}; grade ${end.grade ? `${end.grade.letter} ${end.grade.score}` : 'none'}`);
  if (end.grade) say(`parts ${end.grade.components.map((p) => `${p.id}=${p.value === null ? '-' : p.value.toFixed(2)}`).join(' ')}; tip: ${end.grade.tips[0]}`);
  // the end card, as GameShell shows it: in view after scrolling the end screen to it, in both orientations
  await runFrames(30);
  result.cardRects = [];
  for (const v of views) {
    await setView(v);
    const before = await inside('[data-perf-grade]');
    await shot(`${tag}-end-${v[0]}-top`);
    await ev(() => document.querySelector('[data-perf-grade]')?.scrollIntoView({ block: 'center' }));
    await runFrames(4); await new Promise((r) => setTimeout(r, 300));
    const after = await inside('[data-perf-grade]');
    const dom = await ev(() => ({ letter: document.querySelector('[data-perf-grade]')?.getAttribute('data-perf-grade') ?? null, tip: document.querySelector('[data-perf-tip]')?.textContent ?? null, parts: [...document.querySelectorAll('[data-perf-part]')].map((e) => e.getAttribute('data-perf-part')), last: document.querySelector('[data-perf-last]')?.getAttribute('data-perf-last') ?? null }));
    result.cardRects.push({ view: v[0], atOpen: before, scrolledTo: after, dom });
    await shot(`${tag}-end-${v[0]}-card`);
  }
  await checkpoint('perf-grade ' + tag);
}
