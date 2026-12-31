// cloth-bar: load the real 1v1 page small and run one expression in it (window.__FEL_DEV__.scene): what a garment's mesh, material and bounds are.
//   PAGE=… QUERY='&body=male' FEEL='{"art.clothTailored":1}' MOBILE=1 npx tsx scripts/probes/cloth-bar/look.mts '<js expression>'
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
const m = !!process.env.MOBILE, b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: m ? { width: 390, height: 844 } : { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 800) }, deviceScaleFactor: 1, isMobile: m, hasTouch: m }); await c.addInitScript({ content: 'window.__name = (f) => f;' }); const p = await c.newPage(); p.setDefaultTimeout(200000);
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300))); p.on('console', (q) => { if (/FEL-KIT|Unable|rror:/i.test(q.text())) console.log(q.text().slice(0, 400)); });
await p.goto(`${process.env.PAGE ?? 'http://127.0.0.1:4007/zone.html'}?mode=${process.env.MODE ?? 'onevone'}&perf=off${process.env.QUERY ?? ''}&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => (window as unknown as { __phase?: string }).__phase === 'playing', null, { polling: 300 }); await p.waitForTimeout(Number(process.env.WAIT ?? 3000));
console.log(JSON.stringify(await p.evaluate(process.argv[2]), null, 1)); await b.close(); process.exit(0);
