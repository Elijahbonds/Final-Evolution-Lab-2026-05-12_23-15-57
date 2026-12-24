// lane/br-online EVIDENCE: the real page in real browsers, in one online match on a LOCAL netd. Software drawing, so slow frames: the match itself
// still runs at its own speed (lib/net/br/online.ts stepsFor).
//   /home/user/wt/gate-run.sh 890 npx tsx scripts/probes/br-online/browsers.mts      SITE=<build.mjs's outDir> OUT=<dir>
//     PAGES=h,phone   (default) who joins, in seat order: h | pc | phone (the first is the maker of the room)
//     LEAVE=1         the page that runs the match closes in the middle
//     ONLY=errors     no match: the messages for a full room, an old server, no server, a second tab
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SITE = process.env.SITE!, OUT = process.env.OUT ?? '/tmp/br-online', PORT = 3983, NETD = 3984, LEAVE = process.env.LEAVE === '1', ONLY = process.env.ONLY ?? '';
const WHO = (process.env.PAGES ?? 'h,phone').split(','), TAG = process.env.TAG ?? `${WHO.length}p`;
const BUDGET = Number(process.env.BUDGET ?? 820) * 1000, T0 = Date.now();
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fails: string[] = [], notes: string[] = [];
const say = (s: string): void => { const l = `[${((Date.now() - T0) / 1000).toFixed(0)} s] ${s}`; notes.push(l); console.log(l); };
const check = (name: string, ok: boolean, d: unknown = ''): void => { say(`${ok ? 'PASS' : 'FAIL'} ${name} ${typeof d === 'string' ? d : JSON.stringify(d)}`); if (!ok) fails.push(name); };
const kids: ChildProcess[] = [];
const stop = (): void => { for (const k of kids.splice(0)) { try { k.kill(); } catch { /* gone */ } } };
process.on('exit', stop);
const log = fs.openSync(path.join(OUT, `servers-${TAG}.log`), 'w');
kids.push(spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: ['ignore', log, log] }));
const startNetd = (old: boolean): ChildProcess => {
  const f = path.join(APP, 'server/netd/src/.probe-old-index.ts');
  if (old) fs.writeFileSync(f, execFileSync('git', ['show', '6c438074^:FEL-full-app/server/netd/src/index.ts'], { cwd: APP, encoding: 'utf8' }));
  const k = spawn(process.execPath, ['--import', path.join(APP, 'scripts/probes/hoops-online/ws-shim-register.mjs'), '--import', 'tsx', old ? 'src/.probe-old-index.ts' : 'src/index.ts'],
    { cwd: path.join(APP, 'server/netd'), env: { ...process.env, PORT: String(NETD), PARTY_TICKET_SECRET: 'rig-secret' }, stdio: ['ignore', log, log] });
  k.on('exit', () => { try { if (old) fs.unlinkSync(f); } catch { /* none */ } });
  kids.push(k); return k;
};
const up = async (u: string): Promise<boolean> => { for (let i = 0; i < 80; i++) { try { if ((await fetch(u)).ok) return true; } catch { /* not yet */ } await sleep(250); } return false; };
let netd = startNetd(ONLY === 'errors-old');
if (!(await up(`http://127.0.0.1:${NETD}/healthz`)) || !(await up(`http://127.0.0.1:${PORT}/stage.html`))) { console.log('servers did not start'); stop(); process.exit(1); }

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const NAMES = ['ANA', 'BO', 'CY', 'DEE', 'ED', 'FLO'], room = `rig-${Date.now().toString(36)}`;
interface P { page: Page; id: string; who: string; errs: string[]; thrown: string[]; close(): Promise<void> }
async function open(i: number, who: string, q = `net=${room}&party=1&n=${WHO.length}`): Promise<P> {
  const phone = who === 'phone', ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 640, height: 400 } });
  const page = await ctx.newPage(), errs: string[] = [], thrown: string[] = [], id = i === 0 ? 'habc' : `net${i}`;
  page.on('pageerror', (e) => thrown.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|WebGL|GPU/i.test(m.text())) errs.push(m.text().slice(0, 900)); });
  await page.goto(`http://127.0.0.1:${PORT}/stage.html?${q}&peer=${id}&name=${NAMES[i]}`);
  return { page, id, who, errs, thrown, close: () => ctx.close() };
}
const shot = async (p: P, name: string): Promise<void> => { try { await p.page.screenshot({ path: path.join(OUT, `${TAG}-${name}.jpg`), type: 'jpeg', quality: 72, timeout: 60_000 }); } catch (e) { say(`no picture ${name}: ${String((e as Error).message).slice(0, 80)}`); } };
type S = { state: string; phase: string; running: boolean; runner: string | null; t: number; alive: number; stats: Record<string, number>; rtt: number | null; me: { status: string; place: number | null } | null; errors: number; result: string | null } | null;
const st = (p: P): Promise<S> => p.page.evaluate(() => (window as unknown as { __br: () => unknown }).__br() as never);
const text = (p: P, sel: string): Promise<string | null> => p.page.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);
const until = async (what: string, f: () => Promise<boolean>, ms: number): Promise<boolean> => { const t = Date.now(); while (Date.now() - t < ms && Date.now() - T0 < BUDGET) { if (await f()) return true; await sleep(500); } say(`gave up waiting: ${what}`); return false; };

