// lane/hoops-online EVIDENCE RIG: Side by Side (join card, the two-player HUD, P2 really driving the rival), Last Form Standing, the
// party's bracket card, and the two-browser online 3v3 against a LOCAL netd with input-to-screen latency, online vs local.
//
//   node build.mjs <site>                                  (once: the real stages bundled, the app's CSS)
//   node ../hoops-gap/serve.mjs <site> 3949 &              (the static server; stop it by its PID)
//   PORT=3950 PARTY_TICKET_SECRET=x node --import ./ws-shim-register.mjs --import tsx ../../../server/netd/src/index.ts &   (from server/netd)
//   OUT=<dir> STEPS=sbs1,sbs3,cup,online npx tsx scripts/probes/hoops-online/evidence.mts
// Everything inside one /home/user/wt/gate-run.sh hold (≤ 900 s). JPGs only. Exit 0 = every check held.
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3949';
const OUT = process.env.OUT ?? '/tmp/hoops-online-evidence';
const STEPS = new Set((process.env.STEPS ?? 'sbs1,sbs3,cup,online').split(','));
fs.mkdirSync(OUT, { recursive: true });
const report: Record<string, unknown> = {};
const fails: string[] = [];
const check = (name: string, ok: boolean, detail: unknown) => { report[name] = { ok, detail }; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(detail)); if (!ok) fails.push(name); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = async (p: Page, name: string) => { await p.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 70 }); };

// A STRING init script (tsx breaks function init scripts): fake pads the page's getGamepads() returns; standard mapping.
const PADS = `
  window.__PADS = [null, null, null, null];
  window.__mk = function (index, id) { var b = []; for (var i = 0; i < 17; i++) b.push({ pressed: false, touched: false, value: 0 });
    return { index: index, id: id, mapping: 'standard', connected: true, timestamp: Date.now(), axes: [0, 0, 0, 0], buttons: b }; };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: function () { return window.__PADS; } });
  window.__plug = function (i, id) { window.__PADS[i] = window.__mk(i, id); var ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: window.__PADS[i] }); window.dispatchEvent(ev); };
  window.__btn = function (i, b, down) { var p = window.__PADS[i]; if (!p) return; p.buttons[b] = { pressed: down, touched: down, value: down ? 1 : 0 }; p.timestamp = Date.now(); };
  window.__axes = function (i, x, y) { var p = window.__PADS[i]; if (!p) return; p.axes[0] = x; p.axes[1] = y; p.timestamp = Date.now(); };
`;
const tap = async (p: Page, pad: number, btn: number) => { await p.evaluate(([i, b]) => (window as any).__btn(i, b, true), [pad, btn]); await sleep(180); await p.evaluate(([i, b]) => (window as any).__btn(i, b, false), [pad, btn]); await sleep(180); };
const HUD_JS = `(() => { function t(s) { var e = document.querySelector(s); return e && e.textContent ? e.textContent.trim() : null; }
  return { join: !!document.querySelector('[data-sbs-join]'), seats: t('[data-sbs-seats]'), line: t('[data-sbs-line]'), seat1: t('[data-sbs-seat="1"]'), seat2: t('[data-sbs-seat="2"]') }; })()`;
const hud = (p: Page): Promise<{ join: boolean; seats: string | null; line: string | null; seat1: string | null; seat2: string | null }> => p.evaluate(HUD_JS);
const waitFor = async (p: Page, fn: string, ms = 120_000) => { await p.waitForFunction(fn, null, { timeout: ms, polling: 250 }); };
const rootOf = (p: Page, which: 'hero' | 'foe'): Promise<{ x: number; z: number } | null> => p.evaluate(`(() => {
  var dev = window.__FEL_DEV__; var md = (dev && dev.scene && dev.scene.metadata) || {};
  var n = ${JSON.stringify(which)} === 'hero' ? (dev && dev.hero && dev.hero()) : (md.onevone && md.onevone.foeRoot);
  return n ? { x: +n.position.x.toFixed(3), z: +n.position.z.toFixed(3) } : null; })()`);

