// (a window smaller than 1280x720 is given the phone's tier and files)
// swap-in: what is in a mode's texture memory? Every texture the engine holds once play has run for a few frames, largest first, priced as the phone rows price it.
//   PAGE=http://127.0.0.1:3986/si.html JOBS='dunk|portrait|fresh|{"art.heroOne":0};...' npx tsx scripts/probes/swap-in/textures.mts
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import * as tbNs from '../../../lib/babylon/core/textureBytes.ts';
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const jobs = (process.env.JOBS ?? '').split(';').filter(Boolean), one = async (job: string) => {
  const [mode, prof, who, feel] = job.split('|'), phone = prof !== 'desktop';
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 }, deviceScaleFactor: phone ? 1 : 1, isMobile: phone, hasTouch: phone }), p = await ctx.newPage(); p.setDefaultTimeout(400000);
  await ctx.addInitScript({ content: 'window.__name = (f) => f;' });
  try {
    await p.goto(`${process.env.PAGE}?mode=${mode}&perf=off&seed=7&who=${who}&feel=${encodeURIComponent(feel)}`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => (window as any).__phase === 'playing' || (window as any).__err, null, { polling: 500 }); await p.waitForTimeout(8000);
    const l = await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(), RT = new Set([5, 6, 12, 14]), by = {}; for (const t of e._internalTexturesCache || []) { if (RT.has(t.source)) continue; const mb = (${TEXTURE_BYTES_JS})(t) / 1048576, u = String(t.url || t.label || '?'); const n = (u.startsWith('data:') || u.length > 160 ? u.slice(0, 60) : u.replace(/^.*\\/(models|textures|public)\\//, '')) + ' ' + t.width + 'x' + t.height + ' f' + t.format; (by[n] ||= [0, 0]); by[n][0] += mb; by[n][1]++; } return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]); })()`) as [string, [number, number]][];
    console.log(`${job} total ${l.reduce((s, x) => s + x[1][0], 0).toFixed(1)} MB in ${l.length}\n${l.slice(0, 60).map(([n, [mb, c]]) => `   ${mb.toFixed(1).padStart(6)} MB x${c} ${n}`).join('\n')}`);
  } catch (e) { console.log(`${job} FAILED ${(e as Error).message.slice(0, 200)}`); } finally { await ctx.close(); }
};
await Promise.all([0, 1, 2].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await one(j); }));   // (three at a time)
await b.close(); process.exit(0);
