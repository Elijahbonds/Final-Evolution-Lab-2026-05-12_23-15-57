// Does the battle royale's see-through storm wall black out a computer's picture? (lane/ch2-light; the Chapter 2 fault, asked of its twin.) The real page, its loop taken
// over: frames 10 m inside the wall, 1 m inside (the camera outside it) and 3 m outside, each frozen and drawn three ways: see-through things counted as solid by the
// corner-darkening pass (as it was before story.brStormClear), left out of it, and with no wall at all (what the wall itself costs in light).
//   node scripts/probes/br-online/build.mjs <SITE> none 0 ; cpu-run.sh 900 env SITE=<SITE> OUT=<dir> npx tsx scripts/probes/monster-bar/br-dark.mts
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), E = process.env, OUT = E.OUT!, PORT = 3988, T0 = Date.now(), say = (...a: unknown[]) => console.log(`${Math.round((Date.now() - T0) / 1000)}s`, ...a);
fs.mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill());
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(400000);
  await page.addInitScript('window.__name = (f) => f'); page.on('pageerror', (e) => say('pageerror', String(e).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${PORT}/stage.html?seed=7&perf=off`);
  await page.waitForSelector('[data-testid="br-start"]:not([disabled])'); await page.locator('[data-testid="br-start"]').click(); await page.waitForFunction('!!window.__FEL_DEV__?.scene?.metadata?.adventureBr'); await page.waitForTimeout(2500);
  say('boot', JSON.stringify(await page.evaluate(`(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), B = s.metadata.adventureBr, m = B.match, loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); let clock = performance.now(); performance.now = () => clock; e.getDeltaTime = () => 1000 / 30; const scale = e.getHardwareScalingLevel();
    const M = window.__M = { s, e, m, scale, frame() { const p = m.player; if (p) p.stats.hp.cur = p.stats.hp.max; clock += 1000 / 30; for (const f of loops) f(); }, fast(n, until) { e.setHardwareScalingLevel(12); let i = 0; for (; i < n; i++) { M.frame(); if (until && until()) break; } e.setHardwareScalingLevel(scale); return i; } };
    return { landed: M.fast(2400, () => m.player.grounded), gbuffer: s.geometryBufferRenderer ? s.geometryBufferRenderer.renderTransparentMeshes : null, ...B.state() }; })()`)));
  for (const [n, off] of [['10-in', 10], ['1-in', 1], ['3-out', -3]] as const) for (const stage of [0, 1]) {
    if (stage) await page.evaluate('window.__FEL_ADVENTURE_BR__.skipZone(70)');
    const r = await page.evaluate(`(async () => { const { s, e, m, fast } = window.__M, p = m.player, c = m.zone.cur, d = s.activeCamera.getForwardRay().direction, l = Math.hypot(d.x, d.z) || 1;
      for (const [k, n] of [[c.r + 60, 45], [c.r - ${off}, 60]]) { p.pos.x = c.x + d.x / l * k; p.pos.z = c.z + d.z / l * k; p.pos.y += 3; m.movement.reset(p.id); fast(n); }   // from outside inward: the camera is drawn along behind him
      const g = s.geometryBufferRenderer, gl = e._gl, wall = s.getMeshByName('br_storm'), look = (on, w) => { if (g) g.renderTransparentMeshes = on; wall.setEnabled(w); s.render(); s.render(); if (g && g.renderTransparentMeshes !== on) throw new Error('the switch did not hold'); const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      const was = g && g.renderTransparentMeshes, a = look(true, true), b = look(false, true), z = look(false, false), v = (q, i) => Math.max(q[i], q[i + 1], q[i + 2]); let n = 0, black = 0, tint = 0, sum = [0, 0, 0]; for (let i = 0; i < a.length; i += 4) { const x = v(a, i), y = v(b, i), w = v(z, i); if (y - x > 20) n++; if (x < 12 && y >= 24) black++; if (w - y > 20) tint++; sum[0] += x; sum[1] += y; sum[2] += w; } const t = a.length / 4;
      if (g) g.renderTransparentMeshes = was; const pc = (k) => Math.round(100 * k / t), eye = s.activeCamera.globalPosition;
      return { asPlayed: was, r: +c.r.toFixed(0), meIn: +(c.r - Math.hypot(p.pos.x - c.x, p.pos.z - c.z)).toFixed(1), eyeIn: +(c.r - Math.hypot(eye.x - c.x, eye.z - c.z)).toFixed(1), darker: pc(n), black: pc(black), wallTint: pc(tint), mean: sum.map((k) => +(k / t).toFixed(1)) }; })()`);
    say(n, stage, JSON.stringify(r));
    for (const [k, on] of [['before', true], ['clear', false]] as const) { await page.evaluate(`(() => { const { s } = window.__M, g = s.geometryBufferRenderer; s.getMeshByName('br_storm').setEnabled(true); if (g) g.renderTransparentMeshes = ${on}; s.render(); s.render(); })()`); await page.screenshot({ path: path.join(OUT, `${n}-${stage}-${k}.jpg`), type: 'jpeg', quality: 86, timeout: 120000 }); }
  }
} catch (e) { say('rig:', String(e).slice(0, 400)); } finally { await browser.close(); server.kill(); }