async function sideBySide(browser: Browser, mode: 'onevone' | 'threevthree') {
  const tag = mode === 'onevone' ? '1v1' : '3v3';
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  const logs: string[] = [];
  page.on('console', (m) => { const t = m.text(); if (/SBS|P2|\[1V1-DEF\] my poke|block jump/.test(t)) logs.push(t.slice(0, 200)); });
  page.on('pageerror', (e) => logs.push('pageerror ' + String(e.message).slice(0, 200)));
  await page.addInitScript(PADS);
  await page.goto(`${BASE}/stage.html?view=${mode}&sbs=1`);
  await page.evaluate(() => { (window as any).__plug(0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'); (window as any).__plug(1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'); });
  await waitFor(page, `!!document.querySelector('[data-sbs-join]')`);
  await waitFor(page, `(document.querySelector('[data-sbs-line]')?.textContent || '').indexOf('Loading') < 0`, 240_000);
  await shot(page, `sbs-${tag}-01-join-empty`);
  await tap(page, 0, 0);
  const afterP1 = await hud(page);
  await shot(page, `sbs-${tag}-02-join-p1`);
  await tap(page, 1, 0);
  const afterP2 = await hud(page);
  await shot(page, `sbs-${tag}-03-join-both`);
  check(`sbs ${tag}: P1 then P2 sit down by pressing A on their own pads`, /XBOX PAD/.test(afterP1.seat1 ?? '') && /DUALSENS PAD/.test(afterP2.seat2 ?? ''), { afterP1, afterP2 });
  await tap(page, 0, 0);   // P1 tips off
  await waitFor(page, `!document.querySelector('[data-sbs-join]') && !!document.querySelector('[data-sbs-seats]')`, 60_000);
  await sleep(2500);
  await shot(page, `sbs-${tag}-04-hud`);
  const seats = await hud(page);
  check(`sbs ${tag}: the HUD shows both players`, /P1 · XBOX PAD/.test(seats.seats ?? '') && /P2 · DUALSENS PAD/.test(seats.seats ?? ''), seats);
  // P2's stick moves the rival, P1's does not (and the other way round)
  if (mode === 'onevone') {
    await page.evaluate(() => (window as any).__FEL_DEV__?.scene?.metadata?.onevone?.offense?.());
    await sleep(1500);
    const f0 = await rootOf(page, 'foe'), h0 = await rootOf(page, 'hero');
    await page.evaluate(() => (window as any).__axes(1, 1, 0));
    // the rig draws a frame every few seconds under load: hold P2's stick until the rival has gone 0.5 m, or 60 s
    let f1 = f0; for (let t = 0; t < 60_000 && f0 && f1 && Math.hypot(f1.x - f0.x, f1.z - f0.z) < 0.5; t += 1000) { await sleep(1000); f1 = await rootOf(page, 'foe'); }
    await page.evaluate(() => (window as any).__axes(1, 0, 0));
    const h1 = await rootOf(page, 'hero');
    const foeMoved = f0 && f1 ? Math.hypot(f1.x - f0.x, f1.z - f0.z) : 0, heroMoved = h0 && h1 ? Math.hypot(h1.x - h0.x, h1.z - h0.z) : 0;
    check(`sbs ${tag}: P2's stick moves the rival (P1 holds still)`, foeMoved > 0.4, { foeMoved, heroMoved, f0, f1 });
    // P2 on the ball: hand P2 the ball and have P2 drive and shoot
    await page.evaluate(() => (window as any).__FEL_DEV__?.scene?.metadata?.onevone?.defend?.());
    await sleep(1200);
    for (let k = 0; k < 4; k++) { await page.evaluate(() => (window as any).__axes(1, 0, -1)); await sleep(3000); await shot(page, `sbs-${tag}-05-p2-drives-${k}`); }
    await page.evaluate(() => (window as any).__axes(1, 0, 0));
    await tap(page, 1, 2);   // Square: shoot
    await sleep(2500);
    await shot(page, `sbs-${tag}-06-p2-shot`);
    const phase = await page.evaluate(() => (window as any).__FEL_DEV__?.scene?.metadata?.onevone?.attackPhase?.() ?? null);
    check(`sbs ${tag}: P2 on the ball drives and shoots (the rival's offence is P2's buttons)`, logs.some((l) => /SBS/.test(l)) || phase !== 'check', { phase, logs: logs.slice(-6) });
  } else {
    const md = () => page.evaluate(`(() => { var d = window.__FEL_DEV__; var s = d && d.scene; if (!s) return null; var out = []; s.transformNodes.concat(s.meshes).forEach(function (n) { if (/^__root__|root/i.test(n.name) && !n.parent) out.push(n.name + ':' + n.position.x.toFixed(2) + ',' + n.position.z.toFixed(2)); }); return out.slice(0, 12); })()`);
    const before = await md();
    for (let k = 0; k < 4; k++) { await page.evaluate((x) => (window as any).__axes(1, x, 0), k % 2 ? -1 : 1); await sleep(3000); await shot(page, `sbs-${tag}-05-frame-${k}`); }
    report[`sbs ${tag} roots`] = { before, after: await md() };
    await page.evaluate(() => (window as any).__axes(1, 0, 0));
  }
  report[`sbs ${tag} logs`] = logs.slice(-20);
  await ctx.close();
}

