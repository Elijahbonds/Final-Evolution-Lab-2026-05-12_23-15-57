// QUALITY-PLAN Q15, hand-made buttons: every <button> on pages outside running games, read and sorted, and (with --swap) the
// plain ones in the named files moved onto the kit's button (components/ui/fel/kit-button.tsx) behind ui.kitButtons.
//   npx tsx scripts/probes/quality-p6/button-read.mts [--list] [--json=<file>] [--swap=<file,file,dir/>]
// A swap changes two things in the source and nothing else: the tag (<button ...> becomes <KitButton kit="primary" ...>) and
// the import. Every attribute, the handler, the label and the children stay as written, and with the switch at 0 KitButton
// renders <button> with exactly those attributes, so the markup is the markup of before.
// A button is "plain" (safe to swap) only when ALL of these hold; anything else is left and counted by its reason:
//   - its className is one plain string (no state written into the class), and it has no `style` unless it is a filled button
//     whose fill comes from data (the fill is kept as it is);
//   - it is not a toggle, a tab, a radio, a menu opener or a card (no aria-pressed / aria-selected / aria-checked /
//     aria-expanded / role, no block or grid layout of its own);
//   - it says something: its children hold words (an icon-only button is a different control);
//   - its file is not a money, legal, consent or age page (lib/ui/kitButtonScope.ts lists them) and not a game or a tool.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as scopeModule from '../../../lib/ui/kitButtonScope';

const { buttonScope, buttonHeld } = ((scopeModule as unknown as { default?: typeof scopeModule }).default ?? scopeModule);
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SWAP = (arg('swap') ?? '').split(',').filter(Boolean);
const inSwap = (rel: string) => SWAP.some((o) => rel === o || (o.endsWith('/') && rel.startsWith(o)));

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'api' && e.name !== 'node_modules') walk(p, out); continue; }
    if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}

type Kit = 'primary' | 'secondary' | 'quiet';
interface Btn { file: string; line: number; state: 'plain' | 'left' | 'held' | 'kit'; kit?: Kit; why: string; text: string; open: number; close: number | null }
const all: Btn[] = [];
let swapped = 0;

