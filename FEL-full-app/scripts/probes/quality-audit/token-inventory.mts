// QUALITY AUDIT (docs/QUALITY-PLAN.md): how much of the screens' styling goes through the design system.
// Read-only. Counts, over app/** and components/** (*.tsx, no tests, no app/dev, no app/api):
//   - colours: hex literals and arbitrary Tailwind colours against fel-* token classes
//   - type: distinct text sizes (text-[Npx] and the Tailwind steps), font-mono uses, TYPE.* role uses
//   - radii, shadows, button and card sources (the kit in components/ui/fel against raw <button className=...>)
// and ranks the top-level areas by how far each is from the system.
// Run: npx tsx scripts/probes/quality-audit/token-inventory.mts [outDir]
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const OUT = process.argv[2];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { if (e === 'api' || e === 'node_modules') continue; walk(p, out); continue; }
    if (!/\.tsx$/.test(e) || /\.test\.tsx$/.test(e)) continue;
    out.push(p);
  }
  return out;
}
const files = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'components'))];

const area = (f: string): string => {
  const r = relative(ROOT, f).split('/');
  if (r[0] === 'app') return r.length > 2 ? `app/${r[1]}` : 'app/(root)';
  return `components/${r.length > 2 ? r[1] : '(root)'}`;
};

interface Row { files: number; lines: number; hex: number; arbColor: number; whiteAlpha: number; felColor: number; textPx: number; twText: number; typeRole: number; mono: number; rawButton: number; kit: number; arbRadius: number; shadowArb: number; inlineStyle: number }
const blank = (): Row => ({ files: 0, lines: 0, hex: 0, arbColor: 0, whiteAlpha: 0, felColor: 0, textPx: 0, twText: 0, typeRole: 0, mono: 0, rawButton: 0, kit: 0, arbRadius: 0, shadowArb: 0, inlineStyle: 0 });
const rows = new Map<string, Row>();
const distinct = { hex: new Map<string, number>(), textPx: new Map<string, number>(), twText: new Map<string, number>(), radius: new Map<string, number>(), shadow: new Map<string, number>(), font: new Map<string, number>(), tracking: new Map<string, number>() };
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const count = (s: string, re: RegExp, each?: (m: RegExpMatchArray) => void): number => { let n = 0; for (const m of s.matchAll(re)) { n += 1; each?.(m); } return n; };
const perFile: { file: string; score: number; hex: number; textPx: number; mono: number; rawButton: number }[] = [];

