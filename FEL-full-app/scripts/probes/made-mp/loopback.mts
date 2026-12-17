// lane/made-mp (2026-12-17): THE TWO-TAB LOOPBACK for a made game online (§4e Stage B) — real pages of the made game's play component
// (this lane's esbuild entry) on a LOCAL netd built from this worktree's server/netd (the probe-only `ws` stand-in). Read-only.
//   1. the party, as the portal does it: A creates, B joins by code (both adults), both ask for the made room (p_made) → room + seats
//      a teen knocks: p_made is refused while knocking ('waiting'), the host lets them in, then they get a seat (party rules first)
//   2. tab A (host h…), tab B (net1): B gets the game from the host, the host starts, both shoot; their views agree
//   3. tab C opens Watch (w…, the portal's watcher seat): it draws the frames and sends nothing; tab D (a 2nd watcher) is turned away
//      (the game allows 1 spectator); tab E (net2, the teen) arrives after the start — no late join in this game, so it watches
//   4. every frame each tab sent and got (page.on('websocket')): the host sends only made/mdef/hello; the others only hello/input/bye
//   5. a second room whose game syncs ['score'] only: the client's frames carry no c/p/o
//   6. the host closes its tab mid-round: the other reads host_left inside the 5 s silence rule (after the end: nothing changes)
//   one gate hold: hold.sh starts the static site (:3939) and netd (:3940), runs this, stops them by PID.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { signTicket } from '../../../server/netd/src/ticket';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright-core');
const SITE = process.env.SITE!, NETD = process.env.NETD!, OUT = process.env.OUT!;
fs.mkdirSync(OUT, { recursive: true });
const ticket = (name: string, adult: boolean) => signTicket({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult, exp: Date.now() + 3600_000 }, 'rig-secret');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const R: Record<string, unknown> = {};

// ── 1. the party step (node clients on /party, exactly the frames the page's Together client sends) ──────────────────────────────
type Msg = Record<string, any>;
function member(name: string, adult: boolean, join: { create: true } | { code: string }) {
  const ws = new WebSocket(`${NETD}/party`);
  const got: Msg[] = [];
  ws.onmessage = (e) => { try { got.push(JSON.parse(String(e.data))); } catch { /* not ours */ } };
  const ready = new Promise<void>((res) => { ws.onopen = () => { ws.send(JSON.stringify({ t: 'p_hello', v: 1, ticket: ticket(name, adult), name, ...join })); res(); }; });
  const wait = async (fn: (m: Msg) => boolean, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = got.find(fn); if (m) return m; await sleep(50); } return null; };
  const last = (t: string) => [...got].reverse().find((m) => m.t === t) ?? null;
  return { ws, got, ready, wait, last, send: (m: Msg) => ws.send(JSON.stringify(m)) };
}
const A = member('ANA', true, { create: true });
await A.ready;
const wa = await A.wait((m) => m.t === 'p_welcome');
const code = wa!.code;
const B = member('BO', true, { code });
await B.ready;
const wb = await B.wait((m) => m.t === 'p_welcome');
A.send({ t: 'p_made', def: 'mode_madeq1', ver: 1 });
await A.wait((m) => m.t === 'p_made' && m.made);
B.send({ t: 'p_made', def: 'mode_madeq1', ver: 1 });
await sleep(400);
const made = B.last('p_made')!.made;
// the teen: knocks; asking for the made room while knocking is refused; the host lets them in; then a seat
const T = member('TEE', false, { code });
await T.ready;
const tw = await T.wait((m) => m.t === 'p_welcome');
await T.wait((m) => m.t === 'p_wait');
T.send({ t: 'p_made', def: 'mode_madeq1', ver: 1 });
const tErr = await T.wait((m) => m.t === 'p_error');
A.send({ t: 'p_admit', peer: tw!.you });
await sleep(400);
T.send({ t: 'p_made', def: 'mode_madeq1', ver: 1 });
await sleep(400);
const made2 = T.last('p_made')!.made;
const seatOf = (peer: string) => made2.players.find((x: Msg) => x.peer === peer)?.seat as string;
R.party = { code, a: wa!.you, b: wb!.you, teen: tw!.you, teenBeforeAdmit: tErr, room: made2.room, players: made2.players, max: made2.max };

