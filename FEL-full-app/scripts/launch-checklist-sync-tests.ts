import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

const checklist = read('docs/LAUNCH-CHECKLIST.md');
const layout = read('app/layout.tsx');
const manifest = read('lib/pwa/manifest.ts');
const manifestRoute = read('app/app.webmanifest/route.ts');
const sw = read('lib/pwa/sw.ts');
const swRegister = read('components/pwa/sw-register.tsx');
const perfStats = read('lib/babylon/core/perfStats.ts');
const diag = read('lib/babylon/core/diag.ts');
const analyticsAnon = read('lib/analyticsAnon.ts');
const modeHarness = read('lib/babylon/core/ModeHarness.ts');

function mustInclude(haystack: string, needle: string, message: string): void {
  assert.ok(haystack.includes(needle), message);
}

for (const path of [
  'app/app.webmanifest/route.ts',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/icon-maskable-512.png',
  'public/icons/apple-touch-icon.png',
  'public/sw.js',
  'public/offline.html',
]) {
  assert.ok(existsSync(join(ROOT, path)), `launch checklist artifact missing: ${path}`);
}

mustInclude(manifest, "export const MANIFEST_HREF = '/app.webmanifest'", 'PWA manifest href must stay canonical');
mustInclude(manifestRoute, 'FEL_MANIFEST', 'manifest route must serve the shared manifest object');
mustInclude(layout, '<link rel="manifest" href={MANIFEST_HREF}', 'root layout must link the manifest once');
mustInclude(layout, '<link rel="apple-touch-icon" href={APPLE_TOUCH_ICON_HREF}', 'root layout must link the iOS icon');
mustInclude(layout, 'appleWebApp', 'root metadata must carry iOS standalone tags');
mustInclude(layout, 'export const viewport', 'root layout must export an explicit viewport');
mustInclude(sw, 'NEXT_PUBLIC_SW_ENABLED', 'service worker must remain behind the public kill switch');
mustInclude(swRegister, 'killServiceWorker', 'SW-off path must unregister FEL workers and caches');

mustInclude(diag, "'fps'", 'game diagnostics must include fps');
mustInclude(diag, "'ttfp'", 'game diagnostics must include time-to-first-playable');
mustInclude(perfStats, "send('fps'", 'perfStats must send fps diagnostics');
mustInclude(perfStats, "send('ttfp'", 'perfStats must send ttfp diagnostics');
mustInclude(modeHarness, 'mountPerfStats', 'ModeHarness must mount perfStats for game sessions');
mustInclude(analyticsAnon, "new Set(['fps', 'ttfp'])", 'fps and ttfp diagnostics must be anonymous');

assert.match(checklist, /\| F2 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*app\/app\.webmanifest\/route\.ts/, 'F2 must name the current manifest route as done');
assert.match(checklist, /\| F3 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*public\/icons\/icon-192\.png/, 'F3 must name the current app icons as done');
assert.match(checklist, /\| F4 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*metadata\.appleWebApp/, 'F4 must name current iOS standalone metadata');
assert.match(checklist, /\| F6 \|[\s\S]*?NEXT_PUBLIC_SW_ENABLED/, 'F6 must explain the service-worker switch');
assert.match(checklist, /\| B4 \|[\s\S]*?8 s[\s\S]*?20 s/, 'B4 must carry the owner load budget');
assert.match(checklist, /\| B5 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*perfStats\.ts/, 'B5 must reflect shipped fps telemetry');
assert.match(checklist, /\| H5 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*perfStats\.ts/, 'H5 must reflect shipped fps diagnostics');
assert.match(checklist, /\| H6 \|[\s\S]*?\| \*\*done\*\* \|[\s\S]*ttfp/, 'H6 must reflect shipped ttfp diagnostics');

for (const stale of [
  'no manifest, no icons',
  "nothing reports a real phone's frame rate",
  'the `fps` `DiagKind` is never sent',
  'no number exists',
]) {
  assert.ok(!checklist.includes(stale), `launch checklist still contains stale blocker text: ${stale}`);
}

// lane/finish-p7 (2026-12-15; phase 7 of docs/PLAN-FINISH-10PHASE.md): the summary table is counted from the rows, so it cannot
// drift again (the 2026-11-18 summary said C had 0 done while its row C8 said done). Every row's status cell is exactly one of
// **done**, **not done** or **owner-only** (anything after it is a note), and each area's summary line carries those three counts.
const STATUSES = ['done', 'not done', 'owner-only'] as const;
const counted: Record<string, Record<(typeof STATUSES)[number], number>> = {};
for (const m of checklist.matchAll(/^\| ([A-H])(\d+) \| [^|]+ \| ([^|]+) \|/gm)) {
  const status = /^\*\*(done|not done|owner-only)\*\*/.exec(m[3].trim())?.[1] as (typeof STATUSES)[number] | undefined;
  assert.ok(status, `row ${m[1]}${m[2]}: the status cell must start with **done**, **not done** or **owner-only** (got "${m[3].trim().slice(0, 40)}")`);
  (counted[m[1]] ??= { done: 0, 'not done': 0, 'owner-only': 0 })[status]++;
}
assert.deepEqual(Object.keys(counted).sort(), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 'every area A-H has rows');
for (const [area, n] of Object.entries(counted)) {
  const line = new RegExp(`^\\| ${area}\\. [^|]+ \\| (\\d+) \\| (\\d+) \\| (\\d+) \\|`, 'm').exec(checklist);
  assert.ok(line, `the summary has a line for area ${area}`);
  assert.deepEqual([Number(line[1]), Number(line[2]), Number(line[3])], [n.done, n['not done'], n['owner-only']],
    `summary for ${area} says ${line[1]} done / ${line[2]} not done / ${line[3]} owner-only; its rows count ${n.done} / ${n['not done']} / ${n['owner-only']}`);
}
assert.ok(/^## Owner steps to launch/m.test(checklist), 'the checklist opens with the owner steps to launch');

console.log('launch-checklist-sync-tests: PWA and perf telemetry rows match the current tree; the summary counts match the rows');
