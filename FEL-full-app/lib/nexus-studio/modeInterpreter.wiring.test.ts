// finish-p10 (NEX-07, roadmap §2.6 / §3.1): THE FENCE. A Studio-made mode is practice only (owner 2026-10-20, NEXUS: "user-made
// modes = practice only, no rewards"), so its rules interpreter — the one place a creator's data can add points or end a round —
// must not be able to reach the wallet, a session, the arena, the ladder, PRQ, a reward, XP, the economy or a score route, and must
// run no code. Measured here from the import graph (value imports: type imports carry no code), the way
// interpreter.wiring.test.ts measures the presentation host — which stays exactly as it was, and never imports this side.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const rel = (p: string) => relative(ROOT, p).replace(/\\/g, '/');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const importsOf = (src: string): { from: string; typeOnly: boolean }[] =>
  [...src.matchAll(/^\s*import\s+(type\s+)?(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gm)].map((m) => ({ from: m[2], typeOnly: !!m[1] }));
const resolve = (fromFile: string, spec: string): string | null => {
  const base = spec.startsWith('@/') ? join(ROOT, spec.slice(2)) : spec.startsWith('.') ? join(dirname(join(ROOT, fromFile)), spec) : null;
  if (!base) return null;
  for (const x of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + x)) return rel(base + x);
  return null;
};
function valueGraph(entry: string): Set<string> {
  const seen = new Set<string>(); const q = [entry];
  while (q.length) {
    const f = q.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const i of importsOf(read(f))) { if (i.typeOnly) continue; const r = resolve(f, i.from); if (r) q.push(r); else if (!i.from.startsWith('.') && !i.from.startsWith('@/')) seen.add(`pkg:${i.from}`); }
  }
  return seen;
}