try {
  if (ONLY.startsWith('errors')) {
    if (ONLY === 'errors-old') {
      const p = await open(1, 'phone'); await until('old', async () => (await st(p))?.state === 'server_old', 60_000); await sleep(800);
      const line = await text(p, '[data-testid=br-net-line]'); check('an older server: the page says so', /needs a server update/.test(line ?? ''), line ?? ''); await shot(p, 'err-server-old'); await p.close();
    } else {
      // six sockets that keep their seats (netd lets a silent one go after 10 s)
      const socks = Array.from({ length: 6 }, (_, i) => new WebSocket(`ws://127.0.0.1:${NETD}/?room=full&peer=${i ? `net${i}` : 'hx'}&mode=adventure_br`));
      const beat = setInterval(() => socks.forEach((s) => { if (s.readyState === 1) s.send(JSON.stringify({ t: 'ping', sent: Date.now() })); }), 2000);
      await sleep(800);
      const p = await open(1, 'phone', 'net=full'); await until('full', async () => ['full', 'duplicate'].includes((await st(p))?.state ?? ''), 40_000); await sleep(800);
      const line = await text(p, '[data-testid=br-net-line]'); say(`a taken seat or a full room: ${line}`); check('a refusal is said in words', /This match is full|already in this match/.test(line ?? ''), line ?? ''); await shot(p, 'err-refused'); await p.close();
      clearInterval(beat); socks.forEach((s) => s.close());
      netd.kill(); await sleep(500);
      const q = await open(1, 'pc'); await until('unreachable', async () => (await st(q))?.state === 'unreachable', 40_000); await sleep(800);
      const l2 = await text(q, '[data-testid=br-net-line]'); check('no server: the page says so', /reach the game server/.test(l2 ?? ''), l2 ?? ''); await shot(q, 'err-unreachable'); await q.close();
      const v = await open(0, 'pc', 'view=party'); await v.page.evaluate(() => { document.querySelectorAll('select').forEach((s) => { s.value = 'adventure_br'; s.dispatchEvent(new Event('change', { bubbles: true })); }); }); await sleep(500); await shot(v, 'party-card'); await v.close();
      const off = await open(0, 'phone', 'seed=7'); await until('offline ready', async () => (await text(off, '[data-testid=br-start]')) === 'START', 200_000); await shot(off, 'offline-card'); check('offline: no online match is made', (await st(off)) === null); say(`console errors on the offline page (the control): ${JSON.stringify(off.errs)}`); await off.close();
    }
  } else {
    const pages: P[] = [await open(0, WHO[0])];
    await until('the first page has loaded', async () => /Waiting/.test((await text(pages[0], '[data-testid=br-net-line]')) ?? ''), 240_000);
    say(`lobby: ${await text(pages[0], '[data-testid=br-lobby-count]')} · ${await text(pages[0], '[data-testid=br-net-line]')}`);
    for (let i = 1; i < WHO.length; i++) pages.push(await open(i, WHO[i]));
    await sleep(3000); for (const p of pages) await shot(p, `1-lobby-${p.id}`);
    const started = await until('the match starts', async () => (await Promise.all(pages.map(st))).every((s) => s?.phase === 'play'), 300_000);
    check(`${pages.length} pages in one match`, started, await Promise.all(pages.map(async (p) => { const s = await st(p); return `${p.id} ${s?.phase} ${s?.t} ${s?.alive}`; })));
    let live = [...pages];
    const run = async (): Promise<P> => { for (const p of live) if ((await st(p))?.running) return p; return live[0]; };
    const first = await run(); say(`run by ${first.id} (${first.who})`);
    if (WHO.includes('phone') && WHO.some((w) => w !== 'phone')) check('a computer runs it, not the phone', first.who !== 'phone', first.id);
    for (const p of live) await p.page.keyboard.down('w');
    await until('landed', async () => (await st(first))!.t > 14, 120_000);
    for (const p of live) await p.page.keyboard.up('w');
    // each page in turn: one of the others is put 5 m in front of its fighter (by the page that runs the match), then the names on that page are read
    const tags = (p: P): Promise<(string | null)[]> => p.page.evaluate(() => [...document.querySelectorAll('[data-fel-overlay=br-names] > div')].filter((d) => (d as HTMLElement).style.display !== 'none').map((d) => d.textContent));
    const sidOf = (p: P): number => (p.id.startsWith('h') ? 0 : Number(p.id.slice(3)));
    for (const p of live) {
      const o = live.find((q) => q !== p)!; let seen: (string | null)[] = [];
      for (let i = 0; i < 8 && !seen.includes(NAMES[sidOf(o)]); i++) { const yaw = await p.page.evaluate(() => (window as any).__camYaw() as number); await first.page.evaluate(([a, b, y]) => (window as any).__near(a, b, y), [`person.${sidOf(o)}`, `person.${sidOf(p)}`, yaw] as const); await sleep(1500); seen = await tags(p); }
      await shot(p, `2-side-by-side-${p.id}`);
      check(`${p.id} sees ${o.id}'s name over the head`, seen.includes(NAMES[sidOf(o)]), seen);
    }
    if (LEAVE) {
      const t = (await st(first))!; await first.close(); live = live.filter((p) => p !== first); say(`${first.id} left at ${t.t} s, ${t.alive} in`);
      const ok = await until('somebody else runs it', async () => !!(await st(live[0])) && (await Promise.all(live.map(st))).some((s) => s?.running), 30_000);
      for (const p of live) await shot(p, `3-after-the-host-left-${p.id}`);
      const s = await st(live[0]); check('the match goes on without the page that ran it', ok && s!.t >= t.t && s!.alive <= t.alive, s);
    } else {
      const other = live.find((p) => p !== first)!, sid = other.id.startsWith('h') ? 0 : Number(other.id.slice(3));
      await first.page.evaluate((id) => (window as any).__out(id), `person.${sid}`);
      const ok = await until('watching', async () => /WATCHING/.test((await text(other, '[data-testid=br-watch]')) ?? ''), 40_000);
      check('out: you watch somebody', ok, (await text(other, '[data-testid=br-watch]')) ?? ''); await shot(other, `3-watching-${other.id}`);
    }
    for (;;) {
      const s = await Promise.all(live.map(st));
      say(s.map((q, i) => `${live[i].id}${q?.running ? '*' : ''} ${q?.phase} ${q?.t}/${q?.alive} rtt ${q?.rtt} fix ${q?.stats.corrections}/${q?.stats.hard}`).join(' · '));
      if (s.every((q) => q?.phase === 'over') || Date.now() - T0 > BUDGET - 25_000) break;
      await sleep(10_000);
    }
    await sleep(6000);
    const s = await Promise.all(live.map(st));
    check('everyone has the same result', s.every((q) => q?.result && q.result === s[0]?.result), s[0]?.result ?? '');
    for (const p of live) { await shot(p, `4-end-${p.id}`); say(`${p.id}: ${await text(p, '[data-testid=br-winner]')} ${await text(p, '[data-testid=br-standings]')}`); }
    check('no page threw', pages.every((p) => !p.thrown.length), pages.map((p) => p.thrown.slice(0, 3)));
    // the control for these is ONLY=errors's offline page: one Babylon shader does not compile in this software-drawn rig, online or not
    say(`console errors (first lines): ${JSON.stringify(pages.map((p) => [...new Set(p.errs.map((e) => e.replace(/\d\d:\d\d:\d\d/, '').slice(0, 60)))]))}`);
  }
} catch (e) { fails.push('threw'); say(String((e as Error)?.stack ?? e).slice(0, 500)); }
await browser.close().catch(() => {});
stop();
fs.writeFileSync(path.join(OUT, `report-${TAG}.txt`), notes.join('\n') + '\n');
console.log(fails.length ? `FAIL ${fails.join(' | ')}` : 'ALL PASS');
await sleep(300); process.exit(fails.length ? 1 : 0);
