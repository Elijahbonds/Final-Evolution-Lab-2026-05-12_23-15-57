// QUALITY-PLAN Q2, the second pass (2026-12-29): a hand-written colour CLASS -> the token that carries the IDENTICAL value.
// ../quality-audit/see-through-codemod.mts did the see-through white / black scale; this is the same program with one more
// kind of rename: an arbitrary hex class whose hex IS a token's hex (text-[#00E5FF] -> text-fel-cyan, border-[#00E5FF]/45 ->
// border-fel-cyan/45, bg-[#050505] -> bg-fel-bg). A hex that is no token's value has no rename and is left alone; nothing
// is rounded to a neighbour. Role tokens whose NAME would mislead on a page (them, info, focus, muscle: the HUD's rival side,
// the HUD's quiet read, the focus ring, the working muscle) are never used as a rename target.
//
//   npx tsx scripts/probes/quality-p6/exact-token-codemod.mts [--write] [--held=<file>] [--skip=<path,path>] [--open=<path,dir/>] [--unpin=<path,path>]
//
// THE SAFETY RULE, unchanged. Tailwind 3.3 writes classes of one property in class-name order, and on one element the later
// rule wins whatever order the classes were typed in (STYLE_GUIDE.md section 1, "The trap"). A rename moves a class in that
// order, so a class is renamed ONLY where no class it can meet on its element changes sides. Every class in the tree, old and
// new, is compiled once with the app's own config; "which wins" is read from the CSS, and a rename whose new class does not
// compile to exactly the declarations of its old class stops the run (NOT EXACT).
//
//   what a class can meet   - a className on an HTML element whose whole value is spelled out (strings, `${cond ? 'a' : 'b'}`,
//                             cn(...) of those): the other classes in that value, minus the other branch of its own ternary;
//                           - anything else (a class held in a constant, passed to a component, joined to a variable):
//                             every class anywhere in the file.
//   what counts as meeting  the same variants and !important, and at least one CSS property in common, with different
//                           declarations (two classes that write the same thing cannot change the picture).
//   held back               a class whose rename would change sides against one of those; the check runs until nothing moves.
//
// What it cannot see: a component in ANOTHER file that joins a caller's className to its own colours without tailwind-merge.
// The before / after pictures and computed styles are the check for that (./shots.mts, ./compare.mts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import loadConfig from 'tailwindcss/loadConfig';
import ts from 'typescript';
import type { Config } from 'tailwindcss';
import * as tokensModule from '../../../lib/design/tokens';
import type { SeeThroughFamily } from '../../../lib/design/tokens';

// (a .ts module read from a .mts one arrives as CommonJS under tsx: its exports are on `default`)
const { SEE_THROUGH, SEE_THROUGH_USE, TAILWIND_FEL } = ((tokensModule as unknown as { default?: typeof tokensModule }).default ?? tokensModule);

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const WRITE = process.argv.includes('--write');
const HELD_OUT = arg('held');

