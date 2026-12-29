// watchdog-dark / border (owner 2026-12-26, "ignore the empty border"): what the black-screen watchdog reads on each screen shape,
// BEFORE (the mean over the whole square sample, empty border and all) and AFTER (the mean over the pixels the frame covers), from the
// SAME sample: core/RenderWatchdog.ts keeps both on scene.metadata.felWatchdog (lumaWholeSample, luma). Read-only: nothing here ships.
// The page is the one loads.mts uses (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> <tag> --dev, hoops-gap/serve.mjs).
//
// Per screen and scene: waits for 'playing', reads SAMPLES watchdog samples, prints the first and the darkest as before → after, checks
// that the sample's non-empty pixels (alpha > 0) are exactly the ones frameSamplePixels names, and writes the darkest sample
// (<OUT>/<screen>-<mode>-<location>-sample.json: rgba as base64, the frame size, both lumas; the tests' fixtures are these files).
//   PAGE=http://127.0.0.1:3987/wb.html OUT=<dir> SCREENS=portrait,landscape,desktop SCENES=onevone:venice,threevthree:orbit npx tsx scripts/probes/watchdog-dark/border.mts
// Run it under `timeout 900` a scene on a busy box: a page whose renderer dies leaves the wait for 'playing' hanging (seen once, 1440×900).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { frameSamplePixels, sampleLuma, SAMPLE_PX } = await import(APP + '/lib/babylon/core/RenderWatchdog.ts');
const OUT = process.env.OUT ?? '/tmp/watchdog-border', SAMPLES = Number(process.env.SAMPLES ?? 4), DPR = Number(process.env.DPR ?? 1);
const VIEW: Record<string, { width: number; height: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, phone: true }, landscape: { width: 844, height: 390, phone: true }, desktop: { width: 1440, height: 900, phone: false },
  square: { width: 600, height: 600, phone: false }, hd: { width: 1280, height: 720, phone: false },
};
const SCREENS = (process.env.SCREENS ?? 'portrait,landscape,desktop').split(',');
const SCENES = (process.env.SCENES ?? 'onevone:venice,threevthree:venice,threevthree:orbit,threepoint:rooftop,dunk:venice,tennis:venice,adventure:venice').split(',').map((s) => s.split(':'));
fs.mkdirSync(OUT, { recursive: true });
const READ = `(() => { const dev = window.__FEL_DEV__; if (!dev || !dev.scene) return null; const sc = dev.scene, w = sc.metadata && sc.metadata.felWatchdog; if (!w || !w.rgba) return null;
  let s = ''; for (let i = 0; i < w.rgba.length; i++) s += String.fromCharCode(w.rgba[i]);
  return { samples: w.samples, luma: w.luma, whole: w.lumaWholeSample, frame: w.frame, floor: w.floor, black: w.black, strikes: w.strikes, rescued: w.rescued, failed: w.failed, rgba: btoa(s), dark: !!(sc.metadata && sc.metadata.felDarkBackdrop) }; })()`;
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rows: unknown[] = [];
for (const screen of SCREENS) for (const [mode, place] of SCENES) {
  const v = VIEW[screen], name = `${screen}-${mode}-${place}`;
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: DPR, isMobile: v.phone, hasTouch: v.phone });
  try {
    const p = await ctx.newPage(); p.setDefaultTimeout(600000);
    p.on('console', (m) => { if (/WATCHDOG/.test(m.text())) console.log(`  [${name}] ${m.text().slice(0, 200)}`); });
    await p.goto(`${process.env.PAGE}?mode=${mode}&location=${place}&perf=off&seed=7&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
    for (const end = Date.now() + 600000; (await p.evaluate('window.__phase')) !== 'playing';) { const err = await p.evaluate('window.__err'); if (err) throw new Error(String(err)); if (Date.now() > end) throw new Error('never played'); await new Promise((q) => setTimeout(q, 300)); }
    const seen: Array<{ n: number; before: number; after: number; black: boolean; floor: unknown }> = []; let dark: any = null, last = -1, declared = false, rescued = false, frame: any = null, fit = '';
    for (const end = Date.now() + Number(process.env.PLAY_S ?? 60) * 1000; seen.length < SAMPLES && Date.now() < end;) {
      await new Promise((q) => setTimeout(q, 200));
      const r: any = await p.evaluate(READ); if (!r || r.samples === last) continue; last = r.samples; declared = r.dark; rescued = r.rescued; frame = r.frame;
      const rgba = new Uint8ClampedArray(Buffer.from(r.rgba, 'base64'));
      // controls, on the page's own pixels: the two numbers are the two means; the non-empty pixels are the ones the fit names
      const px: number[] | null = frameSamplePixels(r.frame.frameW, r.frame.frameH), want = new Set(px ?? Array.from({ length: SAMPLE_PX * SAMPLE_PX }, (_, i) => i));
      let lit = 0, outside = 0, emptyInside = 0; for (let i = 0; i < SAMPLE_PX * SAMPLE_PX; i++) { const a = rgba[i * 4 + 3] > 0; if (a) lit++; if (a && !want.has(i)) outside++; if (!a && want.has(i)) emptyInside++; }
      const whole = sampleLuma(rgba), cov = px ? sampleLuma(rgba, px) : whole;
      if (Math.abs(whole - r.whole) > 1e-9 || Math.abs(cov - r.luma) > 1e-9) throw new Error(`the page's lumas (${r.whole}, ${r.luma}) are not the sample's (${whole}, ${cov})`);
      fit = `${want.size} px named, ${lit} not empty, ${outside} outside, ${emptyInside} empty inside`;
      seen.push({ n: r.samples, before: +r.whole.toFixed(2), after: +r.luma.toFixed(2), black: r.black, floor: r.floor });
      if (!dark || r.luma < dark.luma) dark = { luma: r.luma, lumaWholeSample: r.whole, frameW: r.frame.frameW, frameH: r.frame.frameH, floor: r.floor, rgba: r.rgba };
      if (seen.length === 1) await p.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {});
    }
    if (!seen.length) throw new Error('no watchdog sample');
    fs.writeFileSync(`${OUT}/${name}-sample.json`, JSON.stringify(dark));
    const d = seen.reduce((m, s) => (s.after < m.after ? s : m));
    const row = { screen, mode, place, frame, fit, first: seen[0], darkest: d, ratio: +(d.after / Math.max(1e-9, d.before)).toFixed(3), declared, rescued, seen };
    rows.push(row);
    console.log(`${name}: frame ${frame.frameW}x${frame.frameH}  first ${seen[0].before} -> ${seen[0].after}  darkest ${d.before} -> ${d.after}  (x${row.ratio})  black ${seen.some((s) => s.black)} rescued ${rescued} declared ${declared}  [${fit}]`);
  } catch (e) { console.log(`${name} FAILED: ${String((e as Error).message).slice(0, 300)}`); rows.push({ screen, mode, place, failed: String((e as Error).message).slice(0, 300) }); }
  finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
fs.writeFileSync(`${OUT}/border-${SCREENS.join('+')}.json`, JSON.stringify(rows, null, 1));
await b.close();
process.exit(0);
