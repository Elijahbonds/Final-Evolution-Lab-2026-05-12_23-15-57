#!/usr/bin/env -S npx tsx
/**
 * scripts/lang-guard-tests.ts — THE LANGUAGE PASS STAYS PASSED (lang-pass, owner 2026-12-17).
 *
 * The language review (§6) asked for a guard so the fixes do not drift back. It scans the words a player can read
 * (string literals that hold more than one word, and JSX text) under app/, components/, lib/ and messages/, and fails on:
 *
 *   raw-error   a JSX child `{err}` / `{error}` / `{e.message}` in a file that puts raw exception text into that
 *               state (setErr(String(e)), setError(e.message), …). Players should see "Venice didn't load. Tap to try
 *               again.", never "TypeError: …". lib/ui/friendlyErrors.ts has the helpers.
 *   raw-status  `${r.status}` (or res / resp / response) inside a sentence in a .tsx file: "Failed (500)" is
 *               developer text. A bare code such as `http_${res.status}` is not a sentence and is not flagged.
 *   banned      the CUE-STYLE words that shame or talk about bodies: weak, lazy, obese, fat, skinny (and weaker,
 *               weakest, weakness).
 *   name        the names the owner replaced on 2026-12-17 (table B1–B6): commercial game titles, a trademarked venue
 *               and the trick names. They must not come back.
 *
 * EXISTING CONTENT IS A FINDING, NOT A FIX. When this guard landed, some of the owner's content already matched
 * (the coach Playbook says "weak VMO", the knowledge packs say "fat fuels low-intensity work", the colour-vision
 * settings say "green-weak"). Per CLAUDE.md, a stricter guard does not licence editing that content until it passes,
 * so every hit that existed on 2026-12-17 is listed in KNOWN below and printed as a finding on each run. A NEW hit
 * fails. To clear a finding, change the content (with the owner) and delete its KNOWN line.
 *
 * Not scanned: tests, fixtures, scripts, dev rigs (components/dev, app/dev, lib/feel-panel), server routes (app/api)
 * and admin pages, and the lanes that were editing when this landed (city, story Ch. 2, sanctuary, crowds and kit,
 * made games). Sweep those after they merge.
 *
 * Run: npx tsx scripts/lang-guard-tests.ts            (prints the findings and the result)
 *      npx tsx scripts/lang-guard-tests.ts --list     (prints every current hit as a KNOWN line)
 */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const appDir = path.join(__dirname, '..');
const ROOTS = ['app', 'components', 'lib', 'messages'];
const SKIP_DIRS = [
  // held lanes (language review §5)
  'lib/adventure/', 'app/play/city/', 'components/shell/city-back-chip.tsx', 'lib/babylon/adventure/', 'components/adventure/',
  'app/play/adventure/', 'app/play/adventure-br/', 'lib/sanctuary/', 'app/play/sanctuary/', 'lib/creator/look/', 'components/closet',
  'lib/nexus-studio/', 'components/nexus-studio/', 'lib/party/',
  // not player text
  'lib/generated/', 'components/dev/', 'app/dev/', 'app/api/', 'app/admin/', 'lib/feel-panel/',
];

export type Rule = 'raw-error' | 'raw-status' | 'banned' | 'name';
export interface Hit { rule: Rule; file: string; line: number; text: string }

const STR = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\\n]|\\.)*`/g;
const JSX_TEXT = />([^<>{}\n]*[A-Za-z][^<>{}\n]*)</g;
const BANNED = /\b(weak|weaker|weakest|weakness|lazy|obese|fat|skinny)\b/i;
const NAMES = /\bCounter[ -]Strike\b|\bThe Octagon\b|\bIron Paradise\b|\bMuscle Beach Gym\b|\bGhetto Bird\b|\bChrist Air\b|\bThe 900\b|\bSuperman\b|\bKerrupt\b|\bYardsale\b|\bSproctologist\b|\bStorm Duel\b|\bStorm-style\b|\bRival Sensei\b/i;
const RAW_CHILD = /(?<![\w$])\{\s*(?:err|error|e|loadErr|saveErr)(?:\.message)?\s*\}(?!\s*[=:,)])/;
const RAW_SET = /set(?:Err|Error)\w*\([^;\n]*?(?:\b(?:e|err|error)\)?\??\.message\b|String\(\s*(?:e|err|error|d)\b)/;
const STATUS = /\$\{\s*(?:r|res|resp|response)\.status\s*\}/;

/** Cut a trailing `// …` comment that sits outside every string on the line. */
function stripLineComment(line: string): string {
  const spans: Array<[number, number]> = [];
  for (const m of line.matchAll(STR)) spans.push([m.index!, m.index! + m[0].length]);
  let from = 0;
  for (;;) {
    const at = line.indexOf('//', from);
    if (at < 0) return line;
    const inString = spans.some(([a, b]) => at > a && at < b);
    if (!inString && line[at - 1] !== ':') return line.slice(0, at);
    from = at + 2;
  }
}