/** Areas left alone, each for a stated reason. */
const SKIP_AREAS: Record<string, string> = {
  'components/games/': 'the game hosts are phase 3 of docs/QUALITY-PLAN.md (Q2: "game hosts in phase 3")',
  'components/closet/': 'the Closet is being rebuilt on another branch (docs/OWNER-DECISIONS.md, "The clothes and the Closet", 2026-12-26)',
};
/** Files whose class text a test pins word for word (the test is the reason; neither is edited). */
const PINNED: Record<string, string> = {
  'components/coach-store/book-form.tsx': 'components/coach-store/book-form-terms.test.tsx (the terms notice element)',
  'components/controller-link/controller-page.tsx': 'components/controller-link/controller-page.test.tsx and .roomstate.test.tsx (the page byte for byte)',
  'components/adventure/DialogueBox.tsx': 'components/games/touch-targets.test.tsx (SKIP as before)',
  'components/workout-view.tsx': 'components/games/touch-targets.test.tsx (the two tick lines)',
  'components/soundtrack/soundtrack-dock.tsx': 'components/soundtrack/soundtrack-dock.test.ts (the strip)',
  'components/shell/tab-bar.tsx': "components/soundtrack/soundtrack-dock.test.ts (the tab bar's fixed glass)",
  'components/coach-business/highlight-consent.tsx': 'tests/coach-words/notices.test.tsx (consent wording, an approved notice)',
  'app/consent/guardian/page.tsx': 'tests/every-screen/phase6.test.tsx (consent lines, approved notices)',
  'app/train/readiness/page.tsx': 'tests/every-screen/phase4.test.tsx (the "← Train" link)',
  'app/train/progress/page.tsx': 'tests/every-screen/phase4.test.tsx',
  'app/train/jumps/page.tsx': 'tests/every-screen/phase4.test.tsx',
  'app/train/velocity/page.tsx': 'tests/every-screen/phase4.test.tsx',
  'app/train/speed/page.tsx': 'tests/every-screen/phase4.test.tsx',
  'components/learn/learn-while-you-wait.tsx': 'tests/every-screen/phase7.test.tsx ("Next card")',
  'components/press/press-frame.tsx': 'tests/every-screen/phase9.test.tsx (the frame links)',
  'components/creator-platform/creator-frame.tsx': 'tests/every-screen/phase9.test.tsx (the frame links)',
};
/** QUALITY-PLAN phase 3 (2026-12-26): `--open=<file,file,dir/>` takes named files (or a folder, with its slash) out of a skipped
 *  area, so the game hosts can be converted a slice at a time as each moves onto the in-game kit. The safety rule is unchanged. */
const OPEN = (arg('open') ?? '').split(',').filter(Boolean);
/** `--unpin=<file,file>` opens a pinned file whose test has been RUN against the result (the test is never edited). */
const UNPIN = new Set((arg('unpin') ?? '').split(',').filter(Boolean));
const SKIP_FILES = new Set([...(arg('skip') ?? '').split(',').filter(Boolean), ...Object.keys(PINNED).filter((f) => !UNPIN.has(f))]);

/** raw class -> token class, for the bare utility (variants are carried over untouched). */
const SEE = new Map<string, string>();
for (const f of Object.keys(SEE_THROUGH) as SeeThroughFamily[]) {
  const { property, raw } = SEE_THROUGH_USE[f];
  for (const n of SEE_THROUGH[f].steps) SEE.set(`${property}-${raw}/${n}`, `${property}-fel-${f}-${n}`);
}
/** hex (lower case, six digits) -> the token of exactly that value. The first name wins (cyan before focus). */
const NO_TARGET = new Set(['them', 'info', 'focus', 'muscle']);
const BY_HEX = new Map<string, string>();
for (const [name, hex] of Object.entries(TAILWIND_FEL as Record<string, string>)) if (!NO_TARGET.has(name) && !BY_HEX.has(hex.toLowerCase())) BY_HEX.set(hex.toLowerCase(), name);
const six = (h: string): string => (h.length === 3 ? [...h].map((c) => c + c).join('') : h).toLowerCase();
const RENAME = {
  get(base: string): string | undefined {
    const see = SEE.get(base);
    if (see) return see;
    const m = /^(bg|text|border|from|to|via|ring|fill|stroke)-\[#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\](\/\d+)?$/.exec(base);
    if (!m) return undefined;
    const name = BY_HEX.get(`#${six(m[2]!)}`);
    return name ? `${m[1]}-fel-${name}${m[3] ?? ''}` : undefined;
  },
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'api' && e.name !== 'node_modules') walk(p, out); continue; }
    if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

