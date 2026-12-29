// watchdog-dark (owner 2026-12-26, "teach the check about dark courts"): what the black-screen watchdog (core/RenderWatchdog.ts) sees
// and does on a court, load after load. Read-only: nothing here ships. The grade rig's static page (ENTRY=../grade-rig/sweep-entry.mjs
// hoops-gap/build.mjs <dir> <tag>, served by hoops-gap/serve.mjs) on the REAL clock: the watchdog samples once a wall second.
//
// Per load: waits for 'playing', then for PLAY_S wall seconds reads scene.metadata.felWatchdog once a second (the luma it computed, the
// lit floor's luma, strikes, rescued) and every light's strength; prints every [FEL-WATCHDOG] line; writes the page's picture at the
// first sample (<OUT>/<TAG>-<mode>-<location>-<n>.png) and the watchdog's own 64×64 sample at its DARKEST (…-sample.json: rgba as base64,
// the camera's matrix and the frame size — the tests' fixtures are these files; with BLACK, …-black-sample.json is a sample it called black).
// BLACK=1: 4 s into play every mesh is hidden and the clear colour set to black (a real black screen): the watchdog must fire.
// BLACK=lights: 4 s into play every light is put at 0 and the image light off instead.
// PROFILE=desktop|landscape|portrait, DPR=<n> (a phone's pixel ratio; 2 unless said).
// CUT=<n>: the frame drawn at 1/n of its resolution from the first playing frame, as court-hours/shots.mts does (CUT 6). The thin bright
// things (fence wire, stars, court lines) fade at that size, and Orbit's opening frame goes from just above the watchdog's line to under it.
//   PAGE=http://127.0.0.1:3996/wb.html OUT=<dir> TAG=before MODE=threevthree LOCATION=orbit LOADS=6 FEEL='{"court.ownLight":1}' npx tsx scripts/probes/watchdog-dark/loads.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const OUT = process.env.OUT ?? '/tmp/watchdog-dark', TAG = process.env.TAG ?? 'now', MODE = process.env.MODE ?? 'threevthree', PLACE = process.env.LOCATION ?? 'orbit';
const LOADS = Number(process.env.LOADS ?? 3), PLAY_S = Number(process.env.PLAY_S ?? 14), BLACK = process.env.BLACK ?? '', PROFILE = process.env.PROFILE ?? 'desktop';
const CUT = Number(process.env.CUT ?? 1);
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 2, phone: true }, landscape: { width: 844, height: 390, dpr: 2, phone: true }, desktop: { width: 1280, height: 720, dpr: 1, phone: false },
};
fs.mkdirSync(OUT, { recursive: true });
const READ = `(() => { const dev = window.__FEL_DEV__; if (!dev || !dev.scene) return null; const sc = dev.scene, w = sc.metadata && sc.metadata.felWatchdog; if (!w) return { none: true };
  const cam = sc.activeCamera, e = sc.getEngine();
  let b64 = null; if (w.rgba) { let s = ''; for (let i = 0; i < w.rgba.length; i++) s += String.fromCharCode(w.rgba[i]); b64 = btoa(s); }
  return { samples: w.samples, luma: w.luma, floor: w.floor, black: w.black, strikes: w.strikes, rescued: w.rescued, failed: w.failed, rgba: b64,
    viewProj: w.view ? w.view.viewProj : null, frameW: e.getRenderWidth(), frameH: e.getRenderHeight(), dark: (sc.metadata && sc.metadata.felDarkBackdrop) || null,
    lights: sc.lights.map((l) => [l.name, +l.intensity.toFixed(4)]) }; })()`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const v = { ...VIEW[PROFILE], ...(process.env.DPR ? { dpr: Number(process.env.DPR) } : {}) }; const rows: unknown[] = [];
