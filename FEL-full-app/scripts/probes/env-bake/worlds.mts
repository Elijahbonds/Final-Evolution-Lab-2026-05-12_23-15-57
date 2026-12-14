// lane/env-bake (2026-12-08): the three worlds on the static esbuild pages the world lanes' rigs use, in one site, for the offline bake
// (scripts/art/bake-light.mts) and the evidence rig (./rig.mts). Read-only: builds a site under <site>, serves it, opens a world.
//   Venice      scripts/probes/physics-arena/entry.mjs (?mode=venice_hub), as scripts/probes/env-venice/shots.mjs
//   Stonerise   scripts/probes/improve-world/story-entry.tsx (the /play/adventure stage), as scripts/probes/env-world1/w1-rig.mts
//   Sanctuary   scripts/probes/sanctuary/garden-entry.ts, as scripts/probes/env-sanctuary/garden-art.mts
import { createRequire } from 'node:module';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, BrowserContext, Page } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.resolve(HERE, '../../..');
export type World = 'venice' | 'stonerise' | 'sanctuary';
export const WORLDS: World[] = ['venice', 'stonerise', 'sanctuary'];

const BANNER = { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' };
const LOADER = { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' } as const;

/** Bundle the three pages into `site` (skipped when they are there and `fresh` is false). */
export async function buildSite(site: string, fresh = false): Promise<void> {
  const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
  fs.mkdirSync(path.join(site, 'play/adventure'), { recursive: true });
  const common = { absWorkingDir: APP, bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: BANNER, loader: LOADER, logLevel: 'error' };
  if (fresh || !fs.existsSync(path.join(site, 'ev.js'))) {
    await esbuild.build({ ...common, entryPoints: [path.join(APP, 'scripts/probes/physics-arena/entry.mjs')], outfile: path.join(site, 'ev.js') });
    fs.writeFileSync(path.join(site, 'ev.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;outline:none}</style></head><body><canvas id="c"></canvas><script src="/ev.js"></script></body></html>');
  }
  if (fresh || !fs.existsSync(path.join(site, 'story.js'))) {
    await esbuild.build({ ...common, jsx: 'automatic', entryPoints: [path.join(APP, 'scripts/probes/improve-world/story-entry.tsx')], outfile: path.join(site, 'story.js') });
    execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(site, 'story.css')], { cwd: APP, stdio: 'ignore' });
    fs.writeFileSync(path.join(site, 'play/adventure/index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>');
  }
  if (fresh || !fs.existsSync(path.join(site, 'garden.js'))) {
    await esbuild.build({ ...common, entryPoints: [path.join(APP, 'scripts/probes/sanctuary/garden-entry.ts')], outfile: path.join(site, 'garden.js') });
    fs.writeFileSync(path.join(site, 'garden.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="garden.js"></script></body></html>');
  }
}

/** Serve the site (+ the app's public/) on `port`; stop it with the returned function (by its own PID). */
export async function serve(site: string, port: number): Promise<{ origin: string; stop: () => void; proc: ChildProcess }> {
  const proc = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(port)], { stdio: 'ignore' });
  const stop = () => { try { proc.kill(); } catch { /* gone */ } };
  process.on('exit', stop);
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${origin}/ev.html`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }
  return { origin, stop, proc };
}

export const SEED = `{ let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }`;
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Profile { name: string; w: number; h: number; dpr: number; touch: boolean; tier: 'desktop' | 'mobile' }
export const PROFILES: Record<string, Profile> = {
  desktop: { name: 'desktop', w: 1024, h: 576, dpr: 1, touch: false, tier: 'desktop' },
  phone: { name: 'phone', w: 390, h: 844, dpr: 3, touch: true, tier: 'mobile' },
  sideways: { name: 'sideways', w: 844, h: 390, dpr: 3, touch: true, tier: 'mobile' },
};

/** The evidence spots: three per world, from the player's usual camera. */
export const SPOTS: Record<World, Array<{ id: string; query?: string; warp?: { x: number; z: number; yaw: number }; legs?: Array<[number, number]> }>> = {
  venice: [{ id: 'gate' }, { id: 'run', query: 'spot=court.run' }, { id: 'pier', query: 'spot=pier.end' }],
  stonerise: [{ id: 'causeway', warp: { x: 0, z: -566, yaw: 0 } }, { id: 'field', warp: { x: 0, z: -330, yaw: 0 } }, { id: 'arena', warp: { x: 0, z: -176, yaw: 0 } }],
  sanctuary: [{ id: 'gate', legs: [] }, { id: 'plaza', legs: [[-3.5, -9.5]] }, { id: 'shelter', legs: [[5, -10], [0, -16.5]] }],
};

const SEAM = 'window.__FEL_DEV__.scene.metadata.adventure';
const settle = async (page: Page, maxS = 100) => {
  for (let i = 0, last = -1, st = 0; i < maxS * 2 && st < 8; i++) {
    const n = await page.evaluate(() => (window as unknown as { __FEL_DEV__: { scene: { meshes: unknown[] } } }).__FEL_DEV__.scene.meshes.length).catch(() => -1);
    st = n === last ? st + 1 : 0; last = n; await sleep(500);
  }
};

/** Open a world on a profile with feel overrides; returns once the scenery has landed. `query` adds to the page's query. */
export async function openWorld(browser: Browser, origin: string, world: World, p: Profile, feel: Record<string, number>, query = '', throttle = 1, init = ''): Promise<{ ctx: BrowserContext; page: Page; errors: string[]; lines: string[]; ok: boolean; readySec: number }> {
  const ctx = await browser.newContext({ viewport: { width: p.w, height: p.h }, deviceScaleFactor: p.dpr, isMobile: p.touch, hasTouch: p.touch });
  await ctx.addInitScript({ content: SEED + init });
  const page = await ctx.newPage();
  const errors: string[] = [], lines: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/\[FEL-BAKE|story dress: \d+ props/.test(t) && lines.length < 60) { lines.push(t.slice(0, 240)); if (process.env.ECHO) console.log(`   page: ${t.slice(0, 200)}`); } });
  if (throttle !== 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  const fq = Object.keys(feel).length ? `feel=${encodeURIComponent(JSON.stringify(feel))}` : '';
  const q = [`tier=${p.tier}`, 'perf=off', fq, query].filter(Boolean).join('&');
  const t0 = Date.now();
  let ok = false;
  try {
    if (world === 'venice') {
      await page.goto(`${origin}/ev.html?mode=venice_hub&${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => (window as unknown as { __phase?: string; __err?: string }).__phase === 'playing' || !!(window as unknown as { __err?: string }).__err, null, { timeout: 300000, polling: 250 });
      ok = !(await page.evaluate(() => (window as unknown as { __err?: string }).__err ?? null));
      if (ok) await settle(page);
    } else if (world === 'sanctuary') {
      await page.addInitScript(`(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`);
      await page.goto(`${origin}/garden.html?seed=1&${q}`, { timeout: 180000 });
      await page.waitForFunction(() => { const w = window as unknown as { __ttfp?: number; __err?: string }; return !!w.__ttfp || !!w.__err; }, null, { timeout: 300000 });
      ok = !(await page.evaluate('window.__err ?? null'));
      if (ok) { await sleep(3000); await settle(page, 60); }
    } else {
      let propsAt = 0;
      page.on('console', (m) => { if (/story dress: \d+ props/.test(m.text())) propsAt = Date.now(); });
      await page.goto(`${origin}/play/adventure/index.html?beat=b05-rail&${q}`, { waitUntil: 'load' });
      const press = (l: ReturnType<Page['locator']>) => (p.touch ? l.tap() : l.click()).catch(() => {});
      const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid')).catch(() => null);
      if (pick === 'adventure-partner-picker') {
        await press(page.locator('[data-testid^="partner-species-"]').first());
        await page.waitForTimeout(300);
        await press(page.getByTestId('adventure-partner-confirm'));
      }
      ok = await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }).then(() => true).catch(() => false);
      if (ok) {
        await press(page.getByTestId('adventure-start'));
        for (let k = 0; k < 40; k++) {
          const paused = await page.evaluate(`(() => { const a = ${SEAM}; if (!a) return null; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`).catch(() => null);
          if (paused === false) break;
          await sleep(300);
        }
        const end = Date.now() + 240000;
        while (!propsAt && Date.now() < end) await sleep(500);
        await sleep(1500);
        await warp(page, { x: 0, z: -330, yaw: 0 }, 2500);
        await settle(page, 30);
      }
    }
  } catch (e) { errors.push(`open: ${String((e as Error).message).slice(0, 200)}`); ok = false; }
  return { ctx, page, errors, lines, ok, readySec: (Date.now() - t0) / 1000 };
}