interface Parsed { key: string; base: string; important: boolean; prefix: string }
/** `sm:hover:!bg-white/5` -> its variants (order-free key), the bare utility, and the text before it. */
function parse(tok: string): Parsed {
  const parts: string[] = []; let depth = 0; let cur = '';
  for (const ch of tok) {
    if (ch === '[') depth += 1; else if (ch === ']') depth -= 1;
    if (ch === ':' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  const important = cur.startsWith('!');
  const base = important ? cur.slice(1) : cur;
  return { key: [...parts].sort().join(':') + (important ? '!' : ''), base, important, prefix: tok.slice(0, tok.length - base.length) };
}

interface Occ { tok: string; next: string | null; start: number; line: number; node: ts.Node; root: ts.Node | null; renamed: boolean; why?: string; p: Parsed }
const CALLS = /^(cn|clsx|cx|twMerge|twJoin|classNames)$/;

/** A className value with nothing in it this file cannot read: strings, ternaries and cn() of strings. */
function closed(n: ts.Node | undefined): boolean {
  if (!n) return true;
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return true;
  if (n.kind === ts.SyntaxKind.NullKeyword || n.kind === ts.SyntaxKind.TrueKeyword || n.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isIdentifier(n)) return n.text === 'undefined';
  if (ts.isJsxExpression(n)) return closed(n.expression);
  if (ts.isParenthesizedExpression(n)) return closed(n.expression);
  if (ts.isTemplateExpression(n)) return n.templateSpans.every((s) => closed(s.expression));
  if (ts.isConditionalExpression(n)) return closed(n.whenTrue) && closed(n.whenFalse);
  if (ts.isBinaryExpression(n)) {
    const op = n.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return closed(n.right);
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.PlusToken) return closed(n.left) && closed(n.right);
    return false;
  }
  if (ts.isArrayLiteralExpression(n)) return n.elements.every((e) => closed(e));
  if (ts.isObjectLiteralExpression(n)) return n.properties.every((p) => ts.isPropertyAssignment(p) && (ts.isStringLiteral(p.name) || ts.isIdentifier(p.name) || ts.isNoSubstitutionTemplateLiteral(p.name)));
  if (ts.isCallExpression(n)) return ts.isIdentifier(n.expression) && CALLS.test(n.expression.text) && n.arguments.every((a) => closed(a));
  return false;
}

/** Components that hand `className` to ONE element with no colour class of their own, so their className is as closed as an
 *  HTML element's: next/link's Link (its <a>) and the lucide-react icons (their <svg>, joined only to `lucide lucide-<name>`).
 *  Filled per file from its imports, so a local component that happens to be called Link is not taken for one. */
let PASS_THROUGH = new Set<string>();
function passThrough(sf: ts.SourceFile): Set<string> {
  const out = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.importClause) continue;
    const from = st.moduleSpecifier.text;
    if (from === 'next/link' && st.importClause.name) out.add(st.importClause.name.text);
    if (from === 'lucide-react' && st.importClause.namedBindings && ts.isNamedImports(st.importClause.namedBindings)) for (const e of st.importClause.namedBindings.elements) out.add(e.name.text);
  }
  return out;
}

/** The spelled-out className value on an HTML element this string sits in, or null (then the whole file is its scope). */
function closedRoot(n: ts.Node): ts.Node | null {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) {
      if (p.name.getText() !== 'className' || !p.initializer) return null;
      const tag = p.parent.parent.tagName;
      if (!ts.isIdentifier(tag) || !(/^[a-z]/.test(tag.text) || PASS_THROUGH.has(tag.text))) return null;
      return closed(p.initializer) ? p.initializer : null;
    }
    if (ts.isFunctionLike(p) || ts.isSourceFile(p)) return null;
  }
  return null;
}

/** Two strings under one closed root that can never be on the element together: the two branches of one ternary. */
function exclusive(a: ts.Node, b: ts.Node, root: ts.Node): boolean {
  const chain = (n: ts.Node) => { const c: ts.Node[] = []; for (let p: ts.Node | undefined = n; p && p !== root.parent; p = p.parent) c.push(p); return c; };
  const ca = chain(a); const cb = new Set(chain(b));
  let below: ts.Node | null = null;
  for (const n of ca) {
    if (cb.has(n)) {
      if (!ts.isConditionalExpression(n) || !below) return false;
      const inTrue = (x: ts.Node) => { for (let p: ts.Node | undefined = x; p && p !== n; p = p.parent) if (p === n.whenTrue) return true; return false; };
      const inFalse = (x: ts.Node) => { for (let p: ts.Node | undefined = x; p && p !== n; p = p.parent) if (p === n.whenFalse) return true; return false; };
      return (inTrue(a) && inFalse(b)) || (inFalse(a) && inTrue(b));
    }
    below = n;
  }
  return false;
}

