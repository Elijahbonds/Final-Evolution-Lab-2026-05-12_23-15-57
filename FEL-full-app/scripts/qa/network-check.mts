// network-check — which character files a phone and a desktop are served (quality pass 8, plan #54; docs/QA-GATE-RUNBOOK.md).
//
// Plan #54's proof: "the network log on a phone viewport loads the mobile file, and the desktop loads the full file."
//
//   node --import tsx scripts/qa/network-check.mts --base http://127.0.0.1:3000 [--mode onevone]
//        [--route '/dev/mode/{mode}?agent=1&perf=off'] [--forge-hero-on] [--out <dir>]
//
// Opens the mode's page twice on a server YOU ALREADY STARTED (it never starts one), once as a 390x844 touch phone and once
// as a 1280x800 desktop, waits for play, and lists every .glb the page fetched with its size. lib/qa/bodyFiles.ts judges it.
// --forge-hero-on: you turned perf.heroPhoneFile on for this build (the judge then also fails a phone that fetches fel-hero.glb).
// NOT RUN in the session that wrote it (no browser, no server there).
//
// Exit: 0 both sizes pass · 1 one failed · 2 one proved nothing (no body file fetched) · 3 could not start.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cjs, outRoot, parseArgs, stop, str } from './_args.mts';
import * as bodyFilesNs from '../../lib/qa/bodyFiles.ts';
const { judgeBodyFiles, pathOf } = cjs(bodyFilesNs);
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
const { VIEWPORTS, datedFolder, shotUrl } = cjs(shotPlanNs);

const args = parseArgs(process.argv.slice(2));
const base = str(args.base);
if (!base) stop('network-check: --base <url> is required (the server you started; this script never starts one).');
const mode = str(args.mode, 'onevone');
const route = str(args.route, '/dev/mode/{mode}?agent=1&perf=off');
const forgeOn = args['forge-hero-on'] === true;

let chromium: typeof import('playwright-core').chromium | undefined;
try { ({ chromium } = await import('playwright-core')); } catch { stop('network-check: playwright-core is not installed in node_modules.'); }
let exe = '';
try { exe = (await import('../probes/_chromium.mts')).chromiumExe(); } catch (e) { stop(`network-check: no Chromium found (${(e as Error).message}). Set CHROMIUM_EXE.`); }
const browser = await chromium!.launch({ executablePath: exe, args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'] })
  .catch((e: Error) => stop(`network-check: the browser did not start (${exe}).\n  ${String(e.message).split('\n')[0]}`));

const results = [];
for (const v of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.phone ? 3 : 1, isMobile: v.phone, hasTouch: v.phone });
  const page = await ctx.newPage();
  const seen: Array<{ path: string; status: number; bytes: number | null }> = [];
  page.on('response', (r) => { if (pathOf(r.url()).endsWith('.glb')) seen.push({ path: pathOf(r.url()), status: r.status(), bytes: Number(r.headers()['content-length']) || null }); });
  let note = '';
  try {
    await page.goto(shotUrl(base, route, mode), { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForSelector('canvas', { timeout: 60_000 });
    const bridge = await page.waitForFunction('!!(window.__NEXUS_AGENT__ && window.__NEXUS_AGENT__.host)', undefined, { timeout: 90_000 }).then(() => true).catch(() => false);
    if (bridge) { await page.evaluate('window.__NEXUS_AGENT__.start(60000)').catch(() => {}); await page.waitForFunction('window.__NEXUS_AGENT__.state().lifecycle === "playing"', undefined, { timeout: 90_000 }).catch(() => { note = 'never reached play'; }); }
    else { note = 'no agent bridge: waited 20 s instead'; await page.waitForTimeout(20_000); }
    await page.waitForTimeout(3000);
  } catch (e) { note = String((e as Error).message ?? e).split('\n')[0]; }
  await ctx.close();
  const size = v.phone ? 'phone' as const : 'desktop' as const;
  const verdict = judgeBodyFiles(seen.map((s) => s.path), size, forgeOn);
  results.push({ size, viewport: `${v.width}x${v.height}`, note, ...verdict, responses: seen });
  console.log(`${verdict.verdict.toUpperCase().padEnd(9)} ${size} ${v.width}x${v.height}: ${verdict.why}${note ? ` (${note})` : ''}`);
  for (const s of seen) console.log(`    ${s.status} ${s.path}${s.bytes ? ` ${(s.bytes / 1e6).toFixed(2)} MB` : ''}`);
}
await browser.close();

const out = resolve(str(args.out) || join(outRoot(), 'network', datedFolder(new Date())));
mkdirSync(out, { recursive: true });
const file = join(out, `network-check-${mode}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(file, JSON.stringify({ version: 1, at: new Date().toISOString(), base, route, mode, forgeHeroOn: forgeOn, results }, null, 2) + '\n');
console.log(`→ ${file}`);
process.exit(results.some((r) => r.verdict === 'fail') ? 1 : results.some((r) => r.verdict === 'unproven') ? 2 : 0);
