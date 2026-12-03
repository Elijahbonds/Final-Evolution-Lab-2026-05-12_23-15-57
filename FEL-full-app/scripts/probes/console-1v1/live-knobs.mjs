// console-1v1 / live-knobs — WHICH COMMIT IS LIVE? (lane/console-1v1, 2026-12-03). The live site's /api/health names a Cloud Run revision,
// not a commit. But every feel knob ships in the JavaScript with its default (`id:"…",label:"…",def:N`), so the live catalogue can be
// matched against lib/feel-panel/knobs.ts at each commit: the commit whose catalogue equals the live one is what is deployed (or one
// with the same catalogue). Read-only: GETs of the public site's own static chunks, nothing posted.
//   node scripts/probes/console-1v1/live-knobs.mjs <workDir> [--site https://final-evolution-lab.web.app] [--page /play/onevone] [--n 120]
//   → prints, per first-parent commit that touched knobs.ts (newest first): how many knobs differ from live; and the live → HEAD diff.
//   --selftest: the extractor on a synthetic chunk and a synthetic knobs.ts.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const fromChunk = (s) => { const o = {}; for (const m of s.matchAll(/id:"([a-zA-Z0-9_.]+)",label:"(?:[^"\\]|\\.)*",def:([-0-9.e]+)/g)) o[m[1]] = Number(m[2]); return o; };
const fromSource = (s) => { const o = {}; for (const m of s.matchAll(/id:\s*'([a-zA-Z0-9_.]+)',\s*label:\s*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`),\s*def:\s*([-0-9.e_]+)/g)) o[m[1]] = Number(m[2].replace(/_/g, '')); return o; };
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
if (args.includes('--selftest')) {
  const c = fromChunk('x={id:"hoops.a",label:"A \\"q\\"",def:1,min:0},{id:"hoops.b",label:"B",def:0.5}');
  const s = fromSource("{ id: 'hoops.a', label: 'A \\'q\\'', def: 1, min: 0 }, { id: 'hoops.b', label: \"B\", def: 0.5 }");
  const ok = c['hoops.a'] === 1 && c['hoops.b'] === 0.5 && diff(c, s).length === 0 && diff(c, { 'hoops.a': 0 }).length === 2;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify({ c, s })); process.exit(ok ? 0 : 1);
}
const work = path.resolve(args[0] ?? '.'); fs.mkdirSync(path.join(work, 'chunks'), { recursive: true });
const SITE = opt('--site', 'https://final-evolution-lab.web.app'); const PAGE = opt('--page', '/play/onevone'); const N = Number(opt('--n', 120));
const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (probe)' } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.text(); };
const html = await get(SITE + PAGE);
const wp = (html.match(/\/_next\/static\/chunks\/webpack-[0-9a-f]+\.js/) || [])[0]; if (!wp) throw new Error('no webpack runtime in the page');
const rt = await get(SITE + wp);
const urls = new Set();
for (const m of rt.matchAll(/(\d+)===c\?"static\/chunks\/"\+c\+"-([0-9a-f]+)\.js"/g)) urls.add(`static/chunks/${m[1]}-${m[2]}.js`);
for (const m of rt.matchAll(/\d+===c\?"(static\/chunks\/[0-9a-zA-Z_-]+\.js)"/g)) urls.add(m[1]);
const live = {};
for (const u of urls) { const f = path.join(work, 'chunks', path.basename(u)); let s; if (fs.existsSync(f)) s = fs.readFileSync(f, 'utf8'); else { s = await get(`${SITE}/_next/${u}`); fs.writeFileSync(f, s); } Object.assign(live, fromChunk(s)); }
console.log(`live: ${Object.keys(live).length} knobs from ${urls.size} chunks (${SITE}/api/health names the revision, not the commit)`);
const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const git = (...a) => execFileSync('git', a, { cwd: APP, encoding: 'utf8', maxBuffer: 64 << 20 });
const top = git('rev-parse', '--show-toplevel').trim(); const rel = path.relative(top, path.join(APP, 'lib/feel-panel/knobs.ts'));
const revs = git('log', '--first-parent', '--format=%h %ad %s', '--date=iso', '-n', String(N), 'HEAD', '--', ':/' + rel).trim().split('\n');
let best = null;
for (const line of revs) { const h = line.split(' ')[0]; const d = diff(live, fromSource(git('show', `${h}:${rel}`))).length; console.log(String(d).padStart(4), line.slice(0, 110)); if (!best || d < best.d) best = { h, d }; }
const head = fromSource(fs.readFileSync(path.join(APP, 'lib/feel-panel/knobs.ts'), 'utf8'));
console.log(`best match: ${best.h} (${best.d} knobs differ)`);
const changed = diff(live, head).map((k) => `${k}: live ${live[k] ?? '—'} → HEAD ${head[k] ?? '—'}`);
console.log(`live → HEAD: ${changed.length} knobs differ\n  ` + changed.join('\n  '));
