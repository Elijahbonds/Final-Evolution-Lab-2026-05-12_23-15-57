// quality pass 14: THE ISOLATION SCAN. Reputation changes what the city says, never a stat, an attribute, a score, a rating, a
// difficulty or a payout. That is held here by reading the source, both ways:
//   1. nothing under lib/reputation or components/reputation imports a module that decides XP, attributes, ratings, money,
//      rewards or payouts;
//   2. nothing outside a short named list imports lib/reputation at all, and no file in a money / XP / attribute / server folder
//      ever may. The list is the feeds and the surfaces, each with its reason.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const rel = (p: string): string => relative(ROOT, p).split(sep).join('/');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e.startsWith('.')) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts)$/.test(e)) out.push(p);
  }
  return out;
}
/** Every module a file imports (static, dynamic, re-export, require), comments included on purpose: stricter is fine here. */
function importsOf(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) out.push(m[1]);
  return out;
}
const isTest = (p: string): boolean => /\.(test|spec)\.(ts|tsx|mts)$/.test(p);

/** A module that decides a stat, a rating, XP, money or a payout (by any segment of its path). */
const FORBIDDEN = /(^|\/)(wallet|payments?|payouts?|stripe[\w-]*|economy[\w-]*|credits|studio-credits|ledger|ladder-payouts|session-payout|rewards|shop|store|store-terms|seller|fees|entitlements|shard-packs|cosmetics|progression|player-level|mastery|season|streak|prq[\w-]*|arena[\w-]*|competition|sessions|db|prisma|auth|api)(\/|\.ts$|$)/;
const forbidden = (spec: string): boolean => {
  // this lane's own ledger.ts and store.ts are relative imports inside lib/reputation: not the app's lib/ledger or lib/store
  if (spec.startsWith('./')) return false;
  return FORBIDDEN.test(spec.replace(/^@\//, '')) || /attribute|xp\b|Xp[A-Z]|payout|wallet/i.test(spec);
};

describe('the scanner (control)', () => {
  it('reads every kind of import, and knows a forbidden module from an allowed one', () => {
    const src = "import a from '@/lib/wallet/x';\nexport { b } from '../progression';\nconst c = await import('@/lib/payments/y');\nconst d = require('@/lib/db');\nimport './side';";
    expect(importsOf(src)).toEqual(['@/lib/wallet/x', '../progression', '@/lib/payments/y', '@/lib/db', './side']);
    for (const bad of ['@/lib/wallet/dailyKey', '@/lib/progression', '@/lib/progression/upgradeGate', '@/lib/session-payout', '@/lib/economy-caps', '@/lib/stripe', '@/lib/prq-engine',
      '@/lib/player-level', '@/lib/rewards/shareRef', '@/lib/season/track', '@/lib/hoops/attributes', '@/lib/db', '@/lib/ledger', '@/lib/store/catalogue', '@/app/api/sessions/route']) expect(forbidden(bad), bad).toBe(true);
    for (const ok of ['./ledger', './store', './places', '@/lib/feel-panel/feel', '@/components/ui/fel', 'react', '@/lib/performance-grade/types', '@/components/games/perf-grade/grade-card', '@/lib/reputation/lines']) expect(forbidden(ok), ok).toBe(false);
  });
});

describe('lib/reputation and components/reputation import nothing that decides a stat or a payout', () => {
  const mine = [...walk(join(ROOT, 'lib', 'reputation')), ...walk(join(ROOT, 'components', 'reputation'))].filter((p) => !isTest(p));
  it('found the files', () => {
    expect(mine.map(rel).sort()).toEqual([
      'components/reputation/reputation-card.tsx', 'components/reputation/run-feed.tsx', 'components/reputation/when-on.tsx',
      'lib/reputation/feed.ts', 'lib/reputation/index.ts', 'lib/reputation/ledger.ts', 'lib/reputation/lines.ts', 'lib/reputation/places.ts',
      'lib/reputation/rivals.ts', 'lib/reputation/store.ts', 'lib/reputation/switches.ts', 'lib/reputation/view.ts',
    ]);
  });
  it('none of them imports a forbidden module', () => {
    const bad: string[] = [];
    for (const p of mine) for (const spec of importsOf(readFileSync(p, 'utf8'))) if (forbidden(spec)) bad.push(`${rel(p)} -> ${spec}`);
    expect(bad).toEqual([]);
  });
  it('the pure core (ledger, rivals, places, lines, view) imports only its own folder: no clock, no storage, no switch, no network', () => {
    for (const f of ['ledger.ts', 'rivals.ts', 'places.ts', 'lines.ts', 'view.ts']) {
      const src = readFileSync(join(ROOT, 'lib', 'reputation', f), 'utf8');
      for (const spec of importsOf(src)) expect(spec.startsWith('./'), `${f} -> ${spec}`).toBe(true);
      expect(/\bDate\.now\b|\bnew Date\b|localStorage|sessionStorage|\bfetch\s*\(|Math\.random|\bwindow\b/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')), f).toBe(false);
    }
  });
  it('nothing in the folder talks to a server: no fetch, no route, no server action', () => {
    for (const p of mine) {
      const src = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
      expect(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|['"]use server['"]|\/api\//.test(src), rel(p)).toBe(false);
    }
  });
});

describe('who may import lib/reputation', () => {
  /** The feeds and the surfaces, each with its reason. Anything else importing lib/reputation fails here: add it with a reason,
   *  and never a module that decides a stat, a score, a difficulty or a payout. */
  const ALLOWED: Record<string, string> = {
    'components/games/game-shell.tsx': 'the feed: mounts the end card piece that counts an accepted run (reads the switch only)',
    'app/play/city/lifeTwo.tsx': 'the feed: an errand place opened from the city',
    // quality pass 15 (Tournament Hype and World Events): two readers and their tests. Neither decides a stat, a score or a payout.
    'lib/hype/index.ts': 'pass 15, a surface: Tournament Hype reads the venue step and the rivals there, and hands back words and flags',
    'lib/adventure/city/cityRepLink.ts': 'pass 15, the one city file: hands the place step to the city people, and a finished World Event to recordWorldEvent',
    'lib/hype/hype.test.ts': 'pass 15: seeds a device store to check what hype reads',
    'lib/adventure/city/cityEvents.test.ts': 'pass 15: checks a finished World Event against the ledger and its caps',
    // quality pass 20 (crews): one reader. It hands the crew card place steps and city rivals as words and links; it decides no stat, score or payout.
    // the owner's switch-on pictures: a script that builds a made-up player on a local page. It never ships with the app.
    'scripts/probes/visual-pass/sample-entry.tsx': 'a picture script, not the app: seeds a sample ledger in the test browser and draws the run feed',
    'lib/crews/rivalry.ts': 'pass 20, a surface: the crew card reads the local player\'s step at the crew home place and the live city rivals (read API only)',
    // quality pass 21 (tournaments): one door. It reads the city rival cast and place names (constants), and files a tournament won through the existing World Event entry; it decides no stat, score or payout.
    'lib/tournaments/cast.ts': 'pass 21, a surface and a feed: the solo tournament reads RIVAL_CAST and REP_PLACES, and a title won is counted once through recordWorldEvent (behind tourney.reputation)',
  };
  const importers: Array<{ file: string; spec: string }> = [];
  for (const top of ['app', 'components', 'lib', 'scripts', 'tests']) {
    for (const p of walk(join(ROOT, top))) {
      const file = rel(p);
      if (file.startsWith('lib/reputation/') || file.startsWith('components/reputation/')) continue;
      const src = readFileSync(p, 'utf8');
      if (!src.includes('reputation')) continue;
      for (const spec of importsOf(src)) if (/(^|\/)(lib|components)\/reputation(\/|$)/.test(spec.replace(/^@\//, '')) || /(^|\/)reputation(\/|$)/.test(spec) && spec.startsWith('.')) importers.push({ file, spec });
    }
  }
  it('only the named feeds and surfaces do', () => {
    const allowed = new Set([...Object.keys(ALLOWED), 'app/train/page.tsx']);   // app/train/page.tsx: the surface, mounts the card
    expect(importers.filter((i) => !allowed.has(i.file)).map((i) => `${i.file} -> ${i.spec}`)).toEqual([]);
    for (const f of allowed) expect(importers.some((i) => i.file === f), f).toBe(true);
  });
  it('no file in a money, XP, attribute, rating or server folder imports it', () => {
    const bad = importers.filter((i) => forbidden(i.file) || i.file.startsWith('app/api/') || i.file.startsWith('prisma/'));
    expect(bad).toEqual([]);
  });
});