/** Every hit in one source file. `file` is the repo-relative path (it decides .tsx-only rules). */
export function scanSource(file: string, src: string): Hit[] {
  const hits: Hit[] = [];
  const tsx = file.endsWith('.tsx');
  const rawSet = tsx && RAW_SET.test(src);
  let inBlock = false;
  src.split('\n').forEach((raw, i) => {
    const n = i + 1;
    let line = raw;
    if (inBlock) {
      const end = line.indexOf('*/');
      if (end < 0) return;
      inBlock = false;
      line = line.slice(end + 2);
    }
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('import ')) return;
    // block comments that open on this line
    for (;;) {
      const open = line.indexOf('/*');
      if (open < 0) break;
      const close = line.indexOf('*/', open + 2);
      if (close < 0) { line = line.slice(0, open); inBlock = true; break; }
      line = line.slice(0, open) + line.slice(close + 2);
    }
    line = stripLineComment(line);
    const words: string[] = [];
    for (const m of line.matchAll(STR)) {
      if (!m[0].startsWith('`')) { words.push(m[0]); continue; }
      // a template literal: its text is words, its \${…} parts are code (only the quoted strings inside them are words)
      const parts = m[0].split(/(\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})/);
      // (a nested template cuts the match short; whatever follows an unclosed \${ is code, so it is dropped)
      words.push(parts.map((x) => (x.startsWith('${') ? ' ' : x)).join('').replace(/\$\{.*$/, ' '));
      for (const x of parts) if (x.startsWith('${')) for (const q of x.matchAll(STR)) words.push(q[0]);
      if (tsx && STATUS.test(m[0]) && /\s/.test(m[0].replace(/\$\{[^}]*\}/g, '')) && !/console\.|throw new Error\(/.test(line)) {
        hits.push({ rule: 'raw-status', file, line: n, text: m[0].slice(1, -1).trim().slice(0, 70) });
      }
    }
    if (tsx) for (const m of line.matchAll(JSX_TEXT)) words.push(m[1]);
    for (const w of words) {
      const inner = w.replace(/^['"`]|['"`]$/g, '');
      const sentence = /\s/.test(inner.trim());
      if (sentence && BANNED.test(inner)) hits.push({ rule: 'banned', file, line: n, text: inner.match(BANNED)![0].toLowerCase() + ' :: ' + inner.trim().slice(0, 70) });
      const name = inner.match(NAMES);
      // a proper name starts with a capital; 'superman' in lower case is an exercise id or a block-list entry
      if (name && /^[A-Z]/.test(name[0])) hits.push({ rule: 'name', file, line: n, text: inner.match(NAMES)![0] + ' :: ' + inner.trim().slice(0, 70) });
    }
    if (tsx && rawSet && RAW_CHILD.test(line) && !/getDerivedStateFromError|\b(?:const|let|var)\b/.test(line)) {
      hits.push({ rule: 'raw-error', file, line: n, text: line.trim().slice(0, 90) });
    }
  });
  return hits;
}

function walk(dir: string, out: string[]) {
  for (const ent of fs.readdirSync(path.join(appDir, dir), { withFileTypes: true })) {
    const rel = `${dir}/${ent.name}`;
    if (SKIP_DIRS.some((s) => rel.startsWith(s) || `${rel}/`.startsWith(s))) continue;
    if (ent.isDirectory()) { if (ent.name !== 'node_modules' && ent.name !== '__fixtures__' && ent.name !== '__tests__') walk(rel, out); continue; }
    if (!/\.(tsx?|json)$/.test(ent.name) || /\.test\.|\.spec\.|PROPOSED-/.test(ent.name)) continue;
    out.push(rel);
  }
}

export function scanRepo(): Hit[] {
  const files: string[] = [];
  for (const r of ROOTS) walk(r, files);
  return files.flatMap((f) => scanSource(f, fs.readFileSync(path.join(appDir, f), 'utf8')));
}

const key = (h: Hit) => `${h.rule} | ${h.file} | ${h.text}`;

/**
 * The hits that existed when the guard landed (2026-12-17): the owner's content, reported as findings, not edited.
 * One line per hit, `rule | file | word :: the words around it`. Line numbers are left out so edits elsewhere in a
 * file do not churn this list.
 */
const KNOWN = new Set<string>([
  // KNOWN-START (generated with --list on 2026-12-17, after the lang-pass fixes; each is a finding for the owner)
  "banned | app/coach/_components/coach-chat.tsx | weakest :: What exercises improve my weakest stat?",
  "banned | components/games/baseball-game.tsx | weak :: Weak contact = caught (out)",
  "banned | components/games/glitch-boss-game.tsx | weakest :: Your weakest stat manifested. Boss strength:",
  "banned | components/games/hoops-evo.tsx | weakness :: Your builder ratings choose your form. Pick one to lean into it — ever",
  "raw-status | components/signature-view.tsx | HTTP ${r.status}",
  "raw-error | components/signature-view.tsx | return <div className=\"mt-8 font-mono text-sm text-[#FF3366]\">Error loading challenges: {e",
  "raw-status | components/studio/studio-shell.tsx | Key not saved (HTTP ${res.status}).",
  "banned | lib/babylon/audio/mic/moments.ts | weak :: Stayed upright and never loaded (pretty run, weak jump). Fix: sink int",
  "banned | lib/babylon/core/danceTracks.ts | lazy :: Lo-fi and lazy · one easy freeze",
  "banned | lib/babylon/hoops/evolutions.ts | weak :: Weak finisher",
  "banned | lib/babylon/modes/precisionModes.ts | weak :: weak contact",
  "banned | lib/camp/curriculum.ts | weak :: This is the hardest facilitator skill in the program and the step wher",
  "banned | lib/coach/aiChatGuard.ts | weakest :: (their weakest attribute)",
  "banned | lib/coach-service.ts | weakest :: Reference the athlete lightly by their weakest PRQ attribute when rele",
  "banned | lib/coach-service.ts | weakest :: - PRQ attributes (weakest first):",
  "banned | lib/curriculum/assessments.ts | lazy :: they are lazy",
  "banned | lib/curriculum/blueprint.ts | lazy :: The Camp measures recovery two ways: the PRQ recovery attribute, and t",
  "banned | lib/drills/drills.ts | weaker :: Weeks 3–4: the same spring on one foot. The weaker ankle shows itself.",
  "banned | lib/education/chapterCheck.data.json | lazy :: A coach sees a lazy-looking lateral slide on film. What does the Playb",
  "banned | lib/education/chapterCheck.data.json | lazy :: If you are a coach and an athlete's lateral slide looks lazy on film, ",
  "banned | lib/education/chapterCheck.data.json | weak :: Weak wrists",
  "banned | lib/education/chapterCheck.data.json | weakness :: Ankle weakness and asymmetry",
  "banned | lib/education/chapterCheck.data.json | weakness :: This exposes ankle weakness and asymmetry immediately.",
  "banned | lib/education/playbook.data.json | weak :: The ‘work harder’ trap is the most expensive mistake in youth sports. ",
  "banned | lib/education/playbook.data.json | lazy :: If you are a coach and an athlete's lateral slide looks lazy on film, ",
  "banned | lib/education/playbook.data.json | weak :: During a cough, sneeze, heavy lift, or vertical jump, the pelvic floor",
  "banned | lib/education/playbook.data.json | weak :: If you see squinting kneecaps, do not immediately blame ‘weak VMO’ and",
  "banned | lib/education/playbook.data.json | weak :: As a coaching law for youth athletes: the knee should hit roughly 90 d",
  "banned | lib/education/playbook.data.json | weakness :: Same idea, now on one foot. This exposes ankle weakness and asymmetry ",
  "banned | lib/education/playbook.data.json | weak :: Speed is a force problem. Every step during acceleration is a push bac",
  "banned | lib/education/playbook.data.json | weak :: \\\"Ladder drills don't make you faster. Agility ladders train foot patt",
  "banned | lib/education/playbook.data.json | weakest :: The growth plates in adolescent athletes do not fully close until arou",
  "banned | lib/education/playbook.data.json | weaker :: \\\"A one-minute plank with breath-holding is weaker than a 30-second pl",
  "banned | lib/education/playbook.data.json | weaker :: Growth hormone secretion peaks during deep sleep. For adolescent athle",
  "banned | lib/feel/rally-outcome.ts | weak :: LATE — WEAK",
  "banned | lib/knowledge/packs/health.json | weak :: Weak bones",
  "banned | lib/knowledge/packs/health.json | fat :: Muscles burn stored carbohydrate (glycogen) fastest. Fat fuels more of",
  "banned | lib/knowledge/packs/health.json | fat :: For anything longer, the aerobic system uses oxygen to burn carbohydra",
  "banned | lib/knowledge/packs/language.json | lazy :: 'The quick brown fox jumps over the lazy dog'",
  "banned | lib/knowledge/packs/science.json | fat :: Fat and water",
  "banned | lib/library/modifiers.ts | weaker :: Same drill with the ball in your weaker hand: slower and clean beats f",
  "banned | lib/program-ask/copy.ts | fat :: Fitness and fat loss",
  "banned | lib/signature/copy.ts | weakest :: Warm up with today's daily drill: it is picked from your weakest numbe",
  "banned | messages/en/settings.json | weak :: Deuteranopia (green-weak)",
  "banned | messages/en/settings.json | weak :: Protanopia (red-weak)",
  "banned | messages/en/settings.json | weak :: Tritanopia (blue-weak)",
  // KNOWN-END
]);

let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };

