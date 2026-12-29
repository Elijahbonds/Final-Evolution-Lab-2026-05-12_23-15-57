// QUALITY-PLAN Q23 (2026-12-29): no line over 200 characters. A FORMATTING-ONLY rewrite, proven per file.
//   npx tsx scripts/probes/quality-p5/wrap-long-lines.mts <file.ts> [...files] [--write] [--skip=<file of line texts to leave>]
// What it does to a line over LIMIT:
//   - a line that is only a `//` comment is wrapped at a space into more `//` lines at the same indent;
//   - a code line's trailing `//` comment moves to its own line(s) above the code when the two do not fit on one line;
//   - the code is broken after a `;`, a `,`, a `{`, a `&&`, a `||` or a `??` (never inside a string, a template or a regex: the
//     break points are token ends read from the TypeScript syntax tree), the rest carried on at the indent plus two spaces.
//     None of those tokens can end a statement by themselves, so automatic semicolon insertion cannot change the program.
//   - a line with a directive comment (eslint-disable, @ts-, istanbul, prettier) is left alone and reported.
// THE PROOF, run for every file before anything is written: the file is compiled with comments and whitespace removed
// (esbuild, minifyWhitespace) before and after, and the two outputs must be byte-identical. If they differ, nothing is written.
import ts from 'typescript';
import { transformSync } from 'esbuild';
import fs from 'node:fs';

