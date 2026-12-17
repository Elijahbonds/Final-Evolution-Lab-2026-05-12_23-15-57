// lane/city-c10 (2026-12-17): THE TWO-TAB LOOPBACK — two pages of the real city mode (this lane's esbuild entry) in one browser, each its
// own party member on a LOCAL netd built from this worktree's server/netd (the probe-only `ws` stand-in), plus a third page on the
// OLD netd (origin/lane/finish-release's server/netd: party2 + bracket1, no city1) to prove the quiet fallback. Read-only.
//   one gate hold: hold.sh starts the static site and both netds, runs this, stops them by PID.
//   SITE=http://127.0.0.1:3921 NETD=ws://127.0.0.1:3922/party OLD=ws://127.0.0.1:3923/party OUT=<dir> npx tsx loopback.mts
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { signTicket } from '../../../server/netd/src/ticket';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright-core');
const SITE = process.env.SITE!, NETD = process.env.NETD!, OLD = process.env.OLD!, OUT = process.env.OUT!;
fs.mkdirSync(OUT, { recursive: true });
const ticket = (name: string, adult: boolean) => signTicket({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult, exp: Date.now() + 3600_000 }, 'rig-secret');
const feel = encodeURIComponent(JSON.stringify({ 'city.presence': 1 }));
const exe = process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const b = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const errs: Record<string, string[]> = {};
type Page = { evaluate: (fn: unknown, arg?: unknown) => Promise<any>; waitForTimeout(ms: number): Promise<void>; screenshot(o: unknown): Promise<unknown>; goto(u: string, o: unknown): Promise<unknown>; on(e: string, f: (x: any) => void): void };
async function open(tag: string, q: string): Promise<Page> {
  const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  errs[tag] = [];
  page.on('pageerror', (e: Error) => errs[tag].push(e.message.slice(0, 200)));
  await page.goto(`${SITE}/c10.html?mode=city&perf=off&feel=${feel}&${q}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  for (let i = 0; i < 300; i++) {
    const ph = await page.evaluate(() => (window as any).__phase ?? '');
    if (ph === 'playing' || ph === 'error') break;
    if (ph === 'ready' || ph === 'paused') await page.evaluate(() => { const bus = (window as any).__bus; bus?.emit({ t: 'button', btn: 'START', pressed: true }); bus?.emit({ t: 'button', btn: 'START', pressed: false }); });
    await page.waitForTimeout(1000);
  }
  return page;
}
const party = (p: Page) => p.evaluate(() => { const s = (window as any).__party?.getState(); return s ? { status: s.status, code: s.code, you: s.you, features: s.features, members: s.members.map((m: any) => m.name), notice: s.notice } : null; });
const city = (p: Page) => p.evaluate(() => (window as any).__CITY__?.state());
const until = async (p: Page, fn: () => Promise<boolean>, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await p.waitForTimeout(500); } return false; };
const R: Record<string, unknown> = {};

// 1. tab A creates a party at the Commons' stop; tab B joins it by code and stands at the same stop
const A = await open('A', `at=commons&netd=${encodeURIComponent(NETD)}&ticket=${ticket('ANA', true)}&party=create&name=ANA`);
await until(A, async () => (await party(A))?.status === 'live');
const code = (await party(A))!.code;
const B = await open('B', `at=commons&netd=${encodeURIComponent(NETD)}&ticket=${ticket('BO', true)}&party=${code}&name=BO`);
await until(B, async () => (await party(B))?.status === 'live');
R.partyA = await party(A); R.partyB = await party(B);
// 2. B walks to 7 m in front of A's camera
const target = await A.evaluate(() => { const cam = (window as any).__FEL_DEV__.scene.activeCamera; const st = (window as any).__CITY__.state(); const f = cam.getDirection(new (cam.position.constructor)(0, 0, 1)); return [st.x + f.x * 7, st.z + f.z * 7]; }).catch(async () => { const st = await city(A); return [st.x + 6, st.z]; });
await B.evaluate(([x, z]: number[]) => (window as any).__CITY__.walkToPoint(x, z), target);
const saw = await until(A, async () => ((await city(A))?.together?.drawn ?? 0) >= 1, 40000);
await A.waitForTimeout(4000);
R.aSeesB = { saw, together: (await city(A))?.together, list: await A.evaluate(() => (window as any).__together()?.list), chips: await A.evaluate(() => (window as any).__chips()) };
R.bSeesA = { together: (await city(B))?.together, list: await B.evaluate(() => (window as any).__together()?.list) };
await A.screenshot({ path: path.join(OUT, 'loopback-A-sees-B.jpg'), type: 'jpeg', quality: 80 });
await B.screenshot({ path: path.join(OUT, 'loopback-B-sees-A.jpg'), type: 'jpeg', quality: 80 });
// 3. Watch: before a game, none; the host starts a 1v1 together (this rig has no countdown card: nobody navigates), then a seat
R.watchBefore = await B.evaluate(() => (window as any).__watch());
await A.evaluate(() => (window as any).__party.startTogether('onevone'));
await A.waitForTimeout(5600);
R.watchAfter = await B.evaluate(() => (window as any).__watch());
// 4. B leaves the city (its mode stops): A drops the figure
await B.evaluate(() => (window as any).__stop?.());
await until(A, async () => ((await city(A))?.together?.drawn ?? 1) === 0, 15000);
R.afterBLeft = (await city(A))?.together;
// 5. the OLD netd (no city1): a page with the knob at 1 stays the solo city, quietly
const C = await open('C', `at=commons&netd=${encodeURIComponent(OLD)}&ticket=${ticket('CY', true)}&party=create&name=CY`);
await until(C, async () => (await party(C))?.status === 'live');
await C.waitForTimeout(5000);
R.oldServer = { party: await party(C), together: (await city(C))?.together, available: await C.evaluate(() => (window as any).__together()?.available), watch: await C.evaluate(() => (window as any).__watch()) };
await C.screenshot({ path: path.join(OUT, 'loopback-old-netd-solo.jpg'), type: 'jpeg', quality: 80 });
R.errors = errs;
fs.writeFileSync(path.join(OUT, 'loopback.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1).slice(0, 4000));
await b.close();
