// lane/scenery-seat: which thin-instance sets in a RUNNING mode share one geometry (Babylon keeps their places on it, so the last to upload
// moves the others onto its own), and whether what is drawn is what was put. On the grade rig's sweep page (gb.html).
//   PAGE=http://127.0.0.1:3997/gb.html MODES=city PROFILES=desktop,landscape FEELS='{"city.veniceSetsOwn":0};{}' npx tsx scripts/probes/scenery-seat/shared.mts
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
const VIEW: Record<string, { width: number; height: number }> = { desktop: { width: 1280, height: 720 }, portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of (process.env.MODES ?? 'city').split(',')) for (const prof of (process.env.PROFILES ?? 'desktop').split(',')) for (const feel of (process.env.FEELS ?? '{}').split(';')) {
  const phone = prof !== 'desktop', ctx = await b.newContext({ viewport: VIEW[prof], deviceScaleFactor: phone ? 3 : 1, isMobile: phone, hasTouch: phone });
  const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => console.log(`  [${mode} ${prof}] pageerror ${e.message.slice(0, 160)}`));
  await p.addInitScript({ content: 'window.__name = (f) => f' });
  await p.goto(`${process.env.PAGE}?mode=${mode}&perf=off&seed=7&feel=${encodeURIComponent(feel)}${process.env.PQ ?? ''}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /playing|ready/.test(String((window as any).__phase)), null, { polling: 500 });
  await p.waitForTimeout(Number(process.env.WAIT_MS ?? 20000));
  const r = await p.evaluate(() => {
    const s = (window as any).__FEL_DEV__.scene, on = new Map<any, any[]>();
    for (const m of s.meshes) if (m.hasThinInstances && m.geometry) on.set(m.geometry, [...(on.get(m.geometry) ?? []), m]);
    const say: string[] = []; let sets = 0, wrong = 0;
    for (const [g, ms] of on) { sets += ms.length;
      const buf = g.getVertexBuffer('world3')?._buffer, off = ms.filter((m: any) => m._thinInstanceDataStorage?.matrixBuffer !== buf);   // the places on the shape are another set's
      wrong += off.length;
      if (ms.length > 1 || off.length) say.push(`${ms.map((m: any) => `${m.name}[${m.thinInstanceCount}${m.isEnabled() ? '' : ' off'}${off.includes(m) ? ' WRONG PLACES' : ''}] ${m.material?.name ?? ''}`).join(' + ')}`); }
    return { phase: (window as any).__phase, tier: s.metadata?.felTier, sets, wrong, say };
  });
  console.log(`${mode} ${prof} ${feel}: ${r.phase} ${r.tier} · ${r.sets} thin sets, ${r.say.length} shapes shared, ${r.wrong} sets drawn at another's places`);
  for (const l of r.say) console.log('   ' + l.slice(0, 300));
  await ctx.close();
}
await b.close(); process.exit(0);