if (process.argv.includes('--list')) {
  for (const h of scanRepo()) console.log(`  ${JSON.stringify(key(h))},`);
  process.exit(0);
}

console.log('\nthe guard itself catches what it is for (planted strings)');

ok('a raw {err} in JSX, fed from the exception text, is caught', () => {
  const src = "const [err, setErr] = useState('');\nfetch(u).catch((e) => setErr(String(e)));\nreturn <p className=\"x\">{err}</p>;\n";
  assert.deepStrictEqual(scanSource('app/play/x/stage.tsx', src).map((h) => h.rule), ['raw-error']);
});

ok('{err} that only ever holds friendly words is not flagged', () => {
  const src = "const [err, setErr] = useState('');\nfetch(u).catch(() => setErr(friendlyLoadError('Venice')));\nreturn <p>{err}</p>;\n";
  assert.deepStrictEqual(scanSource('app/play/x/stage.tsx', src), []);
});

ok('a status code inside a sentence is caught; a bare code and a console line are not', () => {
  assert.deepStrictEqual(scanSource('components/x.tsx', 'setMsg(`Save failed (${r.status}).`);').map((h) => h.rule), ['raw-status']);
  assert.deepStrictEqual(scanSource('components/x.tsx', 'return { error: `http_${res.status}` };'), []);
  assert.deepStrictEqual(scanSource('components/x.tsx', 'console.warn(`load failed ${res.status} here`);'), []);
});