/** Anything that pays, ranks, records a session, submits a score, or holds the harness or the database — as any path segment. */
const FENCED_SEGMENT = /^@?(?:wallet\w*|payout\w*|session[s-]?\w*|arena\w*|ladder\w*|prq\w*|reward\w*|xp\w*|economy\w*|season\w*|currency|credits?|shards?|ledger\w*|score[A-Z_-]\w*|scores?|leaderboard\w*|ranked\w*|ModeHarness|registry|db|prisma|cell-engine|stripe\w*|next-auth|auth)(?:\.tsx?)?$/i;
export const fenced = (path: string): boolean => path.replace(/^pkg:/, '').split('/').some((seg) => FENCED_SEGMENT.test(seg));
const NETWORK = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bwindow\.|\bdocument\.|\blocalStorage\b|\bnavigator\b/;
const CODE_RUNNERS = /\beval\s*\(|new\s+Function\b|\bFunction\s*\(|\bimport\s*\(|\brequire\s*\(|setTimeout\s*\(\s*['"`]|innerHTML/;
/** the code without its comments (the headers name what the code must never touch, by name) */
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

// lane/made-mp: + the multi-seat match (modeMatch.ts), the wire's packer (madeSync.ts) and the test pad (testPad.ts), fenced the same
const MODE_FILES = ['lib/nexus-studio/modeRules.ts', 'lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeInterpreter.ts', 'lib/nexus-studio/modeBot.ts', 'lib/nexus-studio/modeMatch.ts', 'lib/nexus-studio/madeSync.ts', 'lib/nexus-studio/testPad.ts'];

describe('the rules interpreter: the format and nothing else', () => {
  it('modeInterpreter.ts reaches only the mode format and the rules vocabulary (no Babylon, no package at all)', () => {
    expect([...valueGraph('lib/nexus-studio/modeInterpreter.ts')].sort()).toEqual(['lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeInterpreter.ts', 'lib/nexus-studio/modeRules.ts']);
  });
  it('the bot reaches the interpreter, the multi-seat match (lane/made-mp) and the format, nothing more', () => {
    expect([...valueGraph('lib/nexus-studio/modeBot.ts')].sort()).toEqual(['lib/nexus-studio/modeBot.ts', 'lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeInterpreter.ts', 'lib/nexus-studio/modeMatch.ts', 'lib/nexus-studio/modeRules.ts']);
  });
  it('lane/made-mp: the match, the wire and the test pad reach the same files and nothing more', () => {
    const MODE = ['lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeInterpreter.ts', 'lib/nexus-studio/modeRules.ts'];
    expect([...valueGraph('lib/nexus-studio/modeMatch.ts')].sort()).toEqual([...MODE, 'lib/nexus-studio/modeMatch.ts'].sort());
    expect([...valueGraph('lib/nexus-studio/madeSync.ts')].sort()).toEqual([...MODE, 'lib/nexus-studio/madeSync.ts'].sort());
    expect([...valueGraph('lib/nexus-studio/testPad.ts')].sort()).toEqual([...MODE, 'lib/nexus-studio/modeBot.ts', 'lib/nexus-studio/modeMatch.ts', 'lib/nexus-studio/testPad.ts'].sort());
  });
  it('lane/made-mp: the match result has no field that could carry a payout either', () => {
    const src = code(read('lib/nexus-studio/modeMatch.ts'));
    const result = /export interface MatchResult \{([\s\S]*?)\n\}/.exec(src)![1];
    expect(result).toMatch(/practice: true;/);
    expect(result).toMatch(/rewards: 'none';/);
    expect(result).not.toMatch(/\b(?:xp|coins?|credits?|shards?|currency|payout|wallet|stake|rank|ladder|session)\w*\s*:/i);
  });
  it('lane/made-mp: the online made game (lib/net/madeGame.ts) reaches nothing fenced: no session route, no score route, no wallet', () => {
    const g = [...valueGraph('lib/net/madeGame.ts')];
    for (const f of g) expect(fenced(f), f).toBe(false);
    expect(code(read('lib/net/madeGame.ts'))).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage/);
  });
  it('none of them touches the network, the page or storage, and none runs code', () => {
    for (const f of MODE_FILES) {
      expect(code(read(f)), f).not.toMatch(NETWORK);
      expect(code(read(f)), f).not.toMatch(CODE_RUNNERS);
      expect(code(read(f)), f).not.toMatch(/Math\.random/);   // the seeded stream only (determinism)
    }
  });
  it('the result type has no field that could carry a payout: practice, rewards none', () => {
    const src = code(read('lib/nexus-studio/modeInterpreter.ts'));
    const result = /export interface RunResult \{([\s\S]*?)\n\}/.exec(src)![1];
    expect(result).toMatch(/practice: true;/);
    expect(result).toMatch(/rewards: 'none';/);
    expect(result).not.toMatch(/\b(?:xp|coins?|credits?|shards?|currency|payout|wallet|stake|rank|ladder|session)\w*\s*:/i);
  });
});

describe('the AI mode path and the route: the same fence', () => {
  it('aiModeEdits.ts reaches the format, the rules and the command TYPES only', () => {
    const g = [...valueGraph('lib/nexus-studio/aiModeEdits.ts')].sort();
    expect(g).toEqual(['lib/nexus-studio/aiModeEdits.ts', 'lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeRules.ts']);
    for (const f of g) expect(fenced(f), f).toBe(false);
  });
  it('the route imports the gates and the model call it shares with the venue builder, and nothing that pays or records', () => {
    const imps = importsOf(read('app/api/cell/mode/route.ts')).filter((i) => !i.typeOnly).map((i) => i.from).sort();
    expect(imps).toEqual([
      '@/lib/abacus/killSwitch', '@/lib/auth', '@/lib/cell-engine', '@/lib/db', '@/lib/flags', '@/lib/nexus-studio/aiAccess',
      '@/lib/nexus-studio/aiModeEdits', '@/lib/nexus-studio/audience', '@/lib/nexus-studio/modeDef', '@/lib/privacy/scanSaveGate',
      '@/lib/rate-limit', 'next-auth', 'next/server',
    ]);
    const src = code(read('app/api/cell/mode/route.ts'));
    expect(src).not.toMatch(/\.(?:create|update|upsert|delete)(?:Many)?\s*\(/);   // it writes nothing
    expect(src).not.toMatch(/wallet|session[A-Z]|arena|ladder|prq|reward|\bxp\b|economy|ledger/i);
  });
});

describe('the shipped side stays presentation-only and never meets the rules side', () => {
  it('the script interpreter and the script host import nothing of the mode format', () => {
    // scripts.ts takes clampNum/newId from the leaf docPrims.ts, not doc.ts (which sanitises a project's modes through modeDef)
    for (const f of ['lib/nexus-studio/interpreter.ts', 'lib/nexus-studio/scriptHost.ts', 'lib/nexus-studio/scripts.ts']) {
      for (const r of valueGraph(f)) expect(r, `${f} → ${r}`).not.toMatch(/mode(?:Def|Rules|Interpreter|Bot)|aiModeEdits|nexus-studio\/doc\.ts/);
    }
    // the document reaches the mode DATA and its sanitiser (pure), never the interpreter, the bot or CELL's mode edits
    expect([...valueGraph('lib/nexus-studio/doc.ts')].filter((r) => /mode|aiMode/i.test(r)).sort()).toEqual(['lib/nexus-studio/modeDef.ts', 'lib/nexus-studio/modeRules.ts']);
  });
  it('the presentation vocabulary has none of the rule actions (they exist only in modeRules.ts)', () => {
    const scripts = code(read('lib/nexus-studio/scripts.ts'));
    for (const k of ['addPoints', 'spawnTarget', 'endRound', 'showResult']) expect(scripts).not.toContain(k);
  });
});

describe('the guard catches what it is for (mutation control)', () => {
  it('the fence names every door, wherever it sits in a path', () => {
    for (const bad of ['lib/wallet/earn.ts', 'lib/sessions/payout.ts', 'lib/arena/stakes.ts', 'lib/ladder.ts', 'lib/prq/index.ts', 'lib/rewards.ts', 'lib/xp.ts',
      'lib/economy.ts', 'lib/season/pass.ts', 'pkg:@prisma/client', 'lib/db.ts', 'lib/babylon/core/ModeHarness.ts', 'lib/babylon/modes/registry.ts',
      'pkg:next-auth', 'lib/scoreSubmit.ts', 'app/api/scores/route.ts', 'lib/ledger/post.ts']) {
      expect(fenced(bad), bad).toBe(true);
    }
    for (const fine of MODE_FILES) expect(fenced(fine), fine).toBe(false);
  });
  it('NETWORK and CODE_RUNNERS see what they must', () => {
    for (const bad of ['fetch("/api/sessions")', 'navigator.sendBeacon(u)', 'new WebSocket(u)', 'new XMLHttpRequest()', 'window.x']) expect(NETWORK.test(bad), bad).toBe(true);
    expect(CODE_RUNNERS.test('new Function("x")')).toBe(true);
    expect(NETWORK.test('const flight = null')).toBe(false);
  });
});
