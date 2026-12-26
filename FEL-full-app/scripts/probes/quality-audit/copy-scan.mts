// QUALITY AUDIT (docs/QUALITY-PLAN.md): player-visible words that read like a build log, not a product.
// Read-only. Scans string literals and JSX text in app/** and components/** (no tests, no app/dev, no app/api, no admin)
// and messages/*.json for a fixed list of patterns. A hit is a candidate, not a verdict: a person reads the list.
// Run: npx tsx scripts/probes/quality-audit/copy-scan.mts [outDir]
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
const ROOT = join(import.meta.dirname, '..', '..', '..');
const OUT = process.argv[2];
const PATTERNS: [string, RegExp][] = [
  ['placeholder marker', /\[(PLACEHOLDER|OWNER|DRAFT|TUNE|TODO|REAL-LIFE SLOT)[^\]]*\]/],
  ['example / draft banner', /\bEXAMPLE\b|\bdraft rate\b|\bsample numbers?\b|lorem ipsum/i],
  ['not built / not live', /not live yet|coming soon|isn'?t connected|not connected|not on sale yet|not switched on|aren'?t switched on|opens soon|not open for|paused while|not available yet|isn'?t available on this device|not on air/i],
  ['system jargon', /server-authoritative|first-party|fail[- ]closed|entitlement|ledger|idempot|webhook|payload|endpoint|schema|\bflag(ged)?-gated\b|kill switch|\bstub(bed)?\b|operator-entered|facilitator/i],
  ['dev voice', /\bawaits\b|chefs are firing up|nothing listed yet|no .* recorded for this run|wallet sync|\bsync is live\b|\bdev-only\b|\bdebug\b|\bTODO\b|\bFIXME\b/i],
  ['id-like label', /\b(PRQ|LC|XP|KO|EVA|STR)\b\s*[—·:-]\s*(NOT MEASURED|—)/],
];
function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { if (['api', 'dev', 'admin', 'node_modules'].includes(e)) continue; walk(p, out); continue; }
    if (!/\.(tsx|json)$/.test(e) || /\.test\./.test(e)) continue;
    out.push(p);
  }
  return out;
}
const files = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'components')), ...walk(join(ROOT, 'messages'))];
const hits: Record<string, string[]> = {}; const counts: Record<string, number> = {};
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.startsWith('import ')) return;
    // only text a player can read: a quoted string with a space in it, or JSX text
    const strings = [...line.matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'|"([^"\\]*(?:\\.[^"\\]*)*)"|`([^`]*)`|>([^<>{}]{4,})</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]).filter((s) => s && /\s/.test(s) && !/^[a-z0-9\-:/\[\]#.%() ]+$/.test(s));
    for (const s of strings) for (const [name, re] of PATTERNS) if (re.test(s)) {
      (hits[name] ??= []).push(`- \`${relative(ROOT, f)}:${i + 1}\` — ${s.trim().slice(0, 150)}`);
      counts[name] = (counts[name] ?? 0) + 1;
    }
  });
}
const L = ['# Copy scan (scripts/probes/quality-audit/copy-scan.mts)', '', 'Candidates only. Admin, dev and API files are left out.', ''];
for (const [name] of PATTERNS) { L.push(`## ${name} — ${counts[name] ?? 0}`, '', ...(hits[name] ?? []).slice(0, 400), ''); }
const text = L.join('\n');
if (OUT) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, 'copy-list.md'), text); }
console.log(Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join('\n'));
