// OPEN-FIRE screens (lane/open-fire): the real story page: the move list, why a press did nothing, and the trainer, on a phone upright and
// sideways and on a desk. Touch where the size is a phone.   npx tsx scripts/probes/open-fire/screens.mts <out> [--sizes=phone,side,desk]
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), OUT = path.resolve(process.argv[2]), PORT = Number(process.env.PORT ?? 4003);
const sizes = (process.argv.find((a) => a.startsWith('--sizes='))?.split('=')[1] ?? 'phone,side,desk').split(',');
const SITE = path.join(OUT, 'site'), PAGE = path.join(SITE, 'play/adventure');
fs.mkdirSync(PAGE, { recursive: true });
await createRequire(path.join(APP, 'package.json'))('esbuild').build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'screens-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 's.js'),
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 's.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(PAGE, 'index.html'), '<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/s.css"></head><body style="margin:0;background:#000"><div id="root"></div><script src="/s.js"></script></body></html>');
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { server.kill(); });
const U = `http://127.0.0.1:${PORT}/play/adventure/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(U)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 200)); }
const vclock = fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8');
const VIEW: Record<string, object> = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, side: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all(sizes.map(async (size) => {
  const page = await (await browser.newContext(VIEW[size])).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript('window.__name = (f) => f');
  const shot = async (n: string) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, `${size}-${n}.jpg`), type: 'jpeg', quality: 72 }); };
  const feel = encodeURIComponent(JSON.stringify({ 'story.trainer': Number(process.argv.find((a) => a.startsWith('--trainer='))?.split('=')[1] ?? 1), 'combat.stickStrikesV1': 1 }));
  await page.goto(`${U}?after=ch02&feel=${feel}`, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 75000 })
    .catch(async (e) => { await shot('failed'); console.log(size, 'NO START', errors, (await page.evaluate('document.body.innerText') as string).slice(0, 300)); throw e; });
  const toggle = page.getByTestId('adventure-controls-toggle');
  if (await toggle.count()) { await toggle.click(); await shot('moves'); const box = page.getByTestId('adventure-moves'); await box.evaluate((e) => { e.scrollTop = e.scrollHeight * 0.45; }); await shot('moves2'); await toggle.click().catch(() => {}); }
  await page.getByTestId('adventure-start').click();
  await page.waitForFunction('window.__FEL_DEV__?.scene?.metadata?.adventure?.session', null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const note = () => page.getByTestId('adventure-note').textContent({ timeout: 3000 }).catch(() => null);
  const game = (js: string) => page.evaluate(`(() => { const a = window.__FEL_DEV__.scene.metadata.adventure, s = a.session, h = s.host, p = h.player; ${js} })()`);
  const press = async (dir: string) => { await page.keyboard.press(dir, { delay: 120 }); await page.waitForTimeout(500); };
  await press('2'); console.log(size, 'FUSE:', await note()); await shot('note');
  await game(`p.pos.x = ${size === 'phone' ? 8.2 : 10.2}; p.pos.y = 0; p.pos.z = ${size === 'phone' ? -13.1 : -13.2}; p.vel.x = p.vel.z = 0; p.facingYaw = Math.PI * 1.2; h.movement.reset(p.id);`);
  await page.waitForTimeout(1500); console.log(size, 'BESIDE:', await note()); await shot('trainer');
  // the note never lies on a button
  console.log(size, 'NOTE OVER BUTTONS:', await page.evaluate(() => { const n = document.querySelector('[data-testid="adventure-note"]')!.getBoundingClientRect(); return [...document.querySelectorAll('button, [role="button"], [aria-label]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.width < 200 && r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top; }).map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').slice(0, 20)); }));
  const feet = (when: string) => page.evaluate(`(() => { const s = window.__FEL_DEV__.scene, k = s.skeletons.find((q) => { const b = q.bones.find((v) => /Hips$/.test(v.name)), n = b && b.getTransformNode(), p = n && n.getAbsolutePosition(); return p && Math.hypot(p.x - 9, p.z + 15) < 0.3; });
    const g = (q) => k.bones.find((b) => new RegExp(q + '$').test(b.name)).getTransformNode().getAbsolutePosition(), l = g('LeftFoot'), r = g('RightFoot'), h = g('Hips'); return 'feet apart ' + Math.hypot(l.x - r.x, l.z - r.z).toFixed(3) + ' m, off the hips ' + Math.hypot((l.x + r.x) / 2 - h.x, (l.z + r.z) / 2 - h.z).toFixed(3) + ' m'; })()`).then((v) => console.log(size, 'TRAINER', when, v));
  await feet('standing (0.168 and under 0.04 is right)');
  // what the trainer costs, looking all round: twelve directions, each frame drawn with the body and without it
  if (process.argv.includes('--cost')) {
    await page.waitForTimeout(12000);
    console.log(size, 'PICTURES', await page.evaluate('window.__texMb()'));
    console.log(size, 'TRAINER COST', await page.evaluate(`new Promise((done) => { const s = window.__FEL_DEV__.scene, P = WebGL2RenderingContext.prototype, h = s.metadata.adventure.session.host, p = h.player.pos; let n = 0, f = 0;
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[k]; P[k] = function (...a) { n++; return o.apply(this, a); }; }
      const cam = s.activeCamera, r = Math.hypot(cam.position.x - p.x, cam.position.z - p.z), y = cam.position.y, rows = [], names = {};
      const near = (m) => { const c = m.skeleton && m.getBoundingInfo().boundingBox.centerWorld; return c && Math.hypot(c.x - 9, c.z + 15) < 0.6; };
      const body = s.meshes.filter(near), keep = body.map((m) => m.layerMask), show = (on) => body.forEach((m, i) => { m.isVisible = on; m.layerMask = on ? keep[i] : 0; });
      const look = s.onBeforeRenderObservable.add(() => { const a = Math.floor(f / 8) * Math.PI / 6, v = cam.position.clone(); cam.position.set(p.x + Math.sin(a) * r, y, p.z + Math.cos(a) * r); cam.setTarget(v.set(p.x, p.y + 1.2, p.z)); cam.computeWorldMatrix(true); });
      const o = s.onAfterRenderObservable.add(() => { const i = Math.floor(f / 8), q = f % 8; if (q === 3) { rows[i] = [n, s.getActiveMeshes().length]; const A = s.getActiveMeshes(); names[i] = []; for (let k = 0; k < A.length; k++) names[i].push(A.data[k].name); show(false); } if (q === 7) { rows[i].push(n, s.getActiveMeshes().length); show(true); } n = 0; if (++f < 96) return;
        s.onAfterRenderObservable.remove(o); s.onBeforeRenderObservable.remove(look); const w = (k) => Math.max(...rows.map((x) => x[k])), worst = rows.findIndex((x) => x[1] === w(1));
        done('worst of 12: with ' + w(0) + ' draws, ' + w(1) + ' meshes; without ' + w(2) + ' draws, ' + w(3) + ' meshes | all ' + JSON.stringify(rows) + ' | body ' + body.map((m) => m.name).join() + ' | worst view ' + names[worst].join()); }); })`));
    return;
  }
  // the lesson on the frame clock: the note and the trainer's throw last under two seconds, which a slow machine never shows
  await page.evaluate('window.__VC_CFG = { startPaused: false, seed: 7 }'); await page.evaluate(vclock);
  for (const [name, cam] of [['hands', null], ['close', [-1.7, 1.5, 2.3]]] as const) {
    const url = await page.evaluate(`new Promise((done) => {
      const s = window.__FEL_DEV__.scene, c = s.getEngine().getRenderingCanvas(), cam = ${JSON.stringify(cam)}, m = s.activeCamera, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { key: '1', code: 'Digit1' }));
      const look = cam && s.onBeforeRenderObservable.add(() => { const v = m.position.clone(); m.position.set(9 + cam[0], cam[1], -15 + cam[2]); m.setTarget(v.set(9, 1.05, -15)); m.computeWorldMatrix(true); });
      let f = 0; const o = s.onAfterRenderObservable.add(() => { f++; if (f === 5) key('keydown'); if (f === 9) key('keyup'); if (f < 30) return; s.onAfterRenderObservable.remove(o); if (look) s.onBeforeRenderObservable.remove(look); done(c.toDataURL('image/jpeg', 0.9)); });
    })`) as string;
    fs.writeFileSync(path.join(OUT, `${size}-${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.evaluate('new Promise((r) => { let n = 0; const s = window.__FEL_DEV__.scene, o = s.onAfterRenderObservable.add(() => { if (++n > 150) { s.onAfterRenderObservable.remove(o); r(); } }); })'); await feet('after the throw');
  console.log(size, 'LESSON:', await note()); await shot('learned');
  console.log(size, 'known', await game('return h.loadout.known.join(" ") + " | " + h.loadout.equipped.join(" ")'), errors.length ? errors : '');
}));
await browser.close(); server.kill(); process.exit(0);