export const LIMIT = 200;
const BREAK_AFTER = new Set([ts.SyntaxKind.SemicolonToken, ts.SyntaxKind.CommaToken, ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);
const NO_BREAK_INSIDE = new Set([ts.SyntaxKind.TemplateExpression, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TaggedTemplateExpression, ts.SyntaxKind.JsxElement, ts.SyntaxKind.JsxSelfClosingElement, ts.SyntaxKind.JsxFragment]);
const DIRECTIVE = /eslint-|@ts-|istanbul|prettier-|c8 ignore|v8 ignore|#region|#endregion|webpack[A-Z]|@vite-ignore/;

/** The program with comments and layout removed: equal strings mean the same program. */
export const stripped = (src: string, file = 'x.ts'): string => transformSync(src, { loader: file.endsWith('x') ? 'tsx' : 'ts', minifyWhitespace: true, legalComments: 'none' }).code;

function wrapWords(text: string, width: number): string[] {
  const out: string[] = []; let cur = '';
  for (const w of text.split(' ')) {
    if (cur && (cur.length + 1 + w.length) > width) { out.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out;
}

export function wrapSource(src: string, file = 'x.ts', skip: ReadonlySet<string> = new Set()): { out: string; left: { line: number; why: string; len: number }[]; changed: number } {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const breaks: number[] = [];   // file offsets after which a line may be broken
  const visit = (n: ts.Node, blocked: boolean) => {
    const b = blocked || NO_BREAK_INSIDE.has(n.kind);
    const kids = n.getChildren(sf);
    if (kids.length === 0) { if (!b && BREAK_AFTER.has(n.kind)) breaks.push(n.getEnd()); return; }
    for (const k of kids) visit(k, b);
  };
  visit(sf, false);
  const breakSet = new Set(breaks);
  // every `//` comment's start offset, from the scanner's own trivia (so a `//` inside a string is never taken for one)
  const commentStart = new Map<number, number>();   // line index -> offset of the trailing // comment
  const lineStarts = sf.getLineStarts();
  const seen = new Set<number>();
  const noteComments = (pos: number) => {
    for (const r of [...(ts.getLeadingCommentRanges(src, pos) ?? []), ...(ts.getTrailingCommentRanges(src, pos) ?? [])]) {
      if (seen.has(r.pos) || r.kind !== ts.SyntaxKind.SingleLineCommentTrivia) continue;
      seen.add(r.pos); commentStart.set(sf.getLineAndCharacterOfPosition(r.pos).line, r.pos);
    }
  };
  const visitC = (n: ts.Node) => { noteComments(n.getFullStart()); noteComments(n.getEnd()); for (const k of n.getChildren(sf)) visitC(k); };
  visitC(sf);

  const lines = src.split('\n');
  const outLines: string[] = [];
  const left: { line: number; why: string; len: number }[] = [];
  let changed = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length <= LIMIT) { outLines.push(line); continue; }
    if (skip.has(line)) { outLines.push(line); left.push({ line: i + 1, why: 'held by a test that quotes it', len: line.length }); continue; }
    const start = lineStarts[i];
    const indent = /^[ \t]*/.exec(line)![0];
    const cAbs = commentStart.get(i);
    const cCol = cAbs === undefined ? -1 : cAbs - start;
    const comment = cCol >= 0 ? line.slice(cCol) : '';
    if (comment && DIRECTIVE.test(comment)) { outLines.push(line); left.push({ line: i + 1, why: 'directive comment', len: line.length }); continue; }
    // a line inside a block comment or a template (no code tokens start on it and it is not a // line): leave
    const code = (cCol >= 0 ? line.slice(0, cCol) : line).replace(/[ \t]+$/, '');
    if (code.trim() === '') {
      if (!comment) { outLines.push(line); left.push({ line: i + 1, why: 'not code and not a // comment', len: line.length }); continue; }
      const body = comment.replace(/^\/\/+ ?/, ''); const lead = /^\/\/+ ?/.exec(comment)![0];
      const parts = wrapWords(body, LIMIT - indent.length - lead.length);
      if (parts.some((p) => indent.length + lead.length + p.length > LIMIT)) { outLines.push(line); left.push({ line: i + 1, why: 'a comment word longer than the limit', len: line.length }); continue; }
      for (const p of parts) outLines.push(`${indent}${lead}${p}`);
      changed++; continue;
    }
    // is this line's first character inside a multi-line token (a template or block comment carried from above)?
    const tokAtStart = ts.getTokenAtPosition(sf, start + indent.length);
    if (tokAtStart.getStart(sf) < start && tokAtStart.getChildCount(sf) === 0) { outLines.push(line); left.push({ line: i + 1, why: 'inside a multi-line token', len: line.length }); continue; }
    // break the code
    const pieces: string[] = [];
    let from = 0; let ok = true;
    const cont = `${indent}  `;
    while (true) {
      const pre = pieces.length === 0 ? '' : cont;
      const rest = code.slice(from).replace(/^[ \t]+/, '');
      const restStartCol = code.length - rest.length;   // column in `code` where `rest` starts
      const first = pieces.length === 0 ? code.slice(from) : rest;
      if (pre.length + first.length <= LIMIT) { pieces.push(pre + first); break; }
      const base = pieces.length === 0 ? from : restStartCol;
      const room = LIMIT - pre.length;
      let best = -1; let bestSemi = -1;
      for (let col = base + 1; col <= base + room && col < code.length; col++) {
        if (!breakSet.has(start + col)) continue;
        best = col; if (code[col - 1] === ';') bestSemi = col;
      }
      let pick = bestSemi > base + room / 2 ? bestSemi : best;
      if (pick < 0) {
        // nothing inside the limit (a long string or template): take the first break after it, so only that piece stays long
        for (let col = base + room + 1; col < code.length; col++) if (breakSet.has(start + col)) { pick = col; break; }
        if (pick < 0) { if (pieces.length === 0) ok = false; else pieces.push(pre + first); break; }
      }
      pieces.push(pre + code.slice(base, pick));
      from = pick;
    }
    if (!ok) {
      // the code cannot be broken; can the comment alone make it fit?
      if (comment && code.length <= LIMIT) {
        const body = comment.replace(/^\/\/+ ?/, ''); const lead = /^\/\/+ ?/.exec(comment)![0];
        const parts = wrapWords(body, LIMIT - indent.length - lead.length);
        if (!parts.some((p) => indent.length + lead.length + p.length > LIMIT)) { for (const p of parts) outLines.push(`${indent}${lead}${p}`); outLines.push(code); changed++; continue; }
      }
      outLines.push(line); left.push({ line: i + 1, why: 'no safe break point within the limit (a long string or template)', len: line.length }); continue;
    }
    if (comment) {
      const gap = line.slice(code.length, cCol);
      const last = pieces[pieces.length - 1];
      if (last.length + gap.length + comment.length <= LIMIT) pieces[pieces.length - 1] = last + gap + comment;
      else {
        const body = comment.replace(/^\/\/+ ?/, ''); const lead = /^\/\/+ ?/.exec(comment)![0];
        const parts = wrapWords(body, LIMIT - indent.length - lead.length);
        if (parts.some((p) => indent.length + lead.length + p.length > LIMIT)) { outLines.push(line); left.push({ line: i + 1, why: 'a comment word longer than the limit', len: line.length }); continue; }
        for (const p of parts) outLines.push(`${indent}${lead}${p}`);
      }
    }
    for (const p of pieces) { outLines.push(p); if (p.length > LIMIT) left.push({ line: i + 1, why: 'a piece with no safe break point (a long string or template)', len: p.length }); }
    changed++;
  }
  return { out: outLines.join('\n'), left, changed };
}

if (process.argv[1] && process.argv[1].endsWith('wrap-long-lines.mts')) {
  const write = process.argv.includes('--write');
  const skipArg = process.argv.find((a) => a.startsWith('--skip='))?.slice(7);
  const skip = new Set(skipArg && fs.existsSync(skipArg) ? fs.readFileSync(skipArg, 'utf8').split('\n').filter((l) => l.length > LIMIT) : []);
  for (const file of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
    const src = fs.readFileSync(file, 'utf8');
    const before = src.split('\n').filter((l) => l.length > LIMIT).length;
    const { out, left, changed } = wrapSource(src, file, skip);
    const same = stripped(src, file) === stripped(out, file);
    const after = out.split('\n').filter((l) => l.length > LIMIT).length;
    console.log(`${file}: over ${LIMIT}: ${before} -> ${after}; lines rewritten ${changed}; lines ${src.split('\n').length} -> ${out.split('\n').length}; compiled output identical: ${same}`);
    for (const l of left) console.log(`   left  line ${l.line} (${l.len} chars): ${l.why}`);
    if (!same) { console.log('   NOT WRITTEN: the compiled output differs'); process.exitCode = 1; continue; }
    if (write) fs.writeFileSync(file, out);
  }
}