for (const f of files) {
  const s = readFileSync(f, 'utf8');
  const a = area(f);
  const r = rows.get(a) ?? blank(); rows.set(a, r);
  r.files += 1; r.lines += s.split('\n').length;
  const hex = count(s, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g, (m) => bump(distinct.hex, m[0].toLowerCase()));
  const arb = count(s, /\b(?:bg|text|border|from|to|via|ring|fill|stroke|shadow)-\[(?:#|rgb|hsl)[^\]]*\]/g);
  const wa = count(s, /\b(?:bg|text|border)-(?:white|black)\/\d+/g);
  const fel = count(s, /\b(?:bg|text|border|from|to|via|ring)-fel-[a-z0-9-]+/g);
  const px = count(s, /\btext-\[(\d+(?:\.\d+)?)(px|rem)\]/g, (m) => bump(distinct.textPx, `${m[1]}${m[2]}`));
  const tw = count(s, /\btext-(xs|sm|base|lg|xl|[2-9]xl)\b/g, (m) => bump(distinct.twText, m[1]));
  const role = count(s, /\bTYPE\.(display|title|heading|body|small|label)\b/g);
  const mono = count(s, /\bfont-mono\b/g);
  count(s, /\bfont-(sans|display|mono|serif|\[[^\]]+\])/g, (m) => bump(distinct.font, m[1]));
  count(s, /\btracking-(\[[^\]]+\]|[a-z]+)/g, (m) => bump(distinct.tracking, m[1]));
  const rawBtn = count(s, /<button\b/g);
  const kit = count(s, /from ['"]@\/components\/ui\/fel['"]|from ['"]@\/components\/ui\/fel\/[^'"]+['"]/g);
  const rad = count(s, /\brounded(?:-[trbl]{1,2})?-(\[[^\]]+\]|none|sm|md|lg|xl|2xl|3xl|full)\b|\brounded\b(?!-)/g, (m) => bump(distinct.radius, m[1] ?? 'DEFAULT'));
  const sh = count(s, /\bshadow-(\[[^\]]+\]|sm|md|lg|xl|2xl|inner|none)\b/g, (m) => bump(distinct.shadow, m[1].startsWith('[') ? '[arbitrary]' : m[1]));
  const shArb = count(s, /\bshadow-\[[^\]]+\]/g);
  const inl = count(s, /style=\{\{/g);
  r.hex += hex; r.arbColor += arb; r.whiteAlpha += wa; r.felColor += fel; r.textPx += px; r.twText += tw; r.typeRole += role; r.mono += mono;
  r.rawButton += rawBtn; r.kit += kit; r.arbRadius += rad; r.shadowArb += shArb; r.inlineStyle += inl;
  perFile.push({ file: relative(ROOT, f), score: hex + arb + px + mono, hex: hex + arb, textPx: px, mono, rawButton: rawBtn });
}

const top = (m: Map<string, number>, n = 40) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}×${v}`).join('  ');
const tot = blank(); for (const r of rows.values()) for (const k of Object.keys(tot) as (keyof Row)[]) tot[k] += r[k];
const L: string[] = [];
L.push('# Design-token inventory (scripts/probes/quality-audit/token-inventory.mts)', '');
L.push(`Files scanned: ${tot.files} .tsx (${tot.lines} lines) under app/ and components/, tests and app/api left out.`, '');
L.push('## Totals', '');
L.push(`- hex colour literals: **${tot.hex}** (${distinct.hex.size} distinct values)`);
L.push(`- arbitrary Tailwind colours (bg-[#…], text-[rgb…]): **${tot.arbColor}**`);
L.push(`- white/black alpha classes (text-white/50 …): **${tot.whiteAlpha}**`);
L.push(`- fel-* token colour classes: **${tot.felColor}**`);
L.push(`- token share of colour classes: **${(100 * tot.felColor / (tot.felColor + tot.arbColor + tot.whiteAlpha)).toFixed(0)} %**`);
L.push(`- text-[Npx] uses: **${tot.textPx}** (${distinct.textPx.size} distinct sizes); Tailwind text-* steps: **${tot.twText}** (${distinct.twText.size} steps); TYPE.<role> uses: **${tot.typeRole}**`);
L.push(`- type-scale share of sized text: **${(100 * tot.typeRole / (tot.typeRole + tot.textPx + tot.twText)).toFixed(0)} %**`);
L.push(`- font-mono uses: **${tot.mono}**`);
L.push(`- raw <button> elements: **${tot.rawButton}**; files importing the kit (components/ui/fel): **${tot.kit}**`);
L.push(`- distinct radii: ${distinct.radius.size}; distinct shadow forms: ${distinct.shadow.size}; arbitrary shadows: ${tot.shadowArb}; inline style={{}}: ${tot.inlineStyle}`, '');
L.push('## Distinct values', '');
L.push(`text-[N]: ${top(distinct.textPx, 60)}`, '', `Tailwind text steps: ${top(distinct.twText)}`, '', `fonts: ${top(distinct.font)}`, '', `radii: ${top(distinct.radius)}`, '', `shadows: ${top(distinct.shadow)}`, '', `tracking: ${top(distinct.tracking, 30)}`, '', `top hex: ${top(distinct.hex, 50)}`, '');
L.push('## By area (sorted by off-system uses: hex + arbitrary colour + text-[N] + font-mono)', '');
L.push('| area | files | lines | hex | arb colour | white/black α | fel-* | text-[N] | tw text | TYPE.role | mono | raw button | kit imports |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const [a, r] of [...rows.entries()].sort((x, y) => (y[1].hex + y[1].arbColor + y[1].textPx + y[1].mono) - (x[1].hex + x[1].arbColor + x[1].textPx + x[1].mono))) {
  L.push(`| ${a} | ${r.files} | ${r.lines} | ${r.hex} | ${r.arbColor} | ${r.whiteAlpha} | ${r.felColor} | ${r.textPx} | ${r.twText} | ${r.typeRole} | ${r.mono} | ${r.rawButton} | ${r.kit} |`);
}
L.push('', '## The 40 files furthest from the system', '', '| file | hex+arb | text-[N] | mono | raw button |', '|---|---|---|---|---|');
for (const p of perFile.sort((a, b) => b.score - a.score).slice(0, 40)) L.push(`| ${p.file} | ${p.hex} | ${p.textPx} | ${p.mono} | ${p.rawButton} |`);
const text = L.join('\n') + '\n';
if (OUT) { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, 'token-inventory.md'), text); }
console.log(text);
