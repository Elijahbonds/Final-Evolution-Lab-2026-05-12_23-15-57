// Is the ground round each training target clear of what is DRAWN (lane/open-fire)? The layouts list solids, not every sign and panel: the
// city's first bag stood inside one. Reads the running scene's vertices, knee to head height.   npx tsx ... <film out dir> [--places=city]
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SITE = path.join(path.resolve(process.argv[2]), 'site');
const MODE: Record<string, [string, number, number, number]> = { venice: ['venice_hub', 4033, 21, -29], city: ['city', 4043, 612, 50], coast: ['coast_zone', 4053, 88, 5] };
const places = (process.argv.find((a) => a.startsWith('--places='))?.split('=')[1] ?? 'venice,city,coast').split(',');
await Promise.all(places.map(async (id) => {
  const [mode, port, cx, cz] = MODE[id], server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(port)], { stdio: 'ignore' });
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    await new Promise((r) => setTimeout(r, 1500));
    const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
    await page.goto(`http://127.0.0.1:${port}/film.html?mode=${mode}&feel=${encodeURIComponent('{"world.showMoves":1}')}`);
    await page.waitForFunction('window.__phase === "playing" || window.__err', null, { timeout: 90000 });
    await page.waitForTimeout(8000);
    const r = await page.evaluate(`(() => {
      const s = window.__FEL_DEV__.scene, h = window.__host, R = 22, hit = [], names = {};
      for (const m of s.meshes) {
        if (!m.isEnabled() || !m.isVisible || /^(__)?training_|^(__)?show_gear|__crowd|player|partner|ring|dome|sky|beacon|gull|ped|walker/i.test(m.name) || !m.getTotalVertices()) continue;
        const pos = m.getVerticesData && m.getVerticesData('position'), idx = m.getIndices && m.getIndices(); if (!pos || !idx) continue;
        const w = m.computeWorldMatrix(true).m, at = (i) => { const x = pos[i*3], y = pos[i*3+1], z = pos[i*3+2]; return [x*w[0]+y*w[4]+z*w[8]+w[12], x*w[1]+y*w[5]+z*w[9]+w[13], x*w[2]+y*w[6]+z*w[10]+w[14]]; };
        for (let t = 0; t < idx.length; t += 3) {
          const a = at(idx[t]), b = at(idx[t+1]), c = at(idx[t+2]);
          const g = h.world.groundY(${cx}, ${cz}) || 0, lo = Math.min(a[1], b[1], c[1]) - g, hi = Math.max(a[1], b[1], c[1]) - g;
          if (hi < 0.35 || lo > 2.2 || Math.max(hi - lo) < 0.05 && hi < 0.5) continue;
          const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]);
          if (x1 < ${cx} - R || x0 > ${cx} + R || z1 < ${cz} - R || z0 > ${cz} + R || x1 - x0 > 40 || z1 - z0 > 40) continue;
          hit.push([x0, x1, z0, z1]); names[m.name] = names[m.name] || [x0, z0].map(Math.round);
        }
      }
      const gap = (x, z) => { let d = 99; for (const [x0, x1, z0, z1] of hit) d = Math.min(d, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))); return +d.toFixed(1); };
      const rows = []; for (let z = ${cz} - 14; z <= ${cz} + 14; z += 2) rows.push(String(z).padStart(5) + ' ' + Array.from({ length: 17 }, (_, i) => String(Math.min(9, Math.floor(gap(${cx} - 16 + i * 2, z))))).join(' '));
      return { targets: [...h.world.actors.values()].filter((a) => a.id.startsWith('target.')).map((a) => [a.pos.x, a.pos.z, gap(a.pos.x, a.pos.z)]), rows, names: Object.entries(names).slice(0, 14) };
    })()`) as { targets: number[][]; rows: string[]; names: unknown };
    console.log(id, 'metres clear at each target [x, z, m]:', JSON.stringify(r.targets), `\nx from ${cx - 16} step 2, metres clear:\n` + r.rows.join('\n'), '\n', JSON.stringify(r.names));
  } finally { await browser.close(); server.kill(); }
}));
process.exit(0);
