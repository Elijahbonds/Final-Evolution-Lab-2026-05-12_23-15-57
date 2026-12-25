// lane/builder-bar: pictures of the Studio (./page.tsx on a static page).
//   PAGE=http://127.0.0.1:3985/studio.html PROFILE=portrait|desktop PLAN=<plan.json> OUT=<dir> npx tsx scripts/probes/builder-bar/shots.mts
// PLAN = { studio: [{ name, feel?, who?, steps: [[<what>, <arg>, <shot name>?], ...] }], stage: [{ name, feel?, looks: [{ name, look, cams: [<cam name>] }] }] }
//   what: tab (a tab's label), click (an accessible name), press (a key), wait (ms), scroll (px in the editor), slide ([label, value])
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import { answers, PLAYERS } from '../hero-closet/players.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3985/studio.html', OUT = process.env.OUT ?? '/tmp/builder-bar', PROFILE = process.env.PROFILE ?? 'portrait';
const PLAN = JSON.parse(fs.readFileSync(process.env.PLAN!, 'utf8'));
const VIEW = PROFILE === 'desktop' ? { w: 1440, h: 900, dpr: 1, mobile: false } : { w: 390, h: 844, dpr: 2, mobile: true };
/** target height (m), distance (m), degrees round the body (0 = in front, + = the player's left), height above the target (m), sideways (m, + = the player's left) */
const CAMS: Record<string, [number, number, number, number, number?]> = {
  face: [1.63, 0.62, 14, 0.02], front: [1.63, 0.62, 0, 0.0], side: [1.63, 0.62, 80, 0.0], three: [1.63, 0.68, 38, 0.03], bust: [1.45, 1.35, 15, 0.05], full: [0.93, 3.0, 20, 0.15], back: [1.25, 1.7, 180, 0.1], fullback: [0.93, 3.0, 200, 0.15],
  armR: [1.12, 1.0, -30, 0.1, -0.38], armL: [1.12, 1.0, 30, 0.1, 0.38], forearm: [1.0, 0.6, -20, 0.05, -0.45], armOut: [1.12, 1.0, -90, 0.1, -0.38], legs: [0.5, 1.5, 20, 0.1], chest: [1.35, 0.8, 0, 0.05], neck: [1.5, 0.55, 40, 0.0],
};
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(view: string, feel: Record<string, number> | undefined, who = 'fresh'): Promise<{ p: Page; close: () => Promise<void> }> {
  const a = answers(PLAYERS[who]), ctx = await b.newContext({ viewport: { width: VIEW.w, height: view === 'stage' && VIEW.mobile ? 560 : VIEW.h }, deviceScaleFactor: VIEW.dpr, isMobile: VIEW.mobile, hasTouch: VIEW.mobile });
  await ctx.addInitScript({ content: `window.__name = (f) => f; try { localStorage.setItem('fel.studio.walkthrough.v1', 'done'); } catch {}` });
  await ctx.route('**/api/**', (r) => { const u = r.request().url(); if (/v1\/closet/.test(u)) return a.closet ? r.fulfill({ json: { ...(a.closet as object), owned: [] } }) : r.fulfill({ status: 401, json: {} }); if (/hero-body/.test(u)) return r.fulfill({ json: a.body as object }); return r.fulfill({ status: 404, json: {} }); });
  const p = await ctx.newPage(); p.setDefaultTimeout(180000);
  p.on('pageerror', (e) => say(`pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (m.type() === 'error' && !/404|401/.test(m.text()) || /FEL-HERO/.test(m.text())) say(m.text().slice(0, 300)); });
  await p.goto(`${PAGE}?view=${view}${Object.entries(feel ?? {}).map(([k, v]) => `&${k}=${v}`).join('')}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!(window as any).__FEL_PREVIEW__, null, { polling: 300 });
  return { p, close: () => ctx.close().catch(() => undefined) };
}
/** wait for the stage to stop working: no paint pending, then some frames */
const settle = async (p: Page, ms = 1500): Promise<void> => { await p.waitForTimeout(ms); for (let i = 0; i < 60; i++) { const busy = await p.evaluate(() => { const s = (window as any).__api?.current?.stats?.(); return s ? s.reasons.some((r: string) => /paint|camera/.test(r)) : false; }); if (!busy) break; await p.waitForTimeout(500); } await p.waitForTimeout(400); };
for (const c of PLAN.studio ?? []) {
  if (c.only && c.only !== PROFILE) continue;
  let s: Awaited<ReturnType<typeof open>> | null = null;
  try {
    s = await open('studio', c.feel, c.who); const p = s.p; await settle(p, 4000);
    for (const [what, arg, shot] of c.steps) {
      const t = Date.now();
      if (what === 'tab') await p.locator('aside button', { hasText: new RegExp(`^${arg}$`) }).first().click();
      else if (what === 'click') await p.getByRole('button', { name: arg }).first().click({ timeout: 8000 });
      else if (what === 'press') await p.keyboard.press(arg);
      else if (what === 'scroll') await p.evaluate((y) => { const a = document.querySelector('aside'); const e = a && [a, ...a.querySelectorAll('*')].find((n) => n.scrollHeight > n.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(n).overflowY)); if (e) e.scrollTop = y; }, arg);
      else if (what === 'slide') await p.getByLabel(arg[0], { exact: true }).first().fill(String(arg[1]));
      else if (what === 'eval') say(`${c.name} ${JSON.stringify(await p.evaluate(arg))}`);
      else if (what === 'wait') await p.waitForTimeout(arg);
      if (shot) { await settle(p, 1200); await p.screenshot({ path: `${OUT}/${PROFILE}-${c.name}-${shot}.jpg`, type: 'jpeg', quality: 88 }); say(`${c.name} ${shot} ${Date.now() - t} ms`); }
    }
  } catch (e) { say(`${c.name} FAILED ${(e as Error).message.slice(0, 300)}`); } finally { await s?.close(); }
}
for (const g of PLAN.stage ?? []) {
  if (g.only && g.only !== PROFILE) continue;
  let s: Awaited<ReturnType<typeof open>> | null = null;
  try {
    s = await open('stage', g.feel); const p = s.p;
    await p.evaluate(() => { const v = (window as any).__FEL_PREVIEW__; (window as any).__api.current?.setAutoSpin(false); void v; });
    for (const l of g.looks) {
      await p.evaluate((x) => (window as any).__look(x), l.look); await settle(p, l.wait ?? 2500);
      for (const cam of l.cams) {
        const ok = await p.evaluate(({ c, raster }) => {
          const { scene, stage } = (window as any).__FEL_PREVIEW__; if (!stage || !scene) return 'no stage';
          stage.setAutoSpin?.(false); stage.autoSpin = false; const root = stage.body?.root; if (root) root.rotation.y = 0; void raster;
          const cam = scene.activeCamera, V = cam.position.constructor, a = c[2] * Math.PI / 180, right = root ? 1 : 1, x = (c[4] ?? 0) * right;
          cam.minZ = 0.02; cam.lowerRadiusLimit = 0.1; stage.applyCamera = () => undefined;   // the stage lets go of the camera
          const T = new V(x, c[0], 0); cam.setTarget(T); cam.setPosition(new V(T.x + Math.sin(a) * c[1], T.y + c[3], T.z + Math.cos(a) * c[1])); stage.gate.kick(2000); return 'ok';
        }, { c: CAMS[cam], raster: 1 });
        if (ok !== 'ok') { say(ok); continue; }
        await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/${PROFILE}-${g.name}-${l.name}-${cam}.jpg`, type: 'jpeg', quality: 90 });
      }
      say(`${g.name} ${l.name}`);
    }
  } catch (e) { say(`${g.name} FAILED ${(e as Error).message.slice(0, 400)}`); } finally { await s?.close(); }
}
await b.close(); process.exit(0);
