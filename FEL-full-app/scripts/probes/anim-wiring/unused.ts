// Clips made and never asked for (static half): every built name, against every string literal / template prefix / SPORT_CLIP key in the shipping source.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '../../../lib/testing/sourceScan';
import { CLIP_ALIASES } from '../../../lib/babylon/anim/clipAliases';
import { SPORT_CLIP, REAL_CLIPS } from '../../../lib/babylon/anim/clipRegistry';
import { MOCAP_OPPONENT_CLIPS } from '../../../lib/babylon/anim/authored/mocapOpponents';
import { MOCAP_STYLE_CLIPS } from '../../../lib/babylon/anim/authored/mocapStyles';
const ROOT = process.cwd();
const TABLES = /anim\/authored\/|anim\/clipAliases\.ts$|anim\/clipRegistry\.ts$|anim\/clipScope\.ts$|anim\/mirrored-clips\.ts$|anim\/importSanitizer\.ts$|characters\/proceduralClips\.ts$|anim\/cleanClips\.ts$|anim\/clipDesnap\.ts$|_prisma|generated/;
const files: string[] = []; const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (f === 'node_modules' || f.startsWith('.')) continue; if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !/\.test\./.test(f) && !TABLES.test(p)) files.push(p); } };
for (const d of ['lib', 'components', 'app']) walk(join(ROOT, d));
const lit = new Map<string, Set<string>>(), pre = new Map<string, Set<string>>(), post = new Map<string, Set<string>>();
const add = (m: Map<string, Set<string>>, k: string, f: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(relative(ROOT, f));
for (const f of files) {
  const c = stripComments(readFileSync(f, 'utf8'));
  for (const m of c.matchAll(/['"`]([a-z][a-z0-9_]*)(?:\.M)?['"`]/g)) add(lit, m[1], f);
  for (const m of c.matchAll(/`([a-z]+_[a-z0-9_]*)\$\{[^}]*\}([a-z0-9_]*)`?/g)) add(pre, m[1] + '|' + m[2], f);
  for (const m of c.matchAll(/SPORT_CLIP\.([A-Za-z0-9]+)/g)) { const v = (SPORT_CLIP as any)[m[1]]; if (v) add(lit, v, f); }
}
const idx = readFileSync(join(ROOT, 'lib/babylon/anim/authored/index.ts'), 'utf8');
const authored = [...idx.matchAll(/\[\s*'([a-z0-9_]+)'\s*,\s*\(\)\s*=>/g)].map((m) => m[1]);
const built = new Set([...REAL_CLIPS, ...authored]);
const variantOf = new Map(MOCAP_OPPONENT_CLIPS.map((c) => [c.name, c.replaces])); const styleOf = new Map(MOCAP_STYLE_CLIPS.map((c) => [c.name, `${c.style}:${c.replaces}`]));
const aliasIn = new Map<string, string[]>(); for (const [k, [v]] of Object.entries(CLIP_ALIASES)) (aliasIn.get(v) ?? aliasIn.set(v, []).get(v)!).push(k);
const asked = (n: string, deep = true): string[] => {
  const out = [...(lit.get(n) ?? [])];
  for (const [k, fs] of pre) { const [a, b] = k.split('|'); if (n.startsWith(a) && n.endsWith(b) && n.length > a.length + b.length) out.push(...[...fs].map((f) => `${f}(\`${a}…${b}\`)`)); }
  if (deep) for (const k of aliasIn.get(n) ?? []) out.push(...asked(k, false).map((f) => `${f}(as ${k})`));
  return out;
};
const dead: string[] = [];
for (const n of [...built].filter((x) => !x.startsWith('ex_')).sort()) if (!asked(n).length) dead.push(n);
console.log(`built ${built.size} (${[...built].filter((x) => x.startsWith('ex_')).length} ex_), never named in shipping source: ${dead.length}\n  ${dead.join('\n  ')}`);
console.log('captures whose replaced name nobody asks for:'); for (const [n, r] of variantOf) if (!asked(r).length && !asked(n).length) console.log(`  ${n} (for ${r})`);
console.log('style clips:'); for (const [n, r] of styleOf) { const base = r.split(':')[1]; if (!asked(base).length && !asked(n).length) console.log(`  ${n} (${r})`); }
console.log('aliases nobody asks for:', Object.keys(CLIP_ALIASES).filter((k) => !asked(k, false).length).join(' '));
if (process.argv[2]) for (const n of process.argv.slice(2)) console.log(n, asked(n));