// ── 2–6. the pages ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const exe = process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const br = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
type Page = any;
const errs: Record<string, string[]> = {};
const wire: Record<string, { sent: Record<string, number>; got: Record<string, number>; keys: Record<string, string[]> }> = {};
async function open(tag: string, room: string, peer: string, extra = ''): Promise<Page> {
  const ctx = await br.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  errs[tag] = [];
  wire[tag] = { sent: {}, got: {}, keys: {} };
  const w = wire[tag];
  const note = (dir: 'sent' | 'got', raw: string) => {
    let m: Msg; try { m = JSON.parse(raw); } catch { return; }
    const t = String(m.t); w[dir][t] = (w[dir][t] ?? 0) + 1;
    const k = `${dir}:${t}`; const ks = Object.keys(m).sort(); w.keys[k] = [...new Set([...(w.keys[k] ?? []), ...ks])].sort();
  };
  page.on('websocket', (ws: any) => { ws.on('framesent', (f: any) => note('sent', String(f.payload))); ws.on('framereceived', (f: any) => note('got', String(f.payload))); });
  page.on('pageerror', (e: Error) => errs[tag].push(e.message.slice(0, 200)));
  page.on('console', (m: any) => { if (m.type() === 'error') errs[tag].push(m.text().slice(0, 200)); });
  await page.goto(`${SITE}/made.html?net=${encodeURIComponent(room)}&peer=${encodeURIComponent(peer)}&netd=${encodeURIComponent(NETD + '/')}${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!(window as any).__made)) break; await page.waitForTimeout(250); }
  return page;
}
const st = (p: Page) => p.evaluate(() => (window as any).__made?.status());
const view = (p: Page) => p.evaluate(() => (window as any).__made?.view());
const until = async (p: Page, fn: () => Promise<boolean>, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await p.waitForTimeout(250); } return false; };
const shot = (p: Page, name: string) => p.screenshot({ path: path.join(OUT, name), type: 'jpeg', quality: 80 });

const room = made2.room as string;
try {
const PA = await open('A', room, seatOf(wa!.you));
const PB = await open('B', room, seatOf(wb!.you));
const bReady = await until(PB, async () => (await st(PB))?.ready === true);
await until(PA, async () => (await st(PA))?.present >= 2);
R.beforeStart = { A: await st(PA), B: await st(PB), bReady };
await shot(PA, 'made-A-host-lobby.jpg');
// the portal's Watch seat for C: `w` + made id (6) + member tail (4), as app/play/city/together.tsx builds it
const PC = await open('C', room, `w${String(made2.id).slice(0, 6)}${wb!.you.slice(-4)}`);
const PD = await open('D', room, `w${String(made2.id).slice(0, 6)}zzzz`);
R.started = await PA.evaluate(() => (window as any).__made.start());
await PA.waitForTimeout(1200);
// E: the teen's seat (net2) arrives after the start; this game has no late join
const PE = await open('E', room, seatOf(tw!.you));
// both players aim at different targets and shoot until their shots run out
const aims: Record<string, [number, number]> = { A: [-2.4, 1.0], B: [2.4, 1.0] };
for (let k = 0; k < 40; k++) {
  for (const [tag, p] of [['A', PA], ['B', PB]] as const) {
    await p.evaluate(([x, y]: number[]) => { (window as any).__made.aim(x, y); (window as any).__made.press(); }, aims[tag]);
  }
  await PA.waitForTimeout(500);
  if (k === 3) { R.mid = { A: await view(PA), B: await view(PB) }; await shot(PA, 'made-A-host-mid.jpg'); await shot(PB, 'made-B-player-mid.jpg'); await shot(PC, 'made-C-watcher-mid.jpg'); }
  if ((await st(PA))?.end) break;
}
await until(PB, async () => !!(await st(PB))?.end, 15000);
await PA.waitForTimeout(1500);
const [vA, vB, vC, vE] = [await view(PA), await view(PB), await view(PC), await view(PE)];
R.end = { A: await st(PA), B: await st(PB), C: await st(PC), D: await st(PD), E: await st(PE) };
R.scores = { A: vA?.score?.seats, B: vB?.score?.seats, C: vC?.score?.seats, E: vE?.score?.seats, winners: [vA?.score?.winners, vB?.score?.winners, vC?.score?.winners] };
R.viewsAgree = JSON.stringify(vA?.score) === JSON.stringify(vB?.score) && JSON.stringify(vA?.score) === JSON.stringify(vC?.score);
await shot(PA, 'made-A-host-end.jpg'); await shot(PB, 'made-B-player-end.jpg'); await shot(PC, 'made-C-watcher-end.jpg'); await shot(PD, 'made-D-watch-full.jpg'); await shot(PE, 'made-E-late-watches.jpg');

// 5. the same game with sync ['score'] only, in its own room (a fresh p_made round: A and B leave, then ask for the other game)
A.send({ t: 'p_made', leave: true }); B.send({ t: 'p_made', leave: true }); T.send({ t: 'p_made', leave: true });
await sleep(1500);
A.send({ t: 'p_made', def: 'mode_madeq2', ver: 1 }); await sleep(1100); B.send({ t: 'p_made', def: 'mode_madeq2', ver: 1 }); await sleep(600);
const m3 = B.last('p_made')!.made;
const s3 = (peer: string) => m3.players.find((x: Msg) => x.peer === peer)?.seat as string;
const SA = await open('SA', m3.room, s3(wa!.you), '&def=score');
const SB = await open('SB', m3.room, s3(wb!.you), '&def=score');
await until(SA, async () => (await st(SA))?.present >= 2);
await SA.evaluate(() => (window as any).__made.start());
for (let k = 0; k < 6; k++) { await SB.evaluate(() => { (window as any).__made.aim(2.4, 1.0); (window as any).__made.press(); }); await SB.waitForTimeout(600); }
R.scoreOnly = { room: m3.room, B: await st(SB), viewB: await view(SB) };
await shot(SB, 'made-score-only-B.jpg');

// 6. a host leaving: in the score-only room mid-round, SB reads host_left inside the 5 s silence rule; in room 1 (the round is over)
//    A closing changes nothing for B: the end screen stays
R.scoreOnlyBeforeLeave = await st(SB);
await SA.context().close();
const left = await until(SB, async () => (await st(SB))?.problem === 'host_left', 12000);
R.hostLeft = { left, SB: await st(SB) };
await shot(SB, 'made-SB-host-left.jpg');
await PA.context().close();
await PB.waitForTimeout(6000);
R.hostLeftAfterEnd = await st(PB);
} catch (e) { R.failed = String((e as Error).stack ?? e).slice(0, 600); }
R.wire = wire;
R.errors = errs;
fs.writeFileSync(path.join(OUT, 'loopback.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1).slice(0, 9000));
for (const m of [A, B, T]) m.ws.close();
await br.close();
