// models-q (2026-12-23): Chapter 2's shadow rival beside the player, in the real story page on the phone profile (`story.ch2` on for the
// probe only: it ships 0). The player's parts, materials, colours, maps and body merge are read BEFORE the shadow steps out and again with
// both on screen; then the frame is frozen, the two are stood side by side and photographed.
//   node (inside a gate hold): OUT=<dir> SITE=<ch2-rig's site> PORT=3985 PROFILES=portrait,landscape npx tsx scripts/probes/models-q/shadow.mts
// The page is ch2-rig's bundle (JOB=bundle SITE=<dir> npx tsx scripts/probes/story-ch2/ch2-rig.mts).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const OUT = process.env.OUT ?? '/tmp/models-q-shadow', SITE = process.env.SITE!, PORT = Number(process.env.PORT ?? 3985);
fs.mkdirSync(OUT, { recursive: true });
const VP: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const server = spawn(process.execPath, ['scripts/probes/hoops-gap/serve.mjs', SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).status < 500) break; } catch { /* not yet */ } await sleep(250); }

const A = 'window.__FEL_DEV__.scene.metadata.adventure';
/** The skinned bodies: root → is it drained, how far from the player; and one body's record. */
const LIB = `(() => { if (window.__mq) return; const s = window.__FEL_DEV__.scene;
  const mats = (m) => m.material ? (m.material.subMaterials ? m.material.subMaterials.filter(Boolean) : [m.material]) : [];
  const drained = (m) => mats(m).some((x) => { const p = x.pluginManager && x.pluginManager.getPlugin('FELDrainedLook'); return !!p && p.isEnabled; });
  const col = (c) => c ? [c.r, c.g, c.b].map((v) => +v.toFixed(4)).join(',') : '-';
  window.__mq = {
    bodies() { return s.__felBodyMerge.detail().map((d) => { const root = s.getTransformNodeByName(d.root) || s.getNodeByName(d.root); const ms = root ? root.getChildMeshes(false).filter((m) => m.skeleton) : [];
      const h = ${A}.host.player.pos, p = root ? root.getAbsolutePosition() : h;
      return { root: d.root, drained: ms.filter(drained).length, meshes: ms.length, dist: +Math.hypot(p.x - h.x, p.z - h.z).toFixed(2), groups: d.groups, ineligible: d.ineligible, lastBuild: d.lastBuild }; }); },
    record(name) { const root = s.getTransformNodeByName(name) || s.getNodeByName(name); const o = {};
      for (const m of root.getChildMeshes(false)) if (!m.name.startsWith('__felBody_')) o[m.name + '#' + m.uniqueId] = mats(m).map((x) => [x.uniqueId, x.name, col(x.albedoColor || x.diffuseColor), x.albedoTexture ? x.albedoTexture.uniqueId : '-', x.roughness, x.alpha].join('|')).join(';') + ' v' + m.getTotalVertices() + ' ' + m.isVisible;
      return o; },
    root(name) { return s.getTransformNodeByName(name) || s.getNodeByName(name); },
  }; })()`;

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
for (const prof of (process.env.PROFILES ?? 'portrait,landscape').split(',')) {
  const t0 = Date.now(); const say = (...a: unknown[]) => console.log(`[shadow ${prof} ${Math.round((Date.now() - t0) / 1000)}s]`, ...a);
  const ctx = await browser.newContext({ viewport: VP[prof], deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(); const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 240)));
  page.on('console', (m) => { if (m.type() === 'error' || /FEL-CH2|FEL-CHAR\]/.test(m.text())) errors.push(m.text().slice(0, 240)); });
  try {
    const feel = encodeURIComponent(JSON.stringify({ 'story.ch2': 1, 'story.ch2Grey': 0 }));
    await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?beat=${process.env.BEAT ?? 'b04-first-shots'}&feel=${feel}&perf=off`, { waitUntil: 'load' });
    const pick = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid'));
    if (pick === 'adventure-partner-picker') { await page.locator('[data-testid^="partner-species-"]').first().tap().catch(() => {}); await sleep(300); await page.getByTestId('adventure-partner-confirm').tap(); }
    await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 });
    await page.getByTestId('adventure-start').tap();
    for (let k = 0; k < 60; k++) { if (await page.evaluate(`(() => { const a = ${A}; if (!a) return true; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`) === false) break; await sleep(300); }
    await page.evaluate(`(() => { const a = ${A}; a.session.runtime.warpParty('w2', 'w2.start'); const p = a.host.player; p.pos.x = 6; p.pos.z = 356; p.pos.y = 0; })()`);
    await page.evaluate(LIB);
    const settle = async (want: number) => { for (let k = 0; k < 90; k++) { const b = await page.evaluate('window.__mq.bodies()') as { drained: number; groups: string[] }[]; if (b.length >= want && b.every((x) => x.groups.length && x.groups.every((g) => g.includes('swapped')))) return true; await sleep(1000); } return false; };
    const mergedBefore = await settle(1);
    const before = await page.evaluate('window.__mq.bodies()') as { root: string; dist: number; drained: number; groups: string[] }[];
    const me = [...before].sort((a, b) => a.dist - b.dist)[0];
    const rec0 = await page.evaluate((n) => (window as any).__mq.record(n), me.root);
    say('player', JSON.stringify(me), 'merged', mergedBefore);
    await page.evaluate(`${A}.session.runtime.startEncounter('w2.shadow')`);
    const mergedAfter = await settle(before.length + 1);
    await sleep(3000);
    const after = await page.evaluate('window.__mq.bodies()') as typeof before;
    const mine = after.find((b) => b.root === me.root)!, him = after.find((b) => b.drained > 0);
    const rec1 = await page.evaluate((n) => (window as any).__mq.record(n), me.root);
    const changed = Object.keys({ ...rec0, ...rec1 }).filter((k) => rec0[k] !== rec1[k]).map((k) => ({ part: k, was: rec0[k], now: rec1[k] }));
    const row = { prof, mergedAfter, parts: Object.keys(rec0).length, changed, groupsBefore: me.groups, groupsAfter: mine.groups, playerDrained: mine.drained, shadow: him ?? null,
      shared: him ? await page.evaluate(([a, b]) => { const u = (r: string) => new Set((window as any).__mq.root(r).getChildMeshes(false).flatMap((m: any) => (m.material ? [m.material.uniqueId] : []))); const x = u(a), y = u(b); return [...x].filter((i) => y.has(i)).length; }, [me.root, him.root]) : null, errors };
    const ok = !!him && !changed.length && mine.drained === 0 && row.shared === 0 && JSON.stringify(me.groups) === JSON.stringify(mine.groups); if (!ok) bad++;
    say(ok ? 'OK' : 'DIFFERENT', JSON.stringify(row)); fs.writeFileSync(path.join(OUT, `shadow-${prof}.json`), JSON.stringify(row, null, 1));
    if (him) {
      await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
      await page.evaluate(([a, b]) => { const w = window as any, s = w.__FEL_DEV__.scene, e = s.getEngine(); e.stopRenderLoop(); s.animationsEnabled = false;
        const top = (n: any) => { while (n.parent) n = n.parent; return n; }; const p = top(w.__mq.root(a)), q = top(w.__mq.root(b)); const cam = s.activeCamera;
        q.position.copyFrom(p.position); q.rotationQuaternion = p.rotationQuaternion ? p.rotationQuaternion.clone() : null; q.rotation.copyFrom(p.rotation); q.setEnabled(true);
        const c = w.__mq.root(a).getAbsolutePosition().clone(); const f = p.forward.clone(); f.y = 0; f.normalize(); const r = p.right.clone(); r.y = 0; r.normalize();
        q.position.addInPlace(r.scale(1.1)); const mid = c.add(r.scale(0.55)); const d = e.getRenderHeight() > e.getRenderWidth() ? 4.6 : 3.4;
        cam.position.copyFrom(mid.add(f.scale(d))); cam.position.y = c.y + 1.3; mid.y = c.y + 0.95; cam.setTarget(mid); for (let i = 0; i < 6; i++) s.render(); }, [me.root, him.root]);
      await page.screenshot({ path: path.join(OUT, `shadow-${prof}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });
    }
  } catch (e) { bad++; say('FAILED', String(e).slice(0, 500), JSON.stringify(errors.slice(0, 5))); }
  await ctx.close();
}
await browser.close(); server.kill(); process.exit(bad ? 1 : 0);
