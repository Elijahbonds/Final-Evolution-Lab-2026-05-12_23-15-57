// MAGIC-FX film (lane/magic-fx, 2026-12-28): every spell, hit and monster attack in the REAL Adventure, today beside new, frame by frame. The page is
// build.mjs's story page; the game's own loop is taken over and stepped a sixtieth of a second at a time, so both sides see the same moment.
//   node scripts/probes/magic-fx/build.mjs <site> story
//   cpu-run.sh 900 env SITE=<site> OUT=<dir> SIDES='today={};new={"fx.magicOne":1}' VIEWS=desktop,portrait ACTS=all npx tsx scripts/probes/magic-fx/film.mts
// Writes <view>-<side>-<act>-<n>-<beat>.jpg and log.json (draws, meshes, live particles, the step's milliseconds). SERVE names the static server (another
// checkout's when this one is light and has no public/models). Local pictures only.
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const E = process.env, OUT = E.OUT ?? '/tmp/magic-fx', SITE = E.SITE ?? path.join(OUT, 'site'), PORT = Number(E.PORT ?? 4004), T0 = Date.now(), WALL = Number(E.WALL ?? 840) * 1000;
const SIDES = (E.SIDES ?? 'today={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), feel: JSON.parse(s.slice(i + 1)) as Record<string, number> }; });
const VIEW: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = { desktop: { w: 960, h: 540, dpr: 1, touch: false }, big: { w: 1152, h: 648, dpr: 1, touch: false }, portrait: { w: 390, h: 720, dpr: 1.5, touch: true }, landscape: { w: 844, h: 390, dpr: 1.5, touch: true } };
fs.mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [E.SERVE ?? path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill());
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** In the page: the loop taken over, a player whose input is ours, and the helpers an act is written with. */
const TAKE = `(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), A = s.metadata.adventure, h = A.host, X = window.__FX__; const loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
  let ms = 1000 / 60; e.getDeltaTime = () => ms; let clock = performance.now(); performance.now = () => clock;
  const gl = e._gl; let draws = 0; for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = gl[f].bind(gl); gl[f] = (...a) => { draws++; return o(...a); }; }
  const M = window.__M = { s, e, A, h, X, scale: e.getHardwareScalingLevel(), in: {}, ev: {}, SPOT: ${E.SPOT === 'here' ? '[h.player.pos.x, h.player.pos.z]' : `[${E.SPOT ?? '4, -172'}]`}, n: 0, dt: 1 / 60,
    frame() { const p = h.player; if (M.safe !== false) p.stats.hp.cur = Math.max(p.stats.hp.cur, p.stats.hp.max * 0.6); p.stats.energy.cur = p.stats.energy.max; if (A.session.paused) A.session.runner.skipScene(); clock += ms; draws = 0; for (const f of loops) f(); M.draws = draws; },
    step(n) { for (let i = 0; i < n; i++) M.frame(); },
    fast(n, until) { e.setHardwareScalingLevel(10); let i = 0; for (; i < n; i++) { M.frame(); if (until && until()) break; } e.setHardwareScalingLevel(M.scale); return i; },
    foes: [], foe(kind, x, z, o = {}) { const def = Object.assign({}, X.MONSTERS[kind], { aggroM: 0, hp: 5000, poise: 5000 }, o), id = 'fxfoe' + (++M.n); A.session.runtime.archetypes.set(id, kind); const a = h.spawnMonster(def, id, { x: M.SPOT[0] + x, y: h.player.pos.y + (o.up || 0), z: M.SPOT[1] + z }); a.facingYaw = Math.PI; M.foes.push(id); return a; },
    clear() { for (const id of M.foes) h.despawn(id); M.foes = []; M.in = {}; },
    stage(spells) { M.clear(); const p = h.player; p.pos.x = M.SPOT[0]; p.pos.z = M.SPOT[1]; p.vel.x = p.vel.y = p.vel.z = 0; p.facingYaw = 0; p.stunSec = 0; p.lock = null; { const fs = M.X.fightStateOf(p); fs.barrierHp = 0; fs.barrierSec = 0; fs.foresightSec = 0; } const b = h.loadout; for (let i = 0; i < 4; i++) b.equipped[i] = spells[i] || null; for (const k of spells) if (!b.known.includes(k)) b.known.push(k); p.stats.level = 30; if (!M.tiered) { M.tiered = true; Object.defineProperty(p.fusion, 'tier', { get: () => 2, set() {}, configurable: true }); } /* (the game puts the tier back to 0 each frame while the two are not one, and the partner's wave asks for 2) */ h.magic.adopt(p.id, { holding: null, slow: false, cooldowns: [] }); const q = h.partnerActor; if (q) { q.pos.x = p.pos.x - 3; q.pos.z = p.pos.z - 1; } M.ev = {}; },
    lock(a) { h.player.lock = { actorId: a.id, part: null, hard: true }; h.player.facingYaw = Math.atan2(a.pos.x - h.player.pos.x, a.pos.z - h.player.pos.z); },
    dmg(t, o) { const p = h.player; h.bus.emit('damage', Object.assign({ tSec: h.tSec, sourceId: p.id, targetId: t.id, amount: 10, source: 'strike', element: null, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null }, o)); } };
  for (const k of ['spell:cast', 'damage', 'ko', 'telegraph']) h.bus.on(k, (x) => { M.ev[k] = (M.ev[k] || 0) + 1; if (k === 'damage' && x.targetId === h.playerId) M.ev.me = 1; });
  h.setInputSource(h.playerId, (out) => { for (const k in out) { if (typeof out[k] === 'number') out[k] = 0; else if (typeof out[k] === 'boolean') out[k] = false; } out.magicSlot = null; for (const k in M.in) { out[k] = M.in[k]; if (!/Held|move|look/i.test(k)) delete M.in[k]; } });
  return A.state(); })()`;
type Beat = [string, string];   // [name, page code that brings the moment about]
type Act = { id: string; set: string; beats: Beat[]; cam?: string };
const cast = (id: string): string => `M.stage(['${id}']); const f = M.foe('brute', 0, 8); M.fast(50); M.lock(f); M.fast(4); M.ev = {}; M.in.magic = true; M.in.magicSlot = 0;`;
const BOLT = (el: string): Act => ({ id: `bolt-${el}`, set: cast(`bolt.${el}`), beats: [['charge', 'M.step(9)'], ['release', "M.fast(60, () => M.ev['spell:cast']); M.step(1)"], ['travel', 'M.step(8)'], ['hit', "M.fast(60, () => M.ev.damage); M.step(2)"], ['after', 'M.step(8)'], ['fade', 'M.step(22)']] });
const EL = ['fire', 'water', 'earth', 'wind', 'lightning', 'ice', 'light', 'shadow'];
const strike = (id: string, ev: string): Act => ({ id, set: "M.stage([]); const f = M.foe('brute', 0, 1.9); M.fast(50); M.lock(f); M.fast(4); window.__f = f;", beats: [['a', `M.dmg(window.__f, ${ev}); M.step(2)`], ['b', 'M.step(4)'], ['c', 'M.step(9)']] });
const ACTS: Act[] = [
  ...EL.map(BOLT),
  { id: 'lift', set: "M.stage(['mind.telekinesis']); const f = M.foe('skitter', 0, 6); M.foe('brute', 0.4, 12); M.fast(50); M.lock(f); M.fast(4); M.in.magic = true; M.in.magicSlot = 0; M.in.magicHeld = true;", beats: [['grab', "M.fast(40, () => M.ev['spell:cast']); M.step(5)"], ['hold', 'M.step(45)'], ['throw', 'M.in.magicHeld = false; M.step(7)'], ['land', 'M.ev = {}; M.fast(70, () => M.ev.damage); M.step(3)']] },
  { id: 'stillness', set: "M.stage(['mind.slowTime']); M.foe('brute', 0, 6); M.fast(50); M.in.focusHeld = true;", beats: [['start', 'M.step(5)'], ['held', 'M.step(50)'], ['end', 'M.in.focusHeld = false; M.step(6)']] },
  { id: 'ward', set: "M.stage(['mind.barrier']); window.__f = M.foe('brute', 0, 2.4); M.fast(50); M.in.magic = true; M.in.magicSlot = 0;", beats: [['cast', "M.fast(40, () => M.ev['spell:cast']); M.step(5)"], ['up', 'M.step(40)'], ['struck', "{ const X = M.X, s = X.makeHitSpec(); X.resetHitSpec(s); s.base = 15; s.fromX = window.__f.pos.x; s.fromZ = window.__f.pos.z; X.applyHit(M.h.bus, M.h.tSec, window.__f, M.h.player, s); } M.step(4)"]] },
  { id: 'insight', set: "M.stage(['mind.foresight']); M.foe('brute', 0, 5); M.fast(50); M.in.magic = true; M.in.magicSlot = 0;", beats: [['cast', "M.fast(40, () => M.ev['spell:cast']); M.step(6)"], ['on', 'M.step(60)']] },
  ...(E.ALL === '0' ? ['fire', 'ice'] : EL).map((el): Act => ({ id: `surge-${el}`, set: `M.stage(['partner.surge']); const p = M.h.player; p.stats.element = '${el}'; if (M.h.partnerActor) M.h.partnerActor.stats.element = '${el}'; const f = M.foe('brute', 0, 4.4); M.foe('skitter', -1.8, 4); M.foe('skitter', 2, 4.6); M.fast(50); M.lock(f); M.fast(4); M.ev = {}; M.in.magic = true; M.in.magicSlot = 0;`, beats: [['charge', 'M.step(11)'], ['release', "M.fast(60, () => M.ev['spell:cast']); M.step(3)"], ['full', 'M.step(8)'], ['fade', 'M.step(18)'], ['last', 'M.step(11)']] })),
  ...(E.ALL === '0' ? ['fire', 'lightning'] : EL).map((el): Act => ({ id: `burst-${el}`, set: `M.stage(['partner.burst']); const p = M.h.player; p.stats.element = '${el}'; M.foe('skitter', -2.6, 2); M.foe('skitter', 2.6, 2.4); M.foe('brute', 0, 4); M.fast(50); M.ev = {}; M.in.magic = true; M.in.magicSlot = 0;`, beats: [['charge', 'M.step(20)'], ['release', "M.fast(60, () => M.ev['spell:cast']); M.step(3)"], ['full', 'M.step(9)'], ['fade', 'M.step(20)'], ['last', 'M.step(13)']] })),
  strike('hit-light', '{ amount: 8 }'), strike('hit-heavy', '{ amount: 26 }'), strike('finisher', '{ amount: 60, finisher: true }'), strike('blocked', "{ outcome: 'blocked', amount: 0 }"),
  strike('guard-break', "{ outcome: 'guardBreak', amount: 4 }"), strike('launch', '{ amount: 18, launch: true }'),
  { id: 'parry', set: "M.stage([]); const f = M.foe('brute', 0, 1.9); M.fast(50); window.__f = f;", beats: [['a', "M.dmg(M.h.player, { sourceId: window.__f.id, outcome: 'parried', amount: 0 }); M.step(2)"], ['b', 'M.step(6)']] },
  { id: 'dodge', set: "M.stage([]); const f = M.foe('brute', 0, 4.5); M.fast(50); M.lock(f); M.fast(20); window.__f = f; M.in.moveX = 1; M.in.dash = true;", beats: [['a', "M.step(3); M.dmg(M.h.player, { sourceId: window.__f.id, outcome: 'dodged', amount: 0 }); M.step(4)"], ['b', 'M.step(8)']] },
  { id: 'ko', set: "M.stage([]); const f = M.foe('brute', 0, 3); M.fast(50); window.__f = f;", beats: [['a', "window.__f.stats.hp.cur = 0; M.h.bus.emit('ko', { actorId: window.__f.id, byId: M.h.playerId }); M.step(3)"], ['b', 'M.step(12)'], ['c', 'M.step(22)']] },
  { id: 'swing', set: "M.stage([]); const f = M.foe('brute', 0, 1.9); M.fast(50); M.lock(f); M.fast(3); M.in.attackHeavy = true;", beats: [['a', 'M.step(7)'], ['b', 'M.step(5)'], ['c', 'M.step(6)']] },
  { id: 'fusion', set: 'M.stage([]); M.fast(50);', beats: [['a', "M.h.bus.emit('fusion', { actorId: M.h.playerId, partnerId: M.h.partnerId, active: true, tier: 2 }); M.step(8)"], ['b', 'M.step(24)']] },
  { id: 'revive', set: 'M.stage([]); M.fast(50);', beats: [['a', "M.h.bus.emit('revive', { actorId: M.h.playerId, byId: M.h.partnerId || M.h.playerId, hpRatio: 0.5 }); M.step(8)"], ['b', 'M.step(24)']] },
  { id: 'foe-bolt', set: "M.stage([]); const f = M.foe('caster', 0, 9, { aggroM: 30 }); M.fast(30); M.ev = {}; window.__f = f;", beats: [['windup', "M.fast(400, () => { const t = M.h.combat.telegraphOf(window.__f.id); return t && t.t01 > 0.75; }); M.step(1)"], ['shot', 'M.fast(60, () => M.h.combat.projectiles.shots.some((x) => x.active)); M.step(9)'], ['near', 'M.step(12)'], ['hit', 'M.ev.me = 0; M.fast(90, () => M.ev.me); M.step(3)']] },
  { id: 'foe-smash', set: "M.stage([]); const f = M.foe('brute', 0, 3, { aggroM: 30 }); M.fast(20); M.ev = {}; window.__f = f;", beats: [['windup', "M.fast(400, () => { const t = M.h.combat.telegraphOf(window.__f.id); return t && t.phase === 'windup' && t.t01 > 0.75; }); M.step(1)"], ['strike', "M.fast(60, () => { const t = M.h.combat.telegraphOf(window.__f.id); return !t || t.phase === 'strike'; }); M.step(6)"], ['after', 'M.step(8)']] },
  { id: 'foe-dart', set: "M.stage([]); const f = M.foe('skitter', 0, 5, { aggroM: 30 }); M.fast(20); M.ev = {}; window.__f = f;", beats: [['windup', "M.fast(400, () => { const t = M.h.combat.telegraphOf(window.__f.id); return t && t.phase === 'windup' && t.t01 > 0.7; }); M.step(1)"], ['strike', "M.fast(60, () => { const t = M.h.combat.telegraphOf(window.__f.id); return !t || t.phase === 'strike'; }); M.step(7)"]] },
  // the worst moment: eight foes on you, three of them casting, and your own burst goes off among them
  { id: 'swarm', set: "M.stage(['partner.burst', 'bolt.fire']); const p = M.h.player; p.stats.element = 'fire'; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; M.foe(i % 3 === 0 ? 'caster' : 'swarm', Math.sin(a) * (i % 3 === 0 ? 7 : 3), Math.cos(a) * (i % 3 === 0 ? 7 : 3), { aggroM: 30 }); } M.fast(70); M.in.magic = true; M.in.magicSlot = 0;", beats: [['charge', 'M.step(16)'], ['release', "M.fast(60, () => M.ev['spell:cast']); M.step(3)"], ['full', 'M.step(8)'], ['fade', 'M.step(16)']] },
];
const want = (E.ACTS ?? 'all').split(','), acts = ACTS.filter((a) => want.includes('all') || want.some((w) => a.id === w || (w.endsWith('*') && a.id.startsWith(w.slice(0, -1)))));
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const log: Record<string, unknown>[] = [];
async function boot(v: string, feel: Record<string, number>): Promise<{ page: Page; done: () => Promise<void> }> {
  const V = VIEW[v], ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dpr, isMobile: V.touch, hasTouch: V.touch, reducedMotion: E.CALM ? 'reduce' : 'no-preference' }); await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300))); page.on('console', (m) => { const t = m.text(); if (/shader|GLSL|FXKIT/i.test(t) || (m.type() === 'error' && !/404|Failed to load/.test(t))) console.log('PAGE', t.slice(0, 400)); });
  await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?beat=${E.BEAT ?? 'b05-rail'}&perf=off${E.TIER ? `&tier=${E.TIER}` : ''}&feel=${encodeURIComponent(JSON.stringify(feel))}`, { waitUntil: 'load' });
  const press = (sel: string) => (V.touch ? page.locator(sel).first().tap() : page.locator(sel).first().click()).catch(() => {});
  const first = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((x) => x.getAttribute('data-testid'));
  if (first === 'adventure-partner-picker') { await press('[data-testid^="partner-species-"]'); await page.waitForTimeout(300); await press('[data-testid="adventure-partner-confirm"]'); }
  await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }); await press('[data-testid="adventure-start"]');
  await page.waitForFunction('!!(window.__FEL_DEV__ && window.__FEL_DEV__.scene.metadata && window.__FEL_DEV__.scene.metadata.adventure)', undefined, { timeout: 120000 });
  await page.waitForTimeout(Number(E.SETTLE ?? 6000)); console.log('boot', v, JSON.stringify(await page.evaluate(TAKE)), `${Math.round((Date.now() - T0) / 1000)}s`);
  return { page, done: () => ctx.close() };
}
// BEAT=<story beat> SPOT=here: another place of the story, where the beat puts you down.
// TIER=desktop VIEWS=big: the computer tier, which a software renderer would not pick. A switch read while a place loads (fx.heatOne) needs a run of its own: SIDES has one side.
// CALM=1: the device asks for reduced motion.
// PRE=<page code>: run once after the boot, its answer printed (a measurement before the film).
try {
  for (const v of (E.VIEWS ?? 'desktop').split(',')) {
    const { page, done } = await boot(v, SIDES[0].feel); page.setDefaultTimeout(600000);
    await page.evaluate('(() => { const M = window.__M; M.stage([]); M.fast(120); })()');
    if (E.PRE) console.log('PRE', JSON.stringify(await page.evaluate(`(() => { const M = window.__M; return (${E.PRE}\n); })()`)));
    for (const act of acts) for (const side of SIDES) {
      if (Date.now() - T0 > WALL) { console.log('out of time at', v, act.id, side.name); break; }
      const keys = new Set(SIDES.flatMap((s) => Object.keys(s.feel)));
      await page.evaluate(`(() => { for (const [k, x] of Object.entries(${JSON.stringify(Object.fromEntries([...keys].map((k) => [k, side.feel[k] ?? 0])))})) window.__FX__.setFeelOverride(k, x); })()`);
      try {
        await page.evaluate(`(() => { const M = window.__M; ${act.set} })()`);
        for (const [i, [name, code]] of act.beats.entries()) {
          const r = await page.evaluate(`(() => { const M = window.__M; ${code}; const s = M.s; return { draws: M.draws, meshes: s.getActiveMeshes().length, particles: s.particleSystems.reduce((a, p) => a + (p.getActiveCount ? p.getActiveCount() : 0), 0), systems: s.particleSystems.filter((p) => p.getActiveCount && p.getActiveCount() > 0).length, ev: { ...M.ev } }; })()`) as Record<string, unknown>;
          log.push({ view: v, side: side.name, act: act.id, beat: name, ...r });
          await page.screenshot({ path: path.join(OUT, `${v}-${side.name}-${act.id}-${i}-${name}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });
        }
      } catch (e) { console.log('ACT', v, act.id, side.name, String(e).slice(0, 300)); }
      console.log(v, act.id, side.name, `${Math.round((Date.now() - T0) / 1000)}s`);
    }
    await done();
  }
} catch (e) { console.log('film:', String(e).slice(0, 800)); } finally { fs.writeFileSync(path.join(OUT, `log-${Date.now()}.json`), JSON.stringify(log, null, 1)); await browser.close(); }
process.exit(0);