/** World 1: the party warped to a spot (the runtime's own warp, so the camera snaps), facing `yaw`. */
export async function warp(page: Page, s: { x: number; z: number; yaw: number }, ms = 2500): Promise<void> {
  await page.evaluate(`(() => { const a = ${SEAM}; a.session.runtime.warpParty('w1', 'w1.start'); const p = a.host.player;
    p.pos.x = ${s.x}; p.pos.z = ${s.z}; p.pos.y = 0; p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; p.facingYaw = ${s.yaw};
    const q = a.host.partnerActor; if (q) { q.pos.x = ${s.x} + 1.6; q.pos.z = ${s.z} - 1.2; q.pos.y = 0; } })()`);
  await page.waitForTimeout(ms);
}

/** The Sanctuary: walk the player to (x, z) by the garden's probe drive. */
export async function walkTo(page: Page, x: number, z: number, maxSec = 70): Promise<boolean> {
  const t0 = Date.now();
  await page.evaluate(`window.__drive({ x: ${x}, z: ${z} })`);
  try {
    while ((Date.now() - t0) / 1000 < maxSec) {
      const d = await page.evaluate(`(() => { const c = window.__sanct(); return Math.hypot(${x} - c.x, ${z} - c.z); })()`) as number;
      if (d < 1.5) return true;
      await page.waitForTimeout(250);
    }
    return false;
  } finally { await page.evaluate('window.__drive(null)'); }
}