for (const abs of [...walk(path.join(APP, 'app')), ...walk(path.join(APP, 'components'))]) {
  const rel = path.relative(APP, abs);
  const src = fs.readFileSync(abs, 'utf8');
  if (!/<(button|KitButton)\b/.test(src) || buttonScope(rel) !== 'page') continue;
  const sf = ts.createSourceFile(abs, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const mine: Btn[] = [];
  const visit = (n: ts.Node) => {
    const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    if (open && open.tagName.getText(sf) === 'KitButton') mine.push({ file: rel, line: sf.getLineAndCharacterOfPosition(open.getStart(sf)).line + 1, state: 'kit', why: 'on the kit', text: '', open: 0, close: null });
    if (open && open.tagName.getText(sf) === 'button') {
      const attrs = new Map<string, ts.JsxAttribute>(); let spread = false;
      for (const a of open.attributes.properties) { if (ts.isJsxAttribute(a)) attrs.set(a.name.getText(sf), a); else spread = true; }
      const cls = attrs.get('className')?.initializer;
      const clsText = cls && ts.isStringLiteral(cls) ? cls.text : null;
      const kids = ts.isJsxElement(n) ? n.children : [];
      const said = kids.filter((c) => ts.isJsxText(c)).map((c) => c.getText(sf)).join(' ').replace(/\s+/g, ' ').trim();
      const text = kids.map((c) => c.getText(sf)).join('').replace(/\s+/g, ' ').trim().slice(0, 90);
      const held = buttonHeld(rel);
      let why = ''; let kit: Kit | undefined;
      if (held) why = `held file: ${held}`;
      else if (spread) why = 'takes spread props (its look is set somewhere else)';
      else if (clsText === null) why = cls ? 'its class is built from state (a toggle, a tab or a tone)' : 'no class of its own';
      else if (['aria-pressed', 'aria-selected', 'aria-checked', 'aria-expanded', 'aria-haspopup', 'role'].some((a) => attrs.has(a))) why = 'a toggle, a tab, a radio or an opener';
      else if (/(?:^|\s)(?:block|grid|flex-col|h-\[|w-\[|aspect-|absolute|fixed)(?:\s|$|\S)/.test(clsText) && !/inline-flex|(?:^|\s)flex(?:\s|$)/.test(clsText)) why = 'a card, a tile or a placed control, not a button shape';
      else if (/(?:^|\s)(?:absolute|fixed)(?:\s|$)/.test(clsText)) why = 'placed over something (a close mark, an overlay control)';
      else if (/(?:^|\s)(?:h|w|size)-(?:\d+|\[)/.test(clsText) && !/\bpx-/.test(clsText)) why = 'a fixed-size control (an icon button, a stepper)';
      else if (!/[A-Za-z]{2}/.test(said) && !kids.some((c) => ts.isJsxExpression(c) && c.expression && !ts.isJsxElement(c.expression))) why = 'no words (an icon or a symbol)';
      else if (!/[A-Za-z]{2}/.test(said) && /^\{[^{}]*\}$/.test(text) === false && !/['"`][^'"`]*[A-Za-z]{2}/.test(text)) why = 'no words of its own';
      else {
        const style = attrs.get('style');
        const filled = /(?:^|\s)bg-(?!transparent|white\/|black\/|fel-wash|fel-backdrop|fel-surface|fel-bg)[\w[#\]-]+(?:\s|$)/.test(clsText) && /(?:^|\s)text-(?:black|fel-bg|\[#0)/.test(clsText);
        const dataFill = !!style && /background/.test(style.getText(sf)) && /(?:^|\s)text-(?:black|fel-bg|\[#0)/.test(clsText);
        if (style && !dataFill) why = 'styled from data (its colours come from a variable)';
        else if (filled || dataFill) kit = 'primary';
        else if (/(?:^|\s)border(?:\s|$)/.test(clsText) || /(?:^|\s)bg-(?:white\/|fel-wash|fel-surface)/.test(clsText)) kit = 'secondary';
        else if (/(?:^|\s)bg-/.test(clsText)) why = 'a tinted fill the kit has no look for';
        else kit = 'quiet';
      }
      mine.push({ file: rel, line: sf.getLineAndCharacterOfPosition(open.getStart(sf)).line + 1, state: kit ? 'plain' : held ? 'held' : 'left', kit, why: kit ? `plain: ${kit}` : why, text,
        open: open.tagName.getStart(sf), close: ts.isJsxElement(n) ? n.closingElement.tagName.getStart(sf) : null });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  all.push(...mine);
  if (inSwap(rel)) {
    const go = mine.filter((b) => b.state === 'plain');
    if (!go.length) continue;
    let s = src;
    const edits: { at: number; del: number; ins: string }[] = [];
    for (const b of go) { edits.push({ at: b.open, del: 6, ins: `KitButton kit="${b.kit}"` }); if (b.close !== null) edits.push({ at: b.close, del: 6, ins: 'KitButton' }); }
    for (const e of edits.sort((a, b) => b.at - a.at)) s = s.slice(0, e.at) + e.ins + s.slice(e.at + e.del);
    if (!/from '@\/components\/ui\/fel\/kit-button'/.test(s)) {
      const imports = [...s.matchAll(/^import [^;]*?;[^\n]*$/gms)]; const last = imports[imports.length - 1]!;
      const at = last.index! + last[0].length;
      s = `${s.slice(0, at)}\nimport { KitButton } from '@/components/ui/fel/kit-button';${s.slice(at)}`;
    }
    fs.writeFileSync(abs, s); swapped += go.length;
  }
}

const n = (st: Btn['state']) => all.filter((b) => b.state === st).length;
console.log(`buttons on pages outside running games: ${all.length} in ${new Set(all.map((b) => b.file)).size} files; on the kit ${n('kit')}; plain, hand-made ${n('plain')}; left ${n('left')}; in held files ${n('held')}`);
const byWhy = new Map<string, number>(); for (const b of all) { const k = b.why.replace(/^held file: .*$/, 'held file (money, legal, consent, age, or being rebuilt)'); byWhy.set(k, (byWhy.get(k) ?? 0) + 1); }
for (const [k, v] of [...byWhy].sort((a, b) => b[1] - a[1])) console.log(`  ${v}  ${k}`);
if (process.argv.includes('--list')) for (const b of all) console.log(`${b.state}\t${b.kit ?? '-'}\t${b.file}:${b.line}\t${b.why}\t${b.text}`);
if (SWAP.length) console.log(`swapped ${swapped}`);
if (arg('json')) {
  // counted the way tests/quality/kit-buttons.test.tsx counts (the tags as written, after any swap), so the two cannot disagree
  const per: Record<string, { kit: number; hand: number }> = {}; const total = { kit: 0, hand: 0 };
  for (const abs of [...walk(path.join(APP, 'app')), ...walk(path.join(APP, 'components'))].sort()) {
    const rel = path.relative(APP, abs);
    if (buttonScope(rel) !== 'page' || rel === 'components/ui/fel/kit-button.tsx' || rel === 'components/ui/fel/primary-cta.tsx') continue;
    const src = fs.readFileSync(abs, 'utf8');
    const hand = (src.match(/<button\b/g) ?? []).length; const kit = (src.match(/<KitButton\b/g) ?? []).length;
    if (!hand && !kit) continue;
    per[rel] = { kit, hand }; total.kit += kit; total.hand += hand;
  }
  fs.writeFileSync(arg('json')!, JSON.stringify({ measured: new Date().toISOString().slice(0, 10), total, files: per }, null, 1) + '\n');
}