for (let n = 1; n <= LOADS; n++) {
  const name = `${TAG}-${MODE}-${PLACE}-${n}`, lines: string[] = [];
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone });
  try {
    const p = await ctx.newPage(); p.setDefaultTimeout(600000);
    p.on('console', (m) => { if (/WATCHDOG/.test(m.text())) { lines.push(m.text().slice(0, 200)); console.log(`  [${name}] ${m.text().slice(0, 200)}`); } });
    p.on('pageerror', (e) => console.log(`  [${name}] pageerror ${e.message.slice(0, 200)}`));
    await p.goto(`${process.env.PAGE}?mode=${MODE}&location=${PLACE}&perf=off&seed=7&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
    for (const end = Date.now() + 600000; (await p.evaluate('window.__phase')) !== 'playing';) { const err = await p.evaluate('window.__err'); if (err) throw new Error(String(err)); if (Date.now() > end) throw new Error('never played'); await new Promise((q) => setTimeout(q, 300)); }
    if (CUT > 1) await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${CUT}); })()`);
    const t0 = Date.now(); let lights0: unknown = null, min = 1e9, minSample: any = null, pictured = false, blacked = false; const seen: Array<[number, number, number | null, number]> = [];
    let last: any = null, phase = 'playing', lastSamples = -1;
    while (Date.now() - t0 < PLAY_S * 1000) {
      await new Promise((q) => setTimeout(q, 250));
      phase = String(await p.evaluate('window.__phase')); const r: any = await p.evaluate(READ); if (!r || r.none) continue; last = r;
      lights0 ??= r.lights;
      if (r.samples !== lastSamples && r.samples > 0) { lastSamples = r.samples; seen.push([r.samples, +r.luma.toFixed(2), r.floor ? +r.floor.luma.toFixed(2) : null, r.strikes]);
        if (!blacked && r.luma < min && r.rgba) { min = r.luma; minSample = { luma: r.luma, floor: r.floor, rgba: r.rgba, viewProj: r.viewProj, frameW: r.frameW, frameH: r.frameH, dark: r.dark }; }
        if (blacked && r.rgba && r.black) fs.writeFileSync(`${OUT}/${name}-black-sample.json`, JSON.stringify({ luma: r.luma, floor: r.floor, rgba: r.rgba, viewProj: r.viewProj, frameW: r.frameW, frameH: r.frameH, dark: r.dark }));
        if (!pictured) { pictured = true; await p.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {}); } }
      if (BLACK && !blacked && Date.now() - t0 > 4000) { blacked = true;
        await p.evaluate(BLACK === 'lights'
          ? `(() => { const sc = window.__FEL_DEV__.scene; sc.onBeforeRenderObservable.add(() => { for (const l of sc.lights) l.intensity = 0; sc.environmentIntensity = 0; for (const m of sc.materials) { if (m.emissiveColor) m.emissiveColor.set(0, 0, 0); if (m.emissiveTexture) m.emissiveTexture = null; if ('disableLighting' in m) m.disableLighting = false; } }); })()`
          : `(() => { const sc = window.__FEL_DEV__.scene; sc.onBeforeRenderObservable.add(() => { sc.clearColor.set(0, 0, 0, 1); for (const m of sc.meshes) m.isVisible = false; for (const ps of sc.particleSystems) ps.stop(); }); })()`);
        console.log(`  [${name}] BLACK=${BLACK} applied at ${((Date.now() - t0) / 1000).toFixed(1)} s`); await new Promise((q) => setTimeout(q, 1200)); await p.screenshot({ path: `${OUT}/${name}-black.png` }).catch(() => {}); }
      if (phase === 'error') break;
    }
    const gain = lights0 && last ? (last.lights as Array<[string, number]>).map(([k, i]) => { const was = (lights0 as Array<[string, number]>).find((x) => x[0] === k)?.[1]; return was ? +(i / was).toFixed(3) : null; }).filter((x) => x !== null) : [];
    const row = { name, samples: last?.samples ?? 0, minLuma: +min.toFixed(2), minFloor: minSample?.floor ?? null, declared: !!last?.dark, rescued: !!last?.rescued, failed: !!last?.failed, phase, err: await p.evaluate('window.__err') ?? null, lightGainMax: gain.length ? Math.max(...(gain as number[])) : null, lightGainMin: gain.length ? Math.min(...(gain as number[])) : null, lines: lines.length, seen };
    rows.push(row); if (minSample) fs.writeFileSync(`${OUT}/${name}-sample.json`, JSON.stringify(minSample));
    console.log(`${name}: samples ${row.samples} darkest luma ${row.minLuma} floor ${JSON.stringify(row.minFloor)} declared ${row.declared} rescued ${row.rescued} failed ${row.failed} phase ${phase} lights x${row.lightGainMin}..${row.lightGainMax} watchdog lines ${lines.length}`);
    console.log(`   seen [sample, luma, floor, strikes]: ${JSON.stringify(seen)}`);
  } catch (e) { console.log(`${name} FAILED: ${String((e as Error).message).slice(0, 300)}`); } finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
fs.writeFileSync(`${OUT}/${TAG}-${MODE}-${PLACE}${BLACK ? '-black-' + BLACK : ''}.json`, JSON.stringify(rows, null, 1));
await b.close();
process.exit(0);
