// lane/ai-defender / sheet — the lane's frame strips as JPG sheets, from ./chase-ext.mjs runs: the strips it kept (a recovery that ended
// in a contest or a chase-down jump; a block jump that met the ball) laid out with the possession's own log lines, photographed by
// Chromium (a browser job: run it inside a gate-run.sh hold).
//   node scripts/probes/ai-defender/sheet.mjs <picsDir> <chase-ext-run.json> [...]
// Writes chase-down-strip.jpg (the first kept recovery) and contact-block-strip.jpg (the first kept block), and one sheet per further
// kept strip (…-2.jpg).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const { chromium } = require('playwright-core');
const [PICS, ...RUNS] = process.argv.slice(2); fs.mkdirSync(PICS, { recursive: true });
const img = (f) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{margin:0;padding:16px 20px;background:#fff;font:14px/1.35 'DejaVu Sans',sans-serif;color:#191919}h1{font-size:19px;margin:0 0 4px}
p.s{margin:0 0 10px;color:#666;max-width:1200px}.row{display:flex;gap:6px;flex-wrap:wrap}figure{margin:0}figcaption{color:#666;font-size:11px;margin-top:2px}
img{display:block;border-radius:3px}pre{font-size:11px;color:#444;background:#f6f6f6;padding:8px;border-radius:4px;max-width:1200px;white-space:pre-wrap;margin:10px 0 0}`;
const pages = []; const count = { chase: 0, jump: 0 };
for (const f of RUNS) {
  const r = JSON.parse(fs.readFileSync(f, 'utf8')); const shots = path.join(path.dirname(f), 'shots');
  for (const k of r.kept || []) {
    const dir = path.join(shots, `strip-onevone-${k.name}`); if (!fs.existsSync(dir)) continue;
    const fr = fs.readdirSync(dir).filter((n) => n.endsWith('.jpg')).sort().map((n) => path.join(dir, n));
    if (!fr.length) continue;
    const every = k.kind === 'chase' ? Number(process.env.CHASE_EVERY ?? 3) : Number(process.env.JUMP_EVERY ?? 2);
    const n = ++count[k.kind];
    const base = k.kind === 'chase' ? 'chase-down-strip' : 'contact-block-strip';
    const title = k.kind === 'chase'
      ? 'A beaten rival recovers: the sprint back from his first recovery frame to the contest (lane/ai-defender)'
      : 'A block from the hand meeting the ball: the rival\'s timed jump, leaning in, from its first frame (lane/ai-defender)';
    const sub = k.kind === 'chase'
      ? `The real 1v1 on the hoops-gap rig (deterministic clock, PRO, seed ${r.seed}), the bot on the ball. From the frame the mode logs "recover" (a move beat him; he runs a recovery path on his own legs, no teleport), a picture every ${every} game frames (${(every / 60 * 1000).toFixed(0)} ms).`
      : `The real 1v1 on the hoops-gap rig (deterministic clock, PRO, seed ${r.seed}), the bot on the ball. From the frame his block jump leaves the floor, a picture every ${every} game frames (${(every / 60 * 1000).toFixed(0)} ms); the block is the hand-meets-ball test (hoops/blocks), no dice.${r.luck !== undefined ? ` (Probe set-up: the dev seam luck(${r.luck}) made the rival choose to jump at every shot he read in range; the hit itself is geometry.)` : ''}`;
    const cells = fr.map((p, i) => `<figure><img src="${img(p)}" width="118"><figcaption>+${Math.round(i * every * 1000 / 60)} ms</figcaption></figure>`).join('');
    pages.push({ name: n === 1 ? `${base}.jpg` : `${base}-${n}.jpg`, html: `<h1>${esc(title)}</h1><p class="s">${esc(sub)} Banners: ${esc((k.banners || []).join(' | '))}</p><div class="row">${cells}</div><pre>${esc((k.lines || []).join('\n'))}</pre>` });
  }
}
const browser = await chromium.launch({ executablePath: ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p)) });
const page = await browser.newPage({ viewport: { width: 1260, height: 800 } });
for (const p of pages) {
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${p.html}</body></html>`);
  await page.screenshot({ path: path.join(PICS, p.name), type: 'jpeg', quality: 82, fullPage: true });
  console.log('wrote', path.join(PICS, p.name));
}
await browser.close();
if (!pages.length) { console.log('no kept strips'); process.exit(1); }
