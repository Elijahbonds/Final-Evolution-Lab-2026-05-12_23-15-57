// MAGIC-FX in the Battle Royale (lane/magic-fx): the real stage and match against bots, on the island's own ground. The rounds are not won here: once you stand on the
// ground a rival is put 4 m in front of you, and the moments are sent over the match's own bus (the spell let go, the blow), so what is seen is the real views'
// drawing, not a proof that a bot casts.
//   node scripts/probes/magic-fx/build.mjs <site> story,br
//   SITE=<site> OUT=<dir> VIEWS=portrait npx tsx scripts/probes/magic-fx/br.mts        # <view>-<element or blow>-<beat>.jpg
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), E = process.env, OUT = E.OUT ?? '/tmp/magic-fx-br', PORT = Number(E.PORT ?? 4005); fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, [number, number, boolean]> = { desktop: [960, 540, false], portrait: [390, 720, true], landscape: [844, 390, true] };
const srv = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 900));
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  for (const v of (E.VIEWS ?? 'portrait').split(',')) {
    const [w, h, touch] = VIEW[v], ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, isMobile: touch, hasTouch: touch }); await ctx.addInitScript('window.__name = (f) => f'); const page = await ctx.newPage(); page.setDefaultTimeout(200000);
    page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
    await page.goto(`http://127.0.0.1:${PORT}/play/adventure-br/index.html?feel=${encodeURIComponent(E.FEEL ?? '{}')}`); await page.waitForSelector('[data-testid="br-start"]:not([disabled])'); await page.locator('[data-testid="br-start"]').click();
    await page.waitForFunction('!!(window.__FEL_DEV__ && window.__FEL_DEV__.scene.metadata && window.__FEL_DEV__.scene.metadata.adventureBr)');
    console.log(v, JSON.stringify(await page.evaluate(`(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), B = s.metadata.adventureBr, m = B.match, loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); const ms = 1000 / 60; e.getDeltaTime = () => ms; let clock = performance.now(); performance.now = () => clock; const scale = e.getHardwareScalingLevel();
      const R = window.__R = { step(n) { for (let i = 0; i < n; i++) { const p = m.player; if (p) p.stats.hp.cur = p.stats.hp.max; clock += ms; for (const f of loops) f(); } }, fast(n) { e.setHardwareScalingLevel(10); R.step(n); e.setHardwareScalingLevel(scale); } };
      let i = 0; for (; i < 80 && B.state().state !== 'ground'; i++) R.fast(60); const p = m.player; R.set = () => { const r = R.r = [...m.world.actors.values()].find((a) => a.kind === 'bot' && a.team !== p.team && a.stats.hp.cur > 0); const q = p.facingYaw; r.pos.x = p.pos.x + Math.sin(q) * 4; r.pos.z = p.pos.z + Math.cos(q) * 4; r.pos.y = p.pos.y; r.stats.hp.cur = r.stats.hp.max; m.movement.reset(r.id); r.stunSec = 2; };
      R.cast = (el) => { R.set(); p.stats.element = el; m.bus.emit('spell:cast', { tSec: m.tSec, actorId: p.id, spellId: 'partner.burst', element: el }); }; R.blow = (o) => { R.set(); m.bus.emit('damage', Object.assign({ tSec: m.tSec, sourceId: p.id, targetId: R.r.id, amount: 30, source: 'strike', element: null, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null }, o)); };
      return { waited: i, state: B.state() }; })()`)));
    const shot = async (n: string) => { await page.screenshot({ path: path.join(OUT, `${v}-${n}.jpg`), quality: 86, type: 'jpeg' }); };
    for (const el of (E.ELS ?? 'water,fire,ice,lightning').split(',')) { await page.evaluate(`window.__R.cast('${el}'); window.__R.step(18)`); await shot(`${el}-full`); await page.evaluate('window.__R.step(16)'); await shot(`${el}-fade`); await page.evaluate('window.__R.fast(90)'); }
    for (const [n, o] of [['hit', '{}'], ['finisher', '{ finisher: true, amount: 80 }'], ['parry', "{ outcome: 'parried' }"]]) { await page.evaluate(`window.__R.blow(${o}); window.__R.step(5)`); await shot(`${n}-full`); await page.evaluate('window.__R.fast(60)'); }
    console.log(v, 'kit', await page.evaluate("!!window.__FEL_DEV__.scene.metadata.felMagicFx"), 'errors', await page.evaluate('window.__FEL_DEV__.scene.metadata.adventureBr.state().errors')); await ctx.close();
  }
} catch (e) { console.log('br:', String(e).slice(0, 600)); } finally { await browser.close(); srv.kill(); }
process.exit(0);
