// QUALITY-PLAN Q2: writes lib/design/token-ratchet.json, the baseline lib/design/token-ratchet.test.ts holds the pages to.
// Run it ONLY after a change that lowers the hand-made colours (or after a merge whose new numbers have been looked at):
//   npx tsx scripts/probes/quality-audit/token-ratchet.ts           print today's numbers against the baseline
//   npx tsx scripts/probes/quality-audit/token-ratchet.ts --write   save today's numbers as the baseline
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rawColours, tokenInventory, tokenShare, type TokenInventory } from '../../../lib/design/tokenRatchet';

const ROOT = join(__dirname, '..', '..', '..');
const FILE = join(ROOT, 'lib/design/token-ratchet.json');
const now = tokenInventory(ROOT);
const was = JSON.parse(readFileSync(FILE, 'utf8')) as TokenInventory & { measured: string };
console.log(`token share ${tokenShare(was.total).toFixed(1)} % -> ${tokenShare(now.total).toFixed(1)} %   hand-made colours ${rawColours(was.total)} -> ${rawColours(now.total)}`);
for (const [a, c] of Object.entries(now.areas)) { const w = was.areas[a]; if (!w || rawColours(c) !== rawColours(w)) console.log(`  ${a}: ${w ? rawColours(w) : 'new'} -> ${rawColours(c)}`); }
if (process.argv.includes('--write')) {
  const areas = Object.fromEntries(Object.entries(now.areas).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(FILE, JSON.stringify({ measured: new Date().toISOString().slice(0, 10), total: now.total, areas }, null, 1) + '\n');
  console.log('written', FILE);
}
