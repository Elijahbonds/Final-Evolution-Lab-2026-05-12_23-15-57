// QUALITY-PLAN Q16, the typewriter face: every `font-mono` outside games and tools, with the element it sits on and what that
// element holds, so each use can be READ and sorted: does this place need columns of numbers to line up, or is it words?
//   npx tsx scripts/probes/quality-p6/mono-read.mts [--json=<file>] [--mark]
// The sort is deliberately narrow. A use is "words" ONLY when the element is an HTML element whose className is a plain string
// and whose children are literal text with no digit and no expression: a label, a kicker, a caption. Everything else (a
// number, a time, a code, a price, a key name, anything that comes from a variable) is kept on the typewriter face.
// --mark adds the marker class `fel-face-app` beside `font-mono` on the "words" uses (app/theme.css gives it a meaning only
// while ui.monoWords is on). lib/design/mono-allow.json is written by --json and held by tests/quality/mono-allow.test.ts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as scopeModule from '../../../lib/design/monoScope';

const { monoScope, monoHeld } = ((scopeModule as unknown as { default?: typeof scopeModule }).default ?? scopeModule);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const MARK = process.argv.includes('--mark');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'api' && e.name !== 'node_modules') walk(p, out); continue; }
    if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

export interface Use { file: string; line: number; kind: 'words' | 'figures' | 'unsorted'; why: string; tag: string; text: string; pos: number }
/** What marks a value as a figure, a time or a code when it comes from a variable (assumption: read from the 314 such uses on 2026-12-29). */
const FIGURE = /\d|[%×#]|score|count|clock|time|fmt\(|format|toFixed|\.length|code|url|link\b|rank|total|\.done|price|amount|balance|toLocale|Math\.|index|\+ 1|\bmin\b|sec|kcal|slug|EMAIL|qty|points|XP|value|\bleft\b|meters|shown|purse|stats\.|Ms\b|\.at\b|\.of\b|seat|\bP\{/i;
const uses: Use[] = [];
for (const abs of [...walk(path.join(APP, 'app')), ...walk(path.join(APP, 'components'))]) {
  const rel = path.relative(APP, abs);
  const src = fs.readFileSync(abs, 'utf8');
  if (!/\bfont-mono\b/.test(src) || monoScope(rel) !== 'page') continue;
  const sf = ts.createSourceFile(abs, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const icons = new Set<string>(); const links = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.importClause) continue;
    if (st.moduleSpecifier.text === 'next/link' && st.importClause.name) links.add(st.importClause.name.text);
    if (st.moduleSpecifier.text === 'lucide-react' && st.importClause.namedBindings && ts.isNamedImports(st.importClause.namedBindings)) for (const e of st.importClause.namedBindings.elements) icons.add(e.name.text);
  }
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      const from = n.getStart(sf);
      for (const m of n.getText(sf).matchAll(/(?<![\w:-])font-mono\b(?!-)/g)) {
        const pos = from + m.index!;
        const line = sf.getLineAndCharacterOfPosition(pos).line + 1;
        let kind: Use['kind'] = 'figures'; let why = 'not on an element this file spells out (a constant, a component, a joined class)'; let tag = '?'; let text = '';
        const attr = n.parent;
        const onClass = ts.isStringLiteral(n) && ts.isJsxAttribute(attr) && attr.name.getText(sf) === 'className';
        if (onClass && ts.isJsxOpeningElement(attr.parent.parent) && ts.isJsxElement(attr.parent.parent.parent)) {
          // the plain case: <tag className="... font-mono ...">literal words, with at most an icon</tag>
          const el = attr.parent.parent.parent; tag = attr.parent.parent.tagName.getText(sf);
          text = el.children.map((c) => c.getText(sf)).join('').replace(/\s+/g, ' ').trim();
          const cls = (n as ts.StringLiteral).text;
          const wordsOnly = el.children.every((c) => ts.isJsxText(c) || (ts.isJsxSelfClosingElement(c) && icons.has(c.tagName.getText(sf))));
          const said = el.children.filter((c) => ts.isJsxText(c)).map((c) => c.getText(sf)).join(' ');
          if (!(/^[a-z]/.test(tag) || links.has(tag))) { kind = 'unsorted'; why = `on a component (<${tag}>), not an element`; }
          else if (/^(code|pre|kbd|samp|input|textarea|select|table|thead|tbody|td|th|tr|time)$/.test(tag)) why = `a <${tag}>: code, a key, a field or a table`;
          else if (/\btabular-nums\b/.test(cls)) why = 'tabular numbers: a figure that lines up';
          else if (!wordsOnly) { if (FIGURE.test(text)) why = 'holds a figure, a time or a code from a variable'; else { kind = 'unsorted'; why = 'holds a value from a variable that reads as words'; } }
          else if (/\d/.test(said)) why = 'holds a digit';
          else if (!/[A-Za-z]{2}/.test(said)) why = 'holds no words (a symbol, a single key letter or nothing)';
          else { kind = 'words'; why = 'literal words only'; }
        } else if (onClass && ts.isJsxSelfClosingElement(attr.parent.parent)) {
          tag = attr.parent.parent.tagName.getText(sf);
          if (/^(input|textarea|select)$/.test(tag)) why = `a <${tag}>: a field`; else { kind = 'unsorted'; why = `a self-closing <${tag}>`; }
        } else { kind = 'unsorted'; }
        const held = monoHeld(rel);
        if (held && kind === 'words') { kind = 'unsorted'; why = `words, in a held file: ${held}`; }
        uses.push({ file: rel, line, kind, why, tag, text: text.slice(0, 110), pos });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

const words = uses.filter((u) => u.kind === 'words');
const n = (k: Use['kind']) => uses.filter((u) => u.kind === k).length;
console.log(`font-mono on pages outside games and tools: ${uses.length} uses in ${new Set(uses.map((u) => u.file)).size} files; words ${n('words')} (move with the switch); figures ${n('figures')} (the allow-list); unsorted ${n('unsorted')} (left as they are)`);
const byWhy = new Map<string, number>(); for (const u of uses) { const k = `${u.kind}: ${u.why.replace(/<[^>]+>/g, '<x>').replace(/: (a |the |drawn|licence).*$/, '')}`; byWhy.set(k, (byWhy.get(k) ?? 0) + 1); }
for (const [k, v] of [...byWhy].sort((a, b) => b[1] - a[1])) console.log(`  ${v}  ${k}`);
if (process.argv.includes('--list')) for (const u of uses) console.log(`${u.kind}\t${u.file}:${u.line}\t<${u.tag}>\t${u.text}`);

if (MARK) {
  let marked = 0;
  const byFile = new Map<string, Use[]>(); for (const u of words) byFile.set(u.file, [...(byFile.get(u.file) ?? []), u]);
  for (const [rel, list] of byFile) {
    let s = fs.readFileSync(path.join(APP, rel), 'utf8');
    for (const u of [...list].sort((a, b) => b.pos - a.pos)) {
      if (s.slice(u.pos, u.pos + 9) !== 'font-mono' || s.slice(u.pos + 9, u.pos + 22) === ' fel-face-app') continue;
      s = `${s.slice(0, u.pos + 9)} fel-face-app${s.slice(u.pos + 9)}`; marked += 1;
    }
    fs.writeFileSync(path.join(APP, rel), s);
  }
  console.log(`marked ${marked}`);
}
if (arg('json')) {
  const bucket = (k: Use['kind']) => { const o: Record<string, number> = {}; for (const u of uses.filter((x) => x.kind === k).sort((a, b) => a.file.localeCompare(b.file))) o[u.file] = (o[u.file] ?? 0) + 1; return o; };
  fs.writeFileSync(arg('json')!, JSON.stringify({ measured: new Date().toISOString().slice(0, 10), figures: bucket('figures'), words: bucket('words'), unsorted: bucket('unsorted') }, null, 1) + '\n');
}
