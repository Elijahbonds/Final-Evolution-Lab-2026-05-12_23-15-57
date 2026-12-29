// QUALITY-P4 (2026-12-29): one scene of a built rig site, pictured after an optional press, at the three sizes; and the box of every
// element a selector names (drawn box, and the box that takes a tap: the element with its ::before slop).
//   npx tsx scripts/probes/quality-p3/still.mts <outDir> --site=<tag> --tag=<tag> --scene=threepoint [--sizes=phone,side,desk]
//        [--press='Settings'] [--click='[data-splash-options]'] [--read='[role=radio]'] [--wait='tap to start'] [--port=3771] [--rig=quality-p3|visual-pass]
// The site is one states.mts built (`states.mts <outDir> --tag=<tag> --build-only`), or with --rig=visual-pass the screens site
// (`screens-static.mts <outDir>`, served from <outDir>/site-screens). Writes <outDir>/still/<tag>-<size>-<scene>.jpg and
// <outDir>/still-<tag>.json.
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p4');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const TAG = arg('tag') ?? 'after';
const SITE = arg('rig') === 'visual-pass' ? path.join(OUT, arg('site') ?? 'site-screens') : path.join(OUT, `site-${arg('site') ?? TAG}`);
const PORT = Number(arg('port') ?? 3771);
const SCENE = arg('scene') ?? 'threepoint';
const PRESS = arg('press') ?? '';
const CLICK = arg('click') ?? '';
const READ_SEL = arg('read') ?? '';
const WAIT = arg('wait') ?? '';
const SZ = ((arg('sizes') ?? 'phone,side,desk').split(',')) as SizeId[];
const SHOTS = path.join(OUT, 'still'); fs.mkdirSync(SHOTS, { recursive: true });

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const outFile = path.join(OUT, `still-${TAG}.json`);
const results: Record<string, unknown> = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const size of SZ) {
  const ctx = await browser.newContext(SIZES[size]);
  const page = await ctx.newPage();
  const id = `${size}-${SCENE.replace(/[?&=]/g, '_')}`;
  try {
    await page.goto(`${base}#${SCENE}`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
    if (WAIT) await page.getByText(new RegExp(WAIT, 'i')).first().waitFor({ state: 'visible', timeout: 240000 }).catch(() => console.log('  not seen:', WAIT));
    await page.waitForTimeout(900);
    // --click=<selector>: the element's own click (a button the pointer cannot be aimed at by its words)
    if (CLICK) { const ok = await page.evaluate((sel) => { const el = document.querySelector(sel) as HTMLElement | null; el?.click(); return !!el; }, CLICK); if (!ok) console.log('  not found:', CLICK); await page.waitForTimeout(900); }
    if (PRESS) {
      // the first match that is drawn: a desktop also holds the word in a menu that is closed
      let bb: { x: number; y: number; width: number; height: number } | null = null;
      for (const b of await page.getByText(new RegExp(PRESS, 'i')).all()) { const r = await b.boundingBox({ timeout: 5000 }).catch(() => null); if (r && r.width > 0 && r.height > 0) { bb = r; break; } }
      if (bb) { if (SIZES[size].hasTouch) await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); else await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); } else console.log('  not found:', PRESS);
      await page.waitForTimeout(900);
    }
    // what is read is what is pictured: bring it into view first (a card's options can sit under the fold of a phone)
    if (READ_SEL) { await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), READ_SEL); await page.waitForTimeout(400); }
    const read = READ_SEL ? await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect(); const b = getComputedStyle(el, '::before');
      // the tap box: the ::before slop is centred on the element (HUD_TAP_SLOP) or spans it and is centred up and down (HUD_TAP_SLOP_Y)
      const bw = b.content !== 'none' ? parseFloat(b.width) || 0 : 0, bh = b.content !== 'none' ? parseFloat(b.height) || 0 : 0;
      const s = getComputedStyle(el);
      return { text: (el.textContent || '').trim().slice(0, 40), color: s.color, drawn: [Math.round(r.left * 10) / 10, Math.round(r.top * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10], tap: [Math.round(Math.max(r.width, bw) * 10) / 10, Math.round(Math.max(r.height, bh) * 10) / 10] };
    }), READ_SEL) : null;
    const file = `${TAG}-${id}.jpg`;
    await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 90, timeout: 240000 });
    results[id] = { file, read };
    console.log(id, 'ok', read ? JSON.stringify(read) : '');
  } catch (e) { results[id] = { error: String(e).slice(0, 200) }; console.log(id, 'FAILED', String(e).slice(0, 160)); }
  fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
  await ctx.close().catch(() => {});
}
await browser.close().catch(() => {});
stop();
console.log('done');
process.exit(0);
