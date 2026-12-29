// QUALITY-PLAN Q23 (2026-12-29): which long lines of a source file do the tests QUOTE? Many scan tests read the hoops modes'
// source and match words on it, and a test that looks for two things on one line fails when the line is broken between them.
// Existing tests are not edited, so a line a test touches is left unbroken.
//   npx tsx scripts/probes/quality-p5/lines-tests-quote.mts <out.txt> <source.ts> [...sources]
// Reads every *.test.ts(x) and scripts/*-tests.ts that names one of the sources, takes every string (10+ characters), template
// piece and regex literal in it, wraps the source in memory, and adds to <out.txt> the text of every line over 200 characters
// where a string would be found fewer times, or a regex would match differently, after the wrap. Lines already in <out.txt>
// stay held, so the file can be grown by hand with lines a test failure names (a test that reads line by line).
// wrap-long-lines.mts --skip=<out.txt> then leaves those lines alone.
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { wrapSource } from './wrap-long-lines.mts';

const [out, ...sources] = process.argv.slice(2);
const names = sources.map((s) => path.basename(s).replace(/\.tsx?$/, ''));
const tests = execFileSync('grep', ['-rlE', names.join('|'), '--include=*.test.ts', '--include=*.test.tsx', '--include=*-tests.ts', 'lib', 'components', 'tests', 'app', 'scripts'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const strings = new Set<string>(); const regexes: RegExp[] = [];
for (const f of tests) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || n.kind === ts.SyntaxKind.TemplateHead || n.kind === ts.SyntaxKind.TemplateMiddle || n.kind === ts.SyntaxKind.TemplateTail) {
      const t = (n as ts.StringLiteral).text; if (t.length >= 10 && !t.includes('\n')) strings.add(t);
    } else if (n.kind === ts.SyntaxKind.RegularExpressionLiteral) {
      const m = /^\/(.*)\/([a-z]*)$/s.exec(n.getText(sf));
      if (m) { try { regexes.push(new RegExp(m[1], m[2].replace(/[gy]/g, ''))); } catch { /* a flag this runtime lacks */ } }
    }
    n.forEachChild(visit);
  };
  visit(sf);
}
const held: string[] = existsHeld(out);
function existsHeld(f: string): string[] { return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.length > 200) : []; }
const skip = new Set(held);
const count = (hay: string, needle: string) => hay.split(needle).length - 1;
const all = (r: RegExp, src: string): { at: number; text: string }[] => {
  const g = new RegExp(r.source, r.flags + 'g'); const o: { at: number; text: string }[] = []; let m: RegExpExecArray | null; let guard = 0;
  while ((m = g.exec(src)) && guard++ < 20000) { if (m[0].length === 0) { g.lastIndex++; continue; } o.push({ at: m.index, text: m[0] }); }
  return o;
};
for (const s of sources) {
  const src = fs.readFileSync(s, 'utf8'); const lines = src.split('\n');
  const wrapped = wrapSource(src, s, skip).out;
  const starts: number[] = []; { let p = 0; for (const l of lines) { starts.push(p); p += l.length + 1; } }
  const mark = new Set<number>();
  const cover = (at: number, len: number) => { let a = 0; { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= at) lo = mid; else hi = mid - 1; } a = lo; } for (let i = a; i < lines.length && starts[i] < at + len; i++) if (lines[i].length > 200) mark.add(i); };
  // a string the tests look for that the wrap would break: found fewer times after it
  for (const t of strings) {
    if (count(src, t) === count(wrapped, t)) continue;
    for (let at = src.indexOf(t); at >= 0; at = src.indexOf(t, at + 1)) cover(at, t.length);
  }
  // a regex whose matches the wrap would change (their number, or their text once runs of white space are made one space)
  const norm = (x: string) => x.replace(/\s+/g, ' ');
  for (const r of regexes) {
    const a = all(r, src), b = all(r, wrapped);
    const same = a.length === b.length && a.every((m, i) => m.text === b[i].text);
    if (same) continue;
    const bTexts = new Set(b.map((m) => m.text));
    for (const m of a) if (!bTexts.has(m.text)) cover(m.at, m.text.length);
    void norm;
  }
  let long = 0; lines.forEach((l) => { if (l.length > 200) long++; });
  for (const i of mark) if (!skip.has(lines[i])) { held.push(lines[i]); skip.add(lines[i]); }
  console.log(`${s}: ${long} lines over 200, ${[...mark].length} newly held because a test's string or regex would stop matching`);
}
fs.writeFileSync(out, held.join('\n') + '\n');
console.log(`${tests.length} test files read, ${strings.size} strings, ${regexes.length} regexes -> ${out} (${held.length} lines held)`);