function occurrences(abs: string, src: string): Occ[] {
  const sf = ts.createSourceFile(abs, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Occ[] = [];
  PASS_THROUGH = passThrough(sf);
  const visit = (n: ts.Node) => {
    let open: [boolean, boolean] | null = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) open = [false, false];
    else if (ts.isTemplateHead(n)) open = [false, true];
    else if (ts.isTemplateMiddle(n)) open = [true, true];
    else if (ts.isTemplateTail(n)) open = [true, false];
    if (open) {
      const from = n.getStart(sf) + 1;
      const to = n.getEnd() - (open[1] ? 2 : 1);
      const raw = src.slice(from, to);
      const root = closedRoot(n);
      for (const m of raw.matchAll(/\S+/g)) {
        const t = m[0];
        if (/[{}`$;\\'"]/.test(t) || t.length > 120 || !/[-:[/]/.test(t)) continue;
        if ((m.index === 0 && open[0]) || (m.index! + t.length === raw.length && open[1])) continue;   // glued to a ${}
        const p = parse(t);
        const to2 = RENAME.get(p.base);
        out.push({ tok: t, next: to2 ? p.prefix + to2 : null, start: from + m.index!, line: sf.getLineAndCharacterOfPosition(from + m.index!).line + 1, node: n, root, renamed: !!to2, p });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

// ── read the tree ────────────────────────────────────────────────────────────────────────────────────────────────────
const files = [...walk(path.join(APP, 'app')), ...walk(path.join(APP, 'components'))];
const perFile = new Map<string, { src: string; occ: Occ[] }>();
const skippedArea: Record<string, number> = {}; let skippedPinned = 0;
for (const abs of files) {
  const rel = path.relative(APP, abs);
  const src = fs.readFileSync(abs, 'utf8');
  const area = OPEN.some((o) => rel === o || (o.endsWith('/') && rel.startsWith(o))) ? undefined : Object.keys(SKIP_AREAS).find((a) => rel.startsWith(a));
  if (area || SKIP_FILES.has(rel)) {
    const n = occurrences(abs, src).filter((o) => o.next).length;
    if (area) skippedArea[area] = (skippedArea[area] ?? 0) + n; else skippedPinned += n;
    continue;
  }
  const occ = occurrences(abs, src);
  if (occ.some((o) => o.next)) perFile.set(rel, { src, occ });
}

// ── compile every class once, old names and new, and read the order and the declarations from the CSS ────────────────
const all = new Set<string>();
for (const { occ } of perFile.values()) for (const o of occ) { all.add(o.tok); if (o.next) all.add(o.next); }
const config = loadConfig(path.join(APP, 'tailwind.config.ts')) as Config;
const css = (await postcss([tailwind({ ...config, content: [{ raw: [...all].join(' '), extension: 'html' }] })]).process('@tailwind utilities;', { from: undefined })).root;
interface Rule { pos: number; props: Set<string>; decl: string }
const rules = new Map<string, Rule>();
let pos = 0;
css.walkRules((r) => {
  pos += 1;
  if (r.parent && r.parent.type === 'atrule' && /keyframes/.test((r.parent as postcss.AtRule).name)) return;
  for (const sel of r.selectors) {
    for (const m of sel.matchAll(/\.((?:\\.|[\w-])+)/g)) {
      const cls = m[1]!.replace(/\\(.)/g, '$1');
      if (!all.has(cls)) continue;
      // the class must be the subject of the selector (divide-* and space-* style the element's children, not it)
      const tail = sel.slice(m.index! + m[0].length).replace(/\([^)]*\)|\[[^\]]*\]/g, '');
      if (/[\s>~+]/.test(tail)) continue;
      const e = rules.get(cls) ?? { pos, props: new Set<string>(), decl: '' };
      r.walkDecls((d) => { e.props.add(d.prop.replace(/^border-(top|right|bottom|left|inline-start|inline-end|block-start|block-end|inline|block)-color$/, 'border-color')); e.decl += `${d.prop}:${d.value}${d.important ? '!' : ''};`; });
      rules.set(cls, e);
    }
  }
});

// the rename is exact, or it is not a rename: every new class writes exactly what its old class writes
const inexact = [...all].filter((t) => { const p = parse(t); const to = RENAME.get(p.base); return to && rules.get(t)?.decl !== rules.get(p.prefix + to)?.decl; });
if (inexact.length) { console.error('NOT EXACT (a token does not compile to its raw class):', inexact.slice(0, 20)); process.exit(1); }

const meets = (a: string, pa: Parsed, b: string, pb: Parsed): boolean => {
  if (a === b || pa.key !== pb.key) return false;
  const ra = rules.get(a); const rb = rules.get(b);
  if (!ra || !rb || ra.decl === rb.decl) return false;
  for (const p of ra.props) if (rb.props.has(p)) return true;
  return false;
};
const side = (a: string, b: string): number => Math.sign(rules.get(a)!.pos - rules.get(b)!.pos);

// ── hold back until nothing changes sides ────────────────────────────────────────────────────────────────────────────
for (const [, { occ }] of perFile) {
  const byRoot = new Map<ts.Node, Occ[]>();
  for (const o of occ) if (o.root) byRoot.set(o.root, [...(byRoot.get(o.root) ?? []), o]);
  for (let moved = true; moved;) {
    moved = false;
    for (const x of occ) {
      if (!x.renamed) continue;
      const others = x.root ? byRoot.get(x.root)!.filter((y) => y !== x && !exclusive(x.node, y.node, x.root!)) : occ;
      for (const y of others) {
        if (y === x || !meets(x.tok, x.p, y.tok, y.p)) continue;
        if (x.p.prefix !== y.p.prefix) { x.renamed = false; x.why = `${y.tok} (L${y.line}): the same variants in another order`; moved = true; break; }
        const yNow = y.renamed ? y.next! : y.tok;
        if (side(x.tok, y.tok) !== side(x.next!, yNow)) { x.renamed = false; x.why = `${yNow} (L${y.line})${x.root ? '' : ' [file scope]'}`; moved = true; break; }
      }
    }
  }
}

// ── report, and write ────────────────────────────────────────────────────────────────────────────────────────────────
let renamed = 0; let held = 0; let touched = 0;
const heldLines: string[] = []; const byClass = new Map<string, number>(); const heldBy = new Map<string, number>();
for (const [rel, { src, occ }] of perFile) {
  const todo = occ.filter((o) => o.next);
  const go = todo.filter((o) => o.renamed).sort((a, b) => b.start - a.start);
  for (const o of todo.filter((x) => !x.renamed)) {
    held += 1; heldLines.push(`${rel}:${o.line}  ${o.tok}  <-  ${o.why}`);
    const against = parse(o.why!.split(' ')[0]!).base.replace(/\/\d+$/, '').replace(/-\d+$/, '');
    heldBy.set(against, (heldBy.get(against) ?? 0) + 1);
  }
  renamed += go.length;
  for (const o of go) byClass.set(o.p.base, (byClass.get(o.p.base) ?? 0) + 1);
  if (!go.length) continue;
  touched += 1;
  if (WRITE) { let s = src; for (const o of go) s = s.slice(0, o.start) + o.next + s.slice(o.start + o.tok.length); fs.writeFileSync(path.join(APP, rel), s); }
}
console.log(`${WRITE ? 'renamed' : 'would rename'} ${renamed} classes in ${touched} files; held back ${held}; in skipped areas ${JSON.stringify(skippedArea)}; in pinned files ${skippedPinned}`);
console.log('held back, by the class it would change sides against:', [...heldBy.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).join('  '));
if (HELD_OUT) { fs.writeFileSync(HELD_OUT, heldLines.join('\n') + '\n'); console.log('held-back list:', HELD_OUT); }
