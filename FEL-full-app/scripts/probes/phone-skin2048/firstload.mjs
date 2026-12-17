// firstload — what a phone downloads to play one hoops mode, with art.phoneSkin2048 off and on (lane/phone-skin2048, 2026-12-15).
//
// The static zone page (scripts/probes/trim-3v3/build-site.mjs: the REAL mode through runMode, no React / Next), served with public/ by
// scripts/probes/hoops-gap/serve.mjs, opened cold on the phone profile (390×844, DPR 3, mobile, touch). Every finished response is
// counted, the page's and its workers' (Playwright request.sizes(): body + headers; the KTX2 decoder's wasm is fetched by its worker),
// from the navigation to READY ("first load": what stands between the tap and the game) and on to READY + HOLD_S (what the mode still
// pulls in the first seconds of play: the KTX2 skin map arrives here, the body wears the JPEG until it is on the GPU). Per run: total
// bytes, by kind, the skin files, and the player's skin map as the GPU holds it (url, size, GL format).
// The JS here is the rig's one esbuild bundle, not Next's chunks; the difference between the two runs is the knob's own cost.
//   node scripts/probes/phone-skin2048/firstload.mjs <port> <outJson> [mode=onevone] [prof=phone]    (inside a gate-run.sh hold, the server up)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [port, outJson, mode = 'onevone', prof = 'phone'] = process.argv.slice(2);
const HOLD_S = Number(process.env.HOLD_S ?? 12);
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();
const PROFILES = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
const kind = (u) => /\/models\/skins\/.*\.ktx2$/.test(u) ? 'skin-ktx2' : /\/models\/skins\//.test(u) ? 'skin-jpg' : /\/loaders\/ktx2\//.test(u) ? 'ktx2-decoder' : /\.glb$/.test(u) ? 'glb' : /\.js$/.test(u) ? 'js' : /\.(jpg|png|webp|ktx2|env|hdr)$/.test(u) ? 'image' : /\.wasm$/.test(u) ? 'wasm' : /\.(mp3|ogg|wav)$/.test(u) ? 'audio' : 'other';
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { at: new Date().toISOString(), mode, prof, holdS: HOLD_S, runs: {} };
const RUNS = (process.env.RUNS ?? 'knob0,knob1').split(',');   // RUNS=knob1: only the knob-1 run (e.g. with a long HOLD_S, to see the swap land)
for (const [name, feel] of [['knob0', { 'art.phoneSkin2048': 0 }], ['knob1', { 'art.phoneSkin2048': 1 }]].filter(([n]) => RUNS.includes(n))) {
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const got = []; let phase = 'load'; const t0 = Date.now();
  ctx.on('requestfinished', async (r) => { try { const z = await r.sizes(); got.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ''), bytes: z.responseBodySize + z.responseHeadersSize, phase, atS: +((Date.now() - t0) / 1000).toFixed(1) }); } catch { /* closed */ } });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/ktx2|KTX2/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${port}/zone.html?mode=${mode}&perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  let ok = false;
  for (let i = 0; i < 600; i++) { const ph = await page.evaluate(() => [window.__phase, window.__err]).catch(() => null); if (ph?.[1]) break; if (ph && (ph[0] === 'ready' || ph[0] === 'playing')) { ok = true; break; } await new Promise((r) => setTimeout(r, 250)); }
  const readyS = (Date.now() - t0) / 1000;
  await new Promise((r) => setTimeout(r, 1500));   // responses finishing at READY are counted as first load
  phase = 'play';
  await new Promise((r) => setTimeout(r, HOLD_S * 1000));
  const skin = await page.evaluate(() => {
    const s = window.__FEL_DEV__?.scene; if (!s) return null;
    return s.materials.filter((m) => /skin/i.test(m.name) && m.albedoTexture).map((m) => { const t = m.albedoTexture, it = t.getInternalTexture?.(); return { mat: m.name, url: t.url ?? t.name, w: it?.width, h: it?.height, format: it ? '0x' + it.format.toString(16) : null }; })
      .filter((x, i, a) => a.findIndex((y) => y.url === x.url && y.mat === x.mat) === i).slice(0, 12);
  }).catch(() => null);
  const sum = (f) => got.filter(f).reduce((a, x) => a + x.bytes, 0);
  const byKind = {}; for (const g of got) { const k = `${g.phase}:${kind(g.url)}`; byKind[k] = (byKind[k] ?? 0) + g.bytes; }
  report.runs[name] = { ok, readyS, firstLoadBytes: sum((g) => g.phase === 'load'), withPlayBytes: sum(() => true), byKind, skinFiles: got.filter((g) => /\/models\/skins\/|\/loaders\/ktx2\//.test(g.url)), skin, errs: errs.slice(0, 5), requests: got.length };
  console.log(`${mode} ${prof} ${name}: ready ${ok} in ${readyS.toFixed(1)} s · first load ${(report.runs[name].firstLoadBytes / 1e6).toFixed(2)} MB · +${HOLD_S} s of play ${(report.runs[name].withPlayBytes / 1e6).toFixed(2)} MB · skin files ${JSON.stringify(report.runs[name].skinFiles.map((g) => `${g.phase}:${g.url}:${g.bytes}`))} · skin ${JSON.stringify(skin)}`);
  await ctx.close();
}
const a = report.runs.knob0, b = report.runs.knob1;
if (a && b) report.delta = { firstLoadBytes: b.firstLoadBytes - a.firstLoadBytes, withPlayBytes: b.withPlayBytes - a.withPlayBytes };
if (report.delta) console.log(`delta knob1 − knob0: first load ${(report.delta.firstLoadBytes / 1e6).toFixed(2)} MB · with ${HOLD_S} s of play ${(report.delta.withPlayBytes / 1e6).toFixed(2)} MB`);
await browser.close();
fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify(report, null, 1));
console.log('wrote', outJson);
