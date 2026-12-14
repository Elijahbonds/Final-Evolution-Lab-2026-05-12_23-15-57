// ENV-BAKE evidence rig (lane/env-bake, 2026-12-08): before | after pictures of the baked light and reflections, the same frozen frame.
// Read-only: writes JPGs and a JSON in OUT.
//
//   JOB=shots  per WORLD and PROFILE (desktop 1024×576 DPR 1; phone 390×844 DPR 3, the mobile tier), the world as shipped, the player
//              at three spots (./worlds.mts SPOTS); at each the game loop is FROZEN and the same frame rendered with the bake ON, OFF
//              (window.__FEL_ART_BAKE__.live.setAll(false): every plugin disabled, every reflection put back), ON again. Writes
//              <world>-<profile>-<spot>-{on,off,on2}.png and <world>-<profile>-<spot>-before-after.jpg (left = OFF = before, right = ON),
//              and the pixel difference on→on2 (≈ 0: the switch restores itself) and off→on (what the bake changes).
//   env: OUT, SITE (built by scripts/art/bake-light.mts BUNDLE_ONLY=1), PORT (3953), WORLDS, PROFILES (desktop,phone), SPOTS, FEEL (json)
//   PORT=3953 OUT=<dir> SITE=<site> /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/env-bake/rig.mts
//   --selftest: the pixel-difference maths on two known buffers (the control).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { APP, PROFILES, SPOTS, WORLDS, openWorld, serve, sleep, walkTo, warp, type World } from './worlds.mts';

/** Pure: mean absolute difference per channel (0–255) and the share of pixels whose largest channel moved more than `tol`. */
export function pixelDiff(a: Uint8Array, b: Uint8Array, channels = 3, tol = 8): { mean: number; changed: number } {
  if (a.length !== b.length) return { mean: 255, changed: 1 };
  let sum = 0, changed = 0;
  const n = a.length / channels;
  for (let i = 0; i < a.length; i += channels) {
    let worst = 0;
    for (let c = 0; c < Math.min(3, channels); c++) { const d = Math.abs(a[i + c] - b[i + c]); sum += d; if (d > worst) worst = d; }
    if (worst > tol) changed++;
  }
  return { mean: +(sum / (n * Math.min(3, channels))).toFixed(3), changed: +(changed / n).toFixed(4) };
}

if (process.argv[2] === '--selftest') {
  const a = new Uint8Array(4 * 3).fill(100), b = new Uint8Array(4 * 3).fill(100);
  b[0] = 160; b[1] = 160; b[2] = 160;
  const same = pixelDiff(a, a), one = pixelDiff(a, b);
  const ok = same.mean === 0 && same.changed === 0 && one.changed === 0.25 && Math.abs(one.mean - 15) < 1e-9 && pixelDiff(a, new Uint8Array(3)).mean === 255;
  console.log(ok ? 'SELFTEST PASS (3 checks)' : `SELFTEST FAIL ${JSON.stringify({ same, one })}`);
  process.exit(ok ? 0 : 1);
}

const OUT = process.env.OUT ?? '/tmp/env-bake-rig';
const SITE = process.env.SITE ?? path.join(OUT, 'site');
const PORT = Number(process.env.PORT ?? 3953);
const worlds = (process.env.WORLDS ?? WORLDS.join(',')).split(',').filter(Boolean) as World[];
const profiles = (process.env.PROFILES ?? 'desktop,phone').split(',').filter(Boolean);
const only = (process.env.SPOTS ?? '').split(',').filter(Boolean);
/** FEEL='{"art.bakeSanctuary":2}': knob overrides for the load (the Sanctuary ships its gate off since 2026-12-14). */
const FEEL = JSON.parse(process.env.FEEL ?? '{}') as Record<string, number>;
fs.mkdirSync(OUT, { recursive: true });

const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false;
  const w1 = s.metadata && s.metadata.felArtWorld1; if (w1 && w1.freeze) w1.freeze(true); s.render(); const b = window.__FEL_ART_BAKE__; return !!(b && b.live); })()`;
const RENDER = (on: boolean | null) => `(async () => { const s = window.__FEL_DEV__.scene; const b = window.__FEL_ART_BAKE__; const live = b && b.live;
  if (live && ${on !== null}) live.setAll(${!!on});
  for (let i = 0; i < 80; i++) { s.render(); if (s.isReady(true)) break; await new Promise((r) => setTimeout(r, 150)); }
  s.render(); s.render(); return live ? live.state() : null; })()`;
const THAW = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; const w1 = s.metadata && s.metadata.felArtWorld1; if (w1 && w1.freeze) w1.freeze(false); for (const f of window.__loops || []) e.runRenderLoop(f); })()`;

