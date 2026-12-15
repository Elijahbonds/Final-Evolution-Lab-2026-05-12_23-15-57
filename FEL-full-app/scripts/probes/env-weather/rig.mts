// ENV-WEATHER evidence rig (lane/env-weather, 2026-12-15): the weather, the same frozen frame, before | after. Read-only: JPGs + JSON in OUT.
//
//   JOB=shots  per WORLD and PROFILE (desktop 1024×576 DPR 1; phone 390×844 DPR 3, the mobile tier), the world loaded with its weather knob
//              at 4 (changing: everything mounted: the rain sheet, the wet ground, the puddles on desktop) and the beds on; at each of
//              env-bake's three spots the game loop is FROZEN and the same frame rendered OFF (window.__FEL_ENV_WEATHER__.live.setOn(false):
//              every field handed back), then held at each VARIANT (overcast, rain, storm, morning, golden, dusk), then OFF again.
//              Writes <world>-<profile>-<spot>-<variant>.jpg (left = OFF = today, right = the variant) and the pixel difference
//              off→off2 (0: the switch restores itself) and off→variant.
//   JOB=listen the beds' levels, rendered offline in the page (beds.ts measureBeds): RMS dBFS of each layer beside the worlds' own beds.
//   env: OUT, SITE (scripts/probes/env-bake/worlds.mts buildSite; BUILD=1 rebuilds it), PORT (3963), WORLDS, PROFILES, SPOTS, VARIANTS
//   PORT=3963 OUT=<dir> SITE=<site> /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/env-weather/rig.mts
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { APP, PROFILES, SPOTS, WORLDS, buildSite, openWorld, serve, sleep, walkTo, warp, type World } from '../env-bake/worlds.mts';

/** Pure: mean absolute difference per channel (0–255) and the share of pixels whose largest channel moved more than `tol` (env-bake's). */
function pixelDiff(a: Uint8Array, b: Uint8Array, channels = 3, tol = 8): { mean: number; changed: number } {
  if (a.length !== b.length) return { mean: 255, changed: 1 };
  let sum = 0, changed = 0;
  const n = a.length / channels;
  for (let i = 0; i < a.length; i += channels) {
    let worst = 0;
    for (let c = 0; c < 3; c++) { const d = Math.abs(a[i + c] - b[i + c]); sum += d; if (d > worst) worst = d; }
    if (worst > tol) changed++;
  }
  return { mean: +(sum / (n * 3)).toFixed(3), changed: +(changed / n).toFixed(4) };
}

const OUT = process.env.OUT ?? '/tmp/env-weather-rig';
const SITE = process.env.SITE ?? path.join(OUT, 'site');
const PORT = Number(process.env.PORT ?? 3963);
const JOB = process.env.JOB ?? 'shots';
const worlds = (process.env.WORLDS ?? WORLDS.join(',')).split(',').filter(Boolean) as World[];
const profiles = (process.env.PROFILES ?? 'desktop,phone').split(',').filter(Boolean);
const only = (process.env.SPOTS ?? '').split(',').filter(Boolean);
const VARIANTS = (process.env.VARIANTS ?? 'overcast,rain,storm,morning,golden,dusk').split(',').filter(Boolean);
const KNOB: Record<World, string> = { venice: 'env.weatherVenice', stonerise: 'env.weatherWorld1', sanctuary: 'env.weatherSanctuary' };
fs.mkdirSync(OUT, { recursive: true });
if (process.env.BUILD === '1' || !fs.existsSync(path.join(SITE, 'ev.js'))) { console.log('building the site…'); await buildSite(SITE, true); }

const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false;
  const w1 = s.metadata && s.metadata.felArtWorld1; if (w1 && w1.freeze) w1.freeze(true); const g = window.__FEL_ENV_WEATHER__; const live = g && g.live; if (live) live.freeze(true);
  s.render(); return !!live; })()`;
const HOLD = (v: string | null) => {
  const pick = v && ['overcast', 'rain', 'storm', 'clear'].includes(v) ? `'${v}'` : `'clear'`;
  const time = v && ['morning', 'golden', 'dusk'].includes(v) ? `'${v}'` : `'own'`;
  return `(async () => { const s = window.__FEL_DEV__.scene; const live = window.__FEL_ENV_WEATHER__.live;
    ${v === null ? 'live.setOn(false);' : `live.setOn(true); live.force({ pick: ${pick}, time: ${time} });`}
    for (let i = 0; i < 60; i++) { s.render(); if (s.isReady(true)) break; await new Promise((r) => setTimeout(r, 150)); }
    s.render(); s.render(); return live.state(); })()`;
};
const THAW = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; const w1 = s.metadata && s.metadata.felArtWorld1; if (w1 && w1.freeze) w1.freeze(false);
  const g = window.__FEL_ENV_WEATHER__; if (g && g.live) { g.live.freeze(false); g.live.force({ pick: null, time: null }); } for (const f of window.__loops || []) e.runRenderLoop(f); })()`;

