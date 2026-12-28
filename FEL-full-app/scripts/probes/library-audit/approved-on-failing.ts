// LIBRARY clip fixes (2026-12-27): the approved exercises whose demo is a loop on the motion guard's list, and the group
// sessions' asks. Reads the data files and the allowlist only (no rig).
//   npx tsx scripts/probes/library-audit/approved-on-failing.ts [name words…]
// With words: every entry whose name holds all of them, with its status and loop (to find whether a loop is wanted).
import { loadLibraryFiles } from '../../../lib/library/files';
import { authoredDemoFor, HIDDEN_DEMOS } from '../../../lib/library/demo';
import { KNOWN_FAILING } from '../../library-clip-quality-allowlist';

const all = loadLibraryFiles();
const words = process.argv.slice(2).map((w) => w.toLowerCase());
if (words.length) {
  for (const e of all) if (words.every((w) => e.name.toLowerCase().includes(w))) console.log(`${e.review.status.padEnd(9)} ${e.slug.padEnd(44)} ${e.name.padEnd(44)} ${e.family}/${e.variation} -> ${authoredDemoFor(e)?.clip ?? '(no loop)'}`);
} else {
  const by = new Map<string, string[]>();
  for (const e of all) { if (e.review.status !== 'approved') continue; const c = authoredDemoFor(e)?.clip; if (c && KNOWN_FAILING[c]) by.set(c, [...(by.get(c) ?? []), e.name]); }
  let n = 0;
  for (const [c, names] of [...by.entries()].sort((a, b) => b[1].length - a[1].length)) { n += names.length; console.log(`${c.padEnd(34)} [${KNOWN_FAILING[c].fails.join(',')}]${c in HIDDEN_DEMOS ? ' HIDDEN' : ''} ${names.length}: ${names.slice(0, 4).join(' | ')}`); }
  console.log(`// ${n} approved exercises on ${by.size} listed loops`);
}