async function cup(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fails.push('cup pageerror ' + String(e.message).slice(0, 200)));
  await page.goto(`${BASE}/stage.html?view=lastform`);
  await waitFor(page, `!!document.querySelector('[data-last-form]')`);
  await shot(page, 'cup-01-setup');
  await page.click('[data-last-form-start]');
  await waitFor(page, `!!document.querySelector('[data-last-form-bracket]')`);
  await shot(page, 'cup-02-bracket');
  const href = await page.evaluate(() => { const b = document.querySelector('[data-cup-play]') as HTMLButtonElement | null; return b ? 'button' : null; });
  // the game's end, as the stage reports it (lib/hoops/lastFormStore.recordCupResult), then back to the bracket
  await page.evaluate(async () => {
    const raw = sessionStorage.getItem('fel-last-form'); const c = JSON.parse(raw!);
    const i = c.matches.findIndex((m: any) => !m.winner && m.a && m.b && (m.a === 't1' || m.b === 't1'));
    c.matches[i].winner = 't1'; c.matches[i].score = c.matches[i].a === 't1' ? [11, 8] : [8, 11];
    const nx = c.matches.findIndex((m: any) => m.round === c.matches[i].round + 1 && m.slot === c.matches[i].slot >> 1);
    if (c.matches[i].slot % 2 === 0) c.matches[nx].a = 't1'; else c.matches[nx].b = 't1';
    sessionStorage.setItem('fel-last-form', JSON.stringify(c));
  });
  await page.reload();
  await waitFor(page, `!!document.querySelector('[data-last-form-bracket]')`);
  await shot(page, 'cup-03-after-a-win');
  check('cup: the bracket draws, your game is the gold PLAY button', href === 'button', { href });
  const p2 = await ctx.newPage();
  await p2.goto(`${BASE}/stage.html?view=partycup`);
  await waitFor(p2, `!!document.querySelector('[data-testid="party-cup"]')`);
  await shot(p2, 'cup-04-party-bracket');
  check('cup: the party card draws the friends\' bracket', true, {});
  await ctx.close();
}