const { chromium } = createRequire(path.join(APP, 'package.json'))('playwright-core') as typeof import('playwright-core');
const { chromiumExe } = await import('../_chromium.mts');
const srv = await serve(SITE, PORT);
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const results: Record<string, unknown>[] = [];
const jsonPath = path.join(OUT, 'shots.json');
const raw = async (file: string) => { const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return new Uint8Array(data); };

try {
  for (const w of worlds) for (const pn of profiles) {
    const p = PROFILES[pn];
    const spots = SPOTS[w].filter((s) => !only.length || only.includes(s.id));
    // Venice: a spot is where the hub puts you (a load each); World 1 and the Sanctuary: one load, then warp / walk
    const loads = w === 'venice' ? spots.map((s) => [s]) : [spots];
    for (const group of loads) {
      const T0 = Date.now();
      const o = await openWorld(browser, srv.origin, w, p, FEEL, group[0].query ?? '');
      console.log(`[${w} ${pn}] open ${o.ok ? 'ok' : 'FAILED'} ${o.readySec.toFixed(0)}s ${o.lines.filter((l) => /FEL-BAKE/.test(l)).join(' | ')} ${o.errors.slice(0, 2).join(' | ')}`);
      if (!o.ok) { results.push({ world: w, prof: pn, ok: false, errors: o.errors }); await o.ctx.close(); continue; }
      for (const s of group) {
        if (s.warp) await warp(o.page, s.warp, 3000);
        if (s.legs) { for (const [x, z] of s.legs) await walkTo(o.page, x, z); await sleep(1600); }
        const hook = await o.page.evaluate(FREEZE);
        const base = path.join(OUT, `${w}-${pn}-${s.id}`);
        const shot = async (tag: string) => { await o.page.screenshot({ path: `${base}-${tag}.png`, timeout: 180000 }); return `${base}-${tag}.png`; };
        const rec: Record<string, unknown> = { world: w, prof: pn, spot: s.id, hook };
        if (hook) {
          rec.stateOn = await o.page.evaluate(RENDER(true)); const on = await shot('on');
          rec.stateOff = await o.page.evaluate(RENDER(false)); const off = await shot('off');
          await o.page.evaluate(RENDER(true)); const on2 = await shot('on2');
          const [a, b, c] = await Promise.all([raw(on), raw(off), raw(on2)]);
          rec.onVsOn2 = pixelDiff(a, c); rec.offVsOn = pixelDiff(b, a);
          const meta = await sharp(on).metadata();
          const W = meta.width!, H = meta.height!;
          const scale = pn === 'desktop' ? 1 : 0.5;
          const ww = Math.round(W * scale), hh = Math.round(H * scale);
          const [l, r] = await Promise.all([sharp(off).resize(ww, hh).toBuffer(), sharp(on).resize(ww, hh).toBuffer()]);
          await sharp({ create: { width: ww * 2 + 8, height: hh, channels: 3, background: { r: 255, g: 255, b: 255 } } })
            .composite([{ input: l, left: 0, top: 0 }, { input: r, left: ww + 8, top: 0 }]).jpeg({ quality: 86 }).toFile(`${base}-before-after.jpg`);
        } else {
          await o.page.evaluate(RENDER(null)); await shot('base');
        }
        await o.page.evaluate(THAW);
        results.push(rec);
        console.log(`  ${s.id}: ${hook ? `on→on2 ${JSON.stringify(rec.onVsOn2)} off→on ${JSON.stringify(rec.offVsOn)} ${JSON.stringify((rec.stateOn as { ao?: unknown; reflect?: unknown } | null) ?? {})}` : 'no hook (bake not mounted)'}`);
        fs.writeFileSync(jsonPath, JSON.stringify(results, null, 1));
      }
      console.log(`[${w} ${pn}] ${((Date.now() - T0) / 1000).toFixed(0)}s`);
      await o.ctx.close();
    }
  }
} finally { await browser.close(); srv.stop(); }
