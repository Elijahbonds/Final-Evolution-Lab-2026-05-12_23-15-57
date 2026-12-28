// quality pass 5, item #52: THE DEAD-BUTTON SWEEP. Every .tsx under app/ and components/ is read for controls a player can press that
// do nothing (the scanner below says what counts). The sweep must find zero outside the short list below, where each
// entry says why it stands.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * THE SCANNER: pure, over one file's source.
 *
 * A DEAD CONTROL is one a player can press that does nothing:
 *   href         a link that goes nowhere: href="#", href="", href="javascript:…";
 *   empty        a click handler that is empty: onClick={() => {}}, onClick={() => undefined}, onClick={noop}, on a control with
 *                no press-and-hold handler beside it;
 *   no-handler   a <button> / <Button> with no click or pointer handler that is not a form's submit button, not disabled, not a
 *                trigger's child (asChild) and not handed its props by a spread;
 *   no-href      an <a> with no href and no handler.
 *
 * It reads the source, not the screen, so it cannot see a handler that arrives another way (a parent's onPointerDown, a spread).
 * A spread is trusted; a parent's handler has to be named in the test's allow list with its reason.
 */

type DeadKind = 'href' | 'empty' | 'no-handler' | 'no-href';
interface DeadControl { kind: DeadKind; line: number; text: string }

/** Comments blanked out (line numbers kept), so a `<button>` named in a comment is not read as markup. */
function stripComments(src: string): string {
  const blank = (s: string): string => s.replace(/[^\n]/g, ' ');
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:"'`\\])(\/\/[^\n]*)/gm, (_m, pre: string, c: string) => pre + blank(c));
}

/** The index of the `>` that closes the opening tag starting before `i` (braces and strings skipped), or -1. */
function tagEnd(src: string, i: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (quote) { if (c === quote && src[j - 1] !== '\\') quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0 && src[j - 1] !== '=') return j;
  }
  return -1;
}

const HANDLER = /\bon(Click|PointerDown|PointerUp|MouseDown|MouseUp|TouchStart|TouchEnd|KeyDown|Submit)=/;
/** Press-and-hold handlers: with one of these on the tag, an empty onClick is deliberate. */
const HOLD = /\bon(PointerDown|PointerUp|MouseDown|MouseUp|TouchStart|TouchEnd|KeyDown)=/;
const BUTTON_OK = /\bdisabled(?=[\s/>]|=\{true\})|\bformAction=|\bform=|\bpopoverTarget=|\basChild\b|\bhref=/;

