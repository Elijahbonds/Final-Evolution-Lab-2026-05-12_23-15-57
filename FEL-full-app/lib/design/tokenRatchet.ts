// THE TOKEN RATCHET's counter (docs/QUALITY-PLAN.md Q2, guard rail "token ratchet"). The same four counts, by the same
// patterns, as scripts/probes/quality-audit/token-inventory.mts, over app/** and components/** (*.tsx, no tests, no api):
//   hex         a hex colour literal anywhere in the file
//   arbitrary   an arbitrary Tailwind colour class (bg-[#...], text-[rgb...])
//   alpha       a white / black alpha class (text-white/50)
//   token       a fel-* colour class (text-fel-dim)
// Node only (it reads the source tree): imported by lib/design/token-ratchet.test.ts and the probe that writes the baseline.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface TokenCount { hex: number; arbitrary: number; alpha: number; token: number }
export interface TokenInventory { total: TokenCount; areas: Record<string, TokenCount> }

const zero = (): TokenCount => ({ hex: 0, arbitrary: 0, alpha: 0, token: 0 });
const n = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

export function countTokens(src: string): TokenCount {
  return {
    hex: n(src, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g),
    arbitrary: n(src, /\b(?:bg|text|border|from|to|via|ring|fill|stroke|shadow)-\[(?:#|rgb|hsl)[^\]]*\]/g),
    alpha: n(src, /\b(?:bg|text|border)-(?:white|black)\/\d+/g),
    token: n(src, /\b(?:bg|text|border|from|to|via|ring)-fel-[a-z0-9-]+/g),
  };
}

/** The share of colour classes that go through the tokens, in percent. */
export const tokenShare = (c: TokenCount): number => {
  const all = c.token + c.arbitrary + c.alpha;
  return all === 0 ? 100 : (100 * c.token) / all;
};

/** A count's hand-made colours: what the ratchet only lets fall. */
export const rawColours = (c: TokenCount): number => c.hex + c.arbitrary + c.alpha;

const areaOf = (rel: string): string => {
  const r = rel.split('/');
  if (r[0] === 'app') return r.length > 2 ? `app/${r[1]}` : 'app/(root)';
  return `components/${r.length > 2 ? r[1] : '(root)'}`;
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { if (e !== 'api' && e !== 'node_modules') walk(p, out); continue; }
    if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(p);
  }
  return out;
}

export function tokenInventory(root: string): TokenInventory {
  const inv: TokenInventory = { total: zero(), areas: {} };
  for (const f of [...walk(join(root, 'app')), ...walk(join(root, 'components'))]) {
    const c = countTokens(readFileSync(f, 'utf8'));
    const a = (inv.areas[areaOf(relative(root, f))] ??= zero());
    for (const k of Object.keys(c) as (keyof TokenCount)[]) { a[k] += c[k]; inv.total[k] += c[k]; }
  }
  return inv;
}