ok('banned words are caught in a sentence and in JSX text, not in a key or a comment', () => {
  assert.deepStrictEqual(scanSource('lib/x.ts', "const cue = 'TOO WEAK — DIG DEEPER';").map((h) => h.rule), ['banned']);
  assert.deepStrictEqual(scanSource('components/x.tsx', '<p>Do not be lazy about it</p>').map((h) => h.rule), ['banned']);
  assert.deepStrictEqual(scanSource('lib/x.ts', "const build = 'obese';"), []);
  assert.deepStrictEqual(scanSource('lib/x.ts', "// a weak spot in the old code\nconst a = 1; // lazy init"), []);
});

ok('the replaced B1–B6 names are caught, and the new ones are not', () => {
  for (const s of ["'Ghetto Bird'", "'COUNTER STRIKE!'", "'The Octagon'", "'Storm Duel'", "'Superman Backflip'", "'Iron Paradise'", "'The 900'"]) {
    assert.deepStrictEqual(scanSource('lib/x.ts', `const n = ${s};`).map((h) => h.rule), ['name'], s);
  }
  for (const s of ["'Gull Flip'", "'REVERSAL'", "'The Ring Hall'", "'Rival Rounds'", "'Sunset 900'", "'A RAISED OCTAGON'"]) {
    assert.deepStrictEqual(scanSource('lib/x.ts', `const n = ${s};`), [], s);
  }
});

console.log('\nthe player-facing words in the app');

const hits = scanRepo();
const fresh = hits.filter((h) => !KNOWN.has(key(h)));
const known = hits.filter((h) => KNOWN.has(key(h)));
const stale = [...KNOWN].filter((k) => !hits.some((h) => key(h) === k));

ok(`no new raw errors, status codes, banned words or replaced names (${known.length} findings from 2026-12-17 listed below)`, () => {
  assert.ok(fresh.length === 0,
    `\n${fresh.map((h) => `    ${h.rule}  ${h.file}:${h.line}  ${h.text}`).join('\n')}\n` +
    '  Player text must not show raw errors or status codes, shame, talk about bodies, or bring back a replaced name.\n' +
    '  Use lib/ui/friendlyErrors.ts for errors and docs/CUE-STYLE.md for words. If this is the owner\'s content and they\n' +
    '  want it kept, add its line to KNOWN with a note.');
});

if (known.length) {
  console.log(`\n  findings (existing content, for the owner; not failures): ${known.length}`);
  for (const h of known) console.log(`    ${h.rule}  ${h.file}:${h.line}  ${h.text}`);
}
if (stale.length) {
  console.log(`\n  KNOWN lines that no longer match (the content changed; delete them): ${stale.length}`);
  for (const k of stale) console.log(`    ${k}`);
}

console.log(`\nlang-guard: ${pass} passed`);