function findDeadControls(source: string): DeadControl[] {
  const src = stripComments(source);
  const lineOf = (i: number): number => src.slice(0, i).split('\n').length;
  const out: DeadControl[] = [];
  const short = (s: string): string => s.replace(/\s+/g, ' ').slice(0, 100);
  for (const m of src.matchAll(/href=(?:"#"|'#'|\{'#'\}|\{"#"\}|""|''|"javascript:[^"]*"|'javascript:[^']*')/g)) out.push({ kind: 'href', line: lineOf(m.index!), text: m[0] });
  for (const m of src.matchAll(/onClick=\{\s*(?:\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null|void 0)|noop|undefined|null)\s*\}/g)) {
    // a hold button does its work on press and release: an empty click beside those handlers is not a dead control
    const open = src.lastIndexOf('<', m.index!);
    const close = open < 0 ? -1 : tagEnd(src, open + 1);
    const tag = open >= 0 && close > m.index! ? src.slice(open, close + 1) : '';
    if (HOLD.test(tag)) continue;
    out.push({ kind: 'empty', line: lineOf(m.index!), text: short(m[0]) });
  }
  for (const m of src.matchAll(/<(button|Button|a)(?=[\s>])/g)) {
    const at = m.index!;
    const end = tagEnd(src, at + m[0].length);
    if (end < 0) continue;
    const tag = src.slice(at, end + 1);
    if (/\{\s*\.\.\./.test(tag)) continue;                              // props handed in by a spread: trusted
    if (m[1] === 'a') {
      if (!/\bhref=/.test(tag) && !HANDLER.test(tag)) out.push({ kind: 'no-href', line: lineOf(at), text: short(tag) });
      continue;
    }
    if (HANDLER.test(tag) || BUTTON_OK.test(tag)) continue;
    const before = src.slice(0, at);
    const inForm = Math.max(before.lastIndexOf('<form'), before.lastIndexOf('<Form')) > Math.max(before.lastIndexOf('</form'), before.lastIndexOf('</Form'));
    const type = tag.match(/\btype=(?:"(\w+)"|'(\w+)'|\{'(\w+)'\}|\{"(\w+)"\})/);
    const t = type ? type[1] ?? type[2] ?? type[3] ?? type[4] : null;
    if (inForm && t !== 'button') continue;                             // a form's submit (or reset) button
    if (/\basChild\b[^<]*>\s*$/.test(before.slice(-240))) continue;     // the child of a trigger that hands it the handler
    out.push({ kind: 'no-handler', line: lineOf(at), text: short(tag) });
  }
  return out.sort((a, b) => a.line - b.line);
}

const tsx = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? tsx(join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [join(dir, e.name)] : []))
  .map((f) => f.split('\\').join('/'));

/** Left out of the sweep, as the pass brief says: the story (another builder's), the in-arena HUDs, and the dev-only pages. */
const SKIP: readonly RegExp[] = [
  /^app\/play\/adventure\//,                                              // the story: another builder's this pass
  /^app\/dev\//,                                                          // dev-only pages (a component showcase with href="#" samples)
  /^components\/games\/[^/]*(-3d|-babylon|-game)\.tsx$/,                  // the game hosts: the in-arena HUD and touch pads
  /^components\/games\/(virtual-controller|controls-panel|touch-[^/]*)\.tsx$/,
  /hud/i,
];

/**
 * Found by the sweep and left standing, each with its reason. `file:kind:text-start`. An entry that no longer matches anything
 * fails the test, so the list cannot rot.
 */
const KNOWN: Readonly<Record<string, string>> = {
  // a real control: the press is taken by the parent <div onPointerDown={handleTap}> wrapping the score and this button
  'components/creator/modes/music-mode.tsx:no-handler:<button className="mt-4 w-full rounded-2xl bg-neutral-800':
    'works: the parent div takes the press (onPointerDown={handleTap})',
  // DEAD, but on no screen: TrainingDashboard is retired and unmounted (app/training/page.tsx redirects; lib/coach/loop-baseline.test.ts
  // holds "served: []" for it). Not fixed here: the coach lane owns these files and what "View Program" / "Edit" should open.
  'components/training/builder/ClientProgramsList.tsx:no-handler:<Button size="sm" className="bg-blue-600 hover:bg-blue-700">':
    'dead, unmounted: "View Program" in the retired TrainingDashboard',
  'components/training/builder/ClientProgramsList.tsx:no-handler:<Button size="sm" className="bg-slate-700 hover:bg-slate-600">':
    'dead, unmounted: "Edit" in the retired TrainingDashboard',
  'components/training/library/ExerciseLibrary.tsx:no-handler:<Button size="sm" variant="ghost">':
    'dead, unmounted: the edit pencil in the retired ExerciseLibrary (superseded by My catalogue)',
};

describe('the scanner (checked against known cases before it is trusted)', () => {
  const kinds = (src: string) => findDeadControls(src).map((d) => d.kind);
  it('finds each kind of dead control', () => {
    expect(kinds('<a href="#">Go</a>')).toEqual(['href']);
    expect(kinds(`<Link href={'#'}>Go</Link>`)).toEqual(['href']);
    expect(kinds('<a href="javascript:void(0)">Go</a>')).toEqual(['href']);
    expect(kinds('<a href="">Go</a>')).toEqual(['href']);
    expect(kinds('<button onClick={() => {}}>Go</button>')).toEqual(['empty']);
    expect(kinds('<button onClick={() => { /* later */ }}>Go</button>')).toEqual(['empty']);
    expect(kinds('<div onClick={() => undefined}>Go</div>')).toEqual(['empty']);
    expect(kinds('<button onClick={noop}>Go</button>')).toEqual(['empty']);
    expect(kinds('<button className="x">Go</button>')).toEqual(['no-handler']);
    expect(kinds('<button type="button"\n  className="x"\n>Go</button>')).toEqual(['no-handler']);
    expect(kinds('<Button size="sm">Edit</Button>')).toEqual(['no-handler']);
    expect(kinds('<button type="submit">Send</button>')).toEqual(['no-handler']);          // a submit button with no form
    expect(kinds('<form onSubmit={save}><button type="button">Go</button></form>')).toEqual(['no-handler']);
    expect(kinds('<form onSubmit={save}></form><button>Go</button>')).toEqual(['no-handler']);   // after the form, not in it
    expect(kinds('<a className="x">Go</a>')).toEqual(['no-href']);
    expect(findDeadControls('line one\n\n<a href="#">Go</a>')[0]).toEqual({ kind: 'href', line: 3, text: 'href="#"' });
  });
  it('passes every working control', () => {
    for (const ok of [
      '<a href="/play">Go</a>', '<a href="#main">Skip to content</a>', '<Link href="/train">Train</Link>', '<a href={url}>Go</a>',
      '<button onClick={save}>Save</button>', '<button type="button" onClick={() => setOpen(true)}>Open</button>',
      '<button onClick={() => { void buy(id); }}>Buy</button>',
      '<form onSubmit={save}><button>Save</button></form>', '<form action={act}><button type="submit">Save</button></form>',
      '<button disabled>Soon</button>', '<button disabled={true}>Soon</button>', '<button {...props}>Go</button>', '<Button asChild><Link href="/x">Go</Link></Button>',
      '<DialogTrigger asChild>\n  <button className="x">Open</button>\n</DialogTrigger>',
      '<button onClick={() => {}} onPointerDown={down} onPointerUp={up}>Hold</button>',            // a hold button
      '<button onPointerDown={down}>Hold</button>', '<button formAction={act}>Go</button>', '<button form="f1" type="submit">Go</button>',
      '<a onClick={go}>Go</a>',
      '<button onClick={(e) => { if (a > b) run(); }}>Go</button>',                                  // a `>` inside a handler does not end the tag
      '// a clicked <button> keeps focus\nconst x = 1;', '{/* <a href="#">old</a> */}', '/* <button>no</button> */',
      'const s = "see https://example.test/#"; <a href={s}>Go</a>',
    ]) expect(findDeadControls(ok), ok).toEqual([]);
  });
  it('comments are blanked without moving a line', () => {
    const src = 'a // one\n/* two\n three */ b\n"https://x.test" // four';
    const out = stripComments(src);
    expect(out.split('\n').length).toBe(src.split('\n').length);
    expect(out).not.toMatch(/one|two|three|four/);
    expect(out).toContain('"https://x.test"');
  });
});

describe('the sweep: app/ and components/', () => {
  const swept = [...tsx('app'), ...tsx('components')].filter((f) => !SKIP.some((re) => re.test(f)));
  const found = swept.flatMap((f) => findDeadControls(readFileSync(f, 'utf8')).map((d) => ({ f, ...d, key: `${f}:${d.kind}:${d.text}` })));
  const known = (key: string): string | undefined => Object.keys(KNOWN).find((k) => key.startsWith(k));

  it('reads the app (hundreds of files), not an empty folder', () => {
    expect(swept.length).toBeGreaterThan(300);
    expect(swept.some((f) => f.startsWith('app/'))).toBe(true);
    expect(swept.some((f) => f.startsWith('components/shell/'))).toBe(true);
    expect(swept).toContain('components/games/game-shell.tsx');           // the end card and the pause menu are swept
    expect(swept.some((f) => f.startsWith('components/progress/'))).toBe(true);
  });
  it('finds zero dead buttons and links beyond the listed ones', () => {
    const fresh = found.filter((d) => !known(d.key)).map((d) => `${d.f}:${d.line} ${d.kind} ${d.text}`);
    expect(fresh).toEqual([]);
  });
  it('every listed one is still there (a fixed one must leave the list) and has a reason', () => {
    for (const [k, why] of Object.entries(KNOWN)) {
      expect(found.some((d) => d.key.startsWith(k)), k).toBe(true);
      expect(why.length, k).toBeGreaterThan(10);
    }
  });
  it('the listed dead ones are on no served screen: their only mount is the retired TrainingDashboard', () => {
    const importers = swept.filter((f) => /from '[^']*\/(ClientProgramsList|ExerciseLibrary)'/.test(readFileSync(f, 'utf8')));
    expect(importers).toEqual(['components/training/TrainingDashboard.tsx']);
    const mounts = [...tsx('app'), ...tsx('components')].filter((f) => f !== 'components/training/TrainingDashboard.tsx' && /import[^;]*TrainingDashboard'/.test(readFileSync(f, 'utf8')));
    expect(mounts).toEqual([]);
  });
});