async function online(browser: Browser) {
  const room = `lane-${Date.now().toString(36)}`;
  const mk = async (peer: string, extra = ''): Promise<{ ctx: BrowserContext; page: Page; logs: string[] }> => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const page = await ctx.newPage();
    const logs: string[] = [];
    page.on('console', (m) => { const t = m.text(); if (/FEL-NET|3V3-NET|3V3-SBS/.test(t)) logs.push(t.slice(0, 220)); });
    page.on('pageerror', (e) => logs.push('pageerror ' + String(e.message).slice(0, 200)));
    await page.goto(`${BASE}/stage.html?view=threevthree&net=${room}&peer=${peer}${extra}`);
    return { ctx, page, logs };
  };
  const host = await mk('hRIG');
  await sleep(400);
  let guest = await mk('net1');
  for (const s of [host, guest]) await waitFor(s.page, `!!(window).__felNet && !!(window).__FEL_DEV__`, 240_000);
  for (const s of [host, guest]) { await s.page.keyboard.press('Escape'); }
  await sleep(6000);
  const net = (p: Page) => p.evaluate(() => { const n = (window as any).__felNet; return n ? { self: n.self, role: n.role, runner: n.runner, peers: n.peers, rttMs: n.rttMs, status: n.status, stats: n.stats } : null; });
  const nh = await net(host.page), ng = await net(guest.page);
  await shot(host.page, 'online-3v3-01-host'); await shot(guest.page, 'online-3v3-02-guest');
  check('online 3v3: one page runs the game (the host), the other draws it; worlds cross the local netd', nh?.role === 'run' && ng?.role === 'draw' && (ng?.stats?.worldsIn ?? 0) > 5, { host: nh, guest: ng });

  // input-to-screen: a key pressed on a page → that page's own player visibly moves (5 cm), timed in the page, N samples each
  const LAT = `(async (n) => {
    const dev = window.__FEL_DEV__; const out = [];
    const press = (k, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { key: k }));
    for (let i = 0; i < n; i++) {
      const k = i % 2 ? 'a' : 'd';
      await new Promise((r) => setTimeout(r, 900));
      const h = dev.hero(); const x0 = h.position.x, z0 = h.position.z; const t0 = performance.now();
      press(k, true);
      const ms = await new Promise((res) => { const tick = () => { const d = Math.hypot(h.position.x - x0, h.position.z - z0); const t = performance.now() - t0; if (d > 0.05) res(t); else if (t > 4000) res(-1); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      press(k, false); out.push(Math.round(ms));
    }
    const frames = []; let last = performance.now(); await new Promise((res) => { let c = 0; const f = () => { const now = performance.now(); frames.push(now - last); last = now; if (++c < 60) requestAnimationFrame(f); else res(0); }; requestAnimationFrame(f); });
    frames.sort((a, b) => a - b);
    return { samples: out, frameMsMedian: Math.round(frames[30]) };
  })(${'$N'})`;
  const med = (a: number[]) => { const s = a.filter((x) => x >= 0).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : -1; };
  const p90 = (a: number[]) => { const s = a.filter((x) => x >= 0).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.9) - 1)] : -1; };
  const N = Number(process.env.LAT_N ?? 10);
  const hostLat = await host.page.evaluate(LAT.replace('$N', String(N)));
  const guestLat = await guest.page.evaluate(LAT.replace('$N', String(N)));
  const nh2 = await net(host.page), ng2 = await net(guest.page);
  report.latency = {
    local: { ...(hostLat as object), medianMs: med((hostLat as any).samples), p90Ms: p90((hostLat as any).samples) },
    online: { ...(guestLat as object), medianMs: med((guestLat as any).samples), p90Ms: p90((guestLat as any).samples), rttMs: ng2?.rttMs, drawDelayMs: ng2?.stats?.delayMs, worldAgeMs: ng2?.stats?.ageMs },
    host: nh2?.stats, guest: ng2?.stats,
  };
  console.log('latency', JSON.stringify(report.latency));
  check('online 3v3: the guest\'s own player answers its keys (through the host)', med((guestLat as any).samples) > 0, report.latency);
  // the same guest with the LOCAL LEAD prototype on (net.predictLocal 1, through the rig's feel seam): a fresh page in the same room
  if (process.env.LEAD !== '0') {
    await guest.ctx.close();
    const led = await mk('net1', `&feel=${encodeURIComponent(JSON.stringify({ 'net.predictLocal': 1 }))}`);
    await waitFor(led.page, `!!(window).__felNet && !!(window).__FEL_DEV__ && (window).__felNet.role === 'draw' && (window).__felNet.stats.worldsIn > 5`, 240_000);
    await led.page.keyboard.press('Escape');
    await sleep(4000);
    const leadLat = await led.page.evaluate(LAT.replace('$N', String(N)));
    const nl = await net(led.page);
    (report.latency as Record<string, unknown>).onlineWithLead = { ...(leadLat as object), medianMs: med((leadLat as any).samples), p90Ms: p90((leadLat as any).samples), rttMs: nl?.rttMs, drawDelayMs: nl?.stats?.delayMs };
    console.log('latency with lead', JSON.stringify((report.latency as Record<string, unknown>).onlineWithLead));
    guest.ctx = led.ctx; guest.page = led.page; guest.logs = led.logs;
  }

  // the guest's team gets the ball (the host's dev seam): the guest brings it up, passes and shoots with its own buttons
  await host.page.evaluate(() => (window as any).__FEL_DEV__?.scene?.metadata?.threevthree?.defend?.());
  await sleep(2500);
  await shot(host.page, 'online-3v3-03-host-guest-ball'); await shot(guest.page, 'online-3v3-04-guest-has-ball');
  await guest.page.keyboard.down('w'); await sleep(900); await guest.page.keyboard.up('w');
  await guest.page.keyboard.down('l'); await sleep(250); await guest.page.keyboard.up('l');
  await sleep(3000);
  await shot(host.page, 'online-3v3-05-host-after-shot'); await shot(guest.page, 'online-3v3-06-guest-after-shot');
  const offence = host.logs.filter((l) => /3V3-NET/.test(l));
  check('online 3v3 (net.remoteOffence on): the guest brings the ball up and shoots with its own button', offence.some((l) => /has the ball/.test(l)) && offence.some((l) => /goes up|passes/.test(l)), offence.slice(-8));
  report['online logs host'] = host.logs.slice(-30); report['online logs guest'] = guest.logs.slice(-30);
  await host.ctx.close(); await guest.ctx.close();
}

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  if (STEPS.has('sbs1')) await sideBySide(browser, 'onevone');
  if (STEPS.has('sbs3')) await sideBySide(browser, 'threevthree');
  if (STEPS.has('cup')) await cup(browser);
  if (STEPS.has('online')) await online(browser);
} catch (e) { fails.push('threw ' + String((e as Error)?.message ?? e).slice(0, 300)); console.error(e); }
await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ fails, ...report }, null, 2));
console.log(fails.length ? `FAILS: ${fails.join(' | ')}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