const { chromium } = createRequire(path.join(APP, 'package.json'))('playwright-core') as typeof import('playwright-core');
const { chromiumExe } = await import('../_chromium.mts');
const srv = await serve(SITE, PORT);
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const results: Record<string, unknown>[] = [];
const jsonPath = path.join(OUT, `${JOB}.json`);
const raw = async (file: string) => { const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return new Uint8Array(data); };

try {
  if (JOB === 'listen') {
    const o = await openWorld(browser, srv.origin, 'venice', PROFILES.desktop, { 'env.ambientBeds': 1 });
    const lv = await o.page.evaluate('window.__FEL_ENV_WEATHER__ && window.__FEL_ENV_WEATHER__.measureBeds()');
    console.log(JSON.stringify(lv)); results.push({ listen: lv, errors: o.errors });
    fs.writeFileSync(jsonPath, JSON.stringify(results, null, 1));
    await o.ctx.close();
  } else {
    for (const w of worlds) for (const pn of profiles) {
      const p = PROFILES[pn];
      const spots = SPOTS[w].filter((s) => !only.length || only.includes(s.id));
      const loads = w === 'venice' ? spots.map((s) => [s]) : [spots];
      const FEEL = { [KNOB[w]]: 4, 'env.ambientBeds': 1 };
      for (const group of loads) {
        const T0 = Date.now();
        const o = await openWorld(browser, srv.origin, w, p, FEEL, group[0].query ?? '');
        console.log(`[${w} ${pn}] open ${o.ok ? 'ok' : 'FAILED'} ${o.readySec.toFixed(0)}s ${o.errors.slice(0, 2).join(' | ')}`);
        if (!o.ok) { results.push({ world: w, prof: pn, ok: false, errors: o.errors }); await o.ctx.close(); continue; }
        for (const s of group) {
          if (s.warp) await warp(o.page, s.warp, 3000);
          if (s.legs) { for (const [x, z] of s.legs) await walkTo(o.page, x, z); await sleep(1600); }
          const hook = await o.page.evaluate(FREEZE);
          const base = path.join(OUT, `${w}-${pn}-${s.id}`);
          const shot = async (tag: string) => { const f = `${base}-${tag}.png`; await o.page.screenshot({ path: f, timeout: 180000 }); return f; };
          const rec: Record<string, unknown> = { world: w, prof: pn, spot: s.id, hook };
          if (!hook) { console.log(`  ${s.id}: no weather hook`); results.push(rec); await o.page.evaluate(THAW); continue; }
          rec.off = await o.page.evaluate(HOLD(null)); const off = await shot('off');
          const meta = await sharp(off).metadata();
          const scale = pn === 'desktop' ? 1 : 0.5, ww = Math.round(meta.width! * scale), hh = Math.round(meta.height! * scale);
          const offRaw = await raw(off), offSmall = await sharp(off).resize(ww, hh).toBuffer();
          // the control: the same OFF frame rendered again with nothing switched (the renderer's own frame-to-frame noise)
          await o.page.evaluate(HOLD(null)); const offB = await shot('offB');
          rec.control = pixelDiff(offRaw, await raw(offB)); fs.rmSync(offB, { force: true });
          rec.variants = {};
          for (const v of VARIANTS) {
            const st = await o.page.evaluate(HOLD(v)); const f = await shot(v);
            const d = pixelDiff(offRaw, await raw(f));
            (rec.variants as Record<string, unknown>)[v] = { diff: d, state: st };
            const r = await sharp(f).resize(ww, hh).toBuffer();
            await sharp({ create: { width: ww * 2 + 8, height: hh, channels: 3, background: { r: 255, g: 255, b: 255 } } })
              .composite([{ input: offSmall, left: 0, top: 0 }, { input: r, left: ww + 8, top: 0 }]).jpeg({ quality: 86 }).toFile(`${base}-${v}.jpg`);
            fs.rmSync(f, { force: true });
          }
          await o.page.evaluate(HOLD(null)); const off2 = await shot('off2');
          rec.offVsOff2 = pixelDiff(offRaw, await raw(off2));
          fs.rmSync(off2, { force: true });
          await o.page.evaluate(THAW);
          results.push(rec);
          const vs = rec.variants as Record<string, { diff: unknown; state: { wetMats: number; skyMats: number; skyPlugins: number; rainAlpha: number; puddles: number } }>;
          console.log(`  ${s.id}: control ${JSON.stringify(rec.control)} off→off2 ${JSON.stringify(rec.offVsOff2)} | ${Object.entries(vs).map(([k, x]) => `${k} ${JSON.stringify(x.diff)}`).join(' | ')} | wet ${vs.rain?.state.wetMats} puddles ${vs.rain?.state.puddles} sky ${vs.rain?.state.skyMats} skyPlugins ${vs.rain?.state.skyPlugins}`);
          fs.writeFileSync(jsonPath, JSON.stringify(results, null, 1));
        }
        console.log(`[${w} ${pn}] ${((Date.now() - T0) / 1000).toFixed(0)}s`);
        await o.ctx.close();
      }
    }
  }
} finally { await browser.close(); srv.stop(); }
