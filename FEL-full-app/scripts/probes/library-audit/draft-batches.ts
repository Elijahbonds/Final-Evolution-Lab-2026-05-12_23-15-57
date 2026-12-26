// LIBRARY DRAFT BATCHES (2026-12-26, READ ONLY): proposes the order in which the draft exercises could be approved.
// Owner, fitness service card 2026-12-26: "In batches by family, clean demos first".
//
//   npx tsx scripts/probes/library-audit/clip-quality.ts <quality.json>          (about 3 minutes; every loop, both bodies)
//   npx tsx scripts/probes/library-audit/draft-batches.ts <quality.json> [out.json] [out.md]
//
// IT APPROVES NOTHING AND WRITES NOTHING TO THE LIBRARY. It reads data/library/** through lib/library/files.ts, the demo
// chooser (lib/library/demo.ts) and the clip-quality probe's readings, and prints lists. Approval is the owner's or a
// coach's, through the review screen (lib/library/server.ts reviewAct), never an agent's and never this script's.
//
// HOW AN ENTRY IS SORTED
//   demo      'clean'      its loop passes every gate of clip-quality.ts on both kit bodies
//             'failing'    its loop fails at least one gate on either body
//             'unmeasured' its demo is a court or game clip the probe does not sweep
//             'none'       it has no moving demo
//   text      'own'        at least one of its lines (setup, a cue, a mistake) is in no other entry of the library
//             'template'   every line it has is also in some other entry: a pure template duplicate
//   The batch number follows the owner's order: strength and conditioning first, clean demos first, own words first.
import fs from 'node:fs';
import { loadLibraryFiles } from '../../../lib/library/files';
import { demoFor } from '../../../lib/library/demo';
import { EXERCISE_CLIPS } from '../../../lib/babylon/anim/authored/exercise';

interface Reading { clip: string; body: string; fails: string[] }
type DemoState = 'clean' | 'failing' | 'unmeasured' | 'none';

const [qualityFile, outJson, outMd] = process.argv.slice(2);
if (!qualityFile || !fs.existsSync(qualityFile)) {
  console.error('usage: draft-batches.ts <quality.json> [out.json] [out.md]\n  make quality.json first: npx tsx scripts/probes/library-audit/clip-quality.ts <quality.json>');
  process.exit(2);
}
const readings = JSON.parse(fs.readFileSync(qualityFile, 'utf8')) as Reading[];
const swept = new Set(readings.map((r) => r.clip));
const failing = new Map<string, string[]>();
for (const r of readings) if (r.fails.length) failing.set(r.clip, [...new Set([...(failing.get(r.clip) ?? []), ...r.fails])]);
const built = new Set(EXERCISE_CLIPS);

const all = loadLibraryFiles();
const drafts = all.filter((e) => e.review.status === 'draft');

// every line of text in the library, and how many entries carry it
const lineUse = new Map<string, number>();
const linesOf = (e: (typeof all)[number]): string[] => [...new Set([e.setup, ...e.cues, ...e.faults.flatMap((f) => [f.fault, f.fix])].map((s) => (s ?? '').trim()).filter(Boolean))];
for (const e of all) for (const l of linesOf(e)) lineUse.set(l, (lineUse.get(l) ?? 0) + 1);
// the whole text as one signature, and how many entries share it exactly
const sigOf = (e: (typeof all)[number]) => JSON.stringify([e.setup, e.cues, e.faults.map((f) => f.fault)]);
const sigUse = new Map<string, number>();
for (const e of all) sigUse.set(sigOf(e), (sigUse.get(sigOf(e)) ?? 0) + 1);

function demoState(e: (typeof all)[number]): { state: DemoState; clip: string | null; fails: string[] } {
  const pick = demoFor(e);
  if (!pick) return { state: 'none', clip: null, fails: [] };
  if (!swept.has(pick.clip)) return { state: 'unmeasured', clip: pick.clip, fails: built.has(pick.clip) ? ['not-in-quality-file'] : [] };
  const f = failing.get(pick.clip);
  return f ? { state: 'failing', clip: pick.clip, fails: f } : { state: 'clean', clip: pick.clip, fails: [] };
}

const rows = drafts.map((e) => {
  const d = demoState(e);
  const lines = linesOf(e);
  const own = lines.filter((l) => lineUse.get(l) === 1).length;
  return {
    id: e.id, name: e.name, category: e.category as string, family: e.family, reviewBatch: e.review.batch,
    variantOf: e.variantOf ?? null, youthOk: e.youthOk, cautions: e.cautions.length, sourceUrl: !!e.source.url,
    demo: d.state, clip: d.clip, fails: d.fails,
    text: (own > 0 ? 'own' : 'template') as 'own' | 'template', ownLines: own, lines: lines.length, sameWholeText: sigUse.get(sigOf(e))! - 1,
  };
});

const SC = new Set(['strength', 'conditioning']);
// The owner's order. Each rule takes what the earlier rules left.
const RULES: { n: number; title: string; why: string; take: (r: (typeof rows)[number]) => boolean }[] = [
  { n: 1, title: 'Strength and conditioning: clean demo, words of its own', why: 'the owner\'s batch 1', take: (r) => SC.has(r.category) && r.demo === 'clean' && r.text === 'own' },
  { n: 2, title: 'Strength and conditioning: clean demo, template words only', why: 'the demo is ready; the words are shared with other entries and need a reviewer\'s eye or a rewrite first', take: (r) => SC.has(r.category) && r.demo === 'clean' },
  { n: 3, title: 'Trunk, power and plyometric: clean demo', why: 'the next gym families', take: (r) => ['core', 'power', 'plyometric'].includes(r.category) && r.demo === 'clean' },
  { n: 4, title: 'Mobility, recovery and prehab: clean demo', why: 'low load; prehab needs the "not a clinician" check on every line', take: (r) => ['mobility', 'recovery', 'prehab'].includes(r.category) && r.demo === 'clean' },
  { n: 5, title: 'Speed and agility, and sport skill: clean demo', why: 'most are basketball; they wait on the ball being drawn to read well', take: (r) => ['speed-agility', 'sport-skill'].includes(r.category) && r.demo === 'clean' },
  { n: 6, title: 'Any family: a court or game clip the probe has not measured', why: 'measure first (LIBRARY-VS-BAR slice 3 extends the sweep), then they join the batch of their family', take: (r) => r.demo === 'unmeasured' },
  { n: 7, title: 'Any family: no moving demo', why: 'approvable on words alone, but the shelf then shows an entry with no demo', take: (r) => r.demo === 'none' },
  { n: 8, title: 'Any family: the demo fails the motion check', why: 'held until the loop is fixed (the owner: "Hide the clearly broken demos"); fix by fault type, then re-sort', take: (r) => r.demo === 'failing' },
];
const left = new Set(rows.map((r) => r.id));
const batches = RULES.map((rule) => {
  const items = rows.filter((r) => left.has(r.id) && rule.take(r)).sort((a, b) => a.family.localeCompare(b.family) || a.name.localeCompare(b.name));
  for (const r of items) left.delete(r.id);
  return { ...rule, take: undefined, count: items.length, items };
});

const tally = <T,>(xs: T[], key: (x: T) => string) => { const m: Record<string, number> = {}; for (const x of xs) m[key(x)] = (m[key(x)] ?? 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
const summary = {
  entries: all.length, drafts: drafts.length, approved: all.filter((e) => e.review.status === 'approved').length,
  loopsSwept: swept.size, loopsFailing: failing.size,
  draftsByDemo: tally(rows, (r) => r.demo), draftsByText: tally(rows, (r) => r.text), draftsByCategory: tally(rows, (r) => r.category),
  text: {
    cueLines: all.reduce((s, e) => s + e.cues.length, 0), distinctCueLines: new Set(all.flatMap((e) => e.cues)).size,
    draftsSharingTheirWholeTextWithAnother: rows.filter((r) => r.sameWholeText > 0).length,
  },
  unsorted: left.size,
  batches: batches.map((b) => ({ n: b.n, title: b.title, count: b.count, byCategory: tally(b.items, (r) => r.category), families: Object.keys(tally(b.items, (r) => r.family)).length, byText: tally(b.items, (r) => r.text), youthOk: b.items.filter((r) => r.youthOk).length, withCautions: b.items.filter((r) => r.cautions > 0).length, withSource: b.items.filter((r) => r.sourceUrl).length, failTypes: tally(b.items.flatMap((r) => r.fails), (f) => f) })),
};
console.log(JSON.stringify(summary, null, 1));
if (outJson) fs.writeFileSync(outJson, JSON.stringify({ summary, batches }, null, 1));
if (outMd) {
  const md: string[] = [];
  for (const b of batches) {
    md.push(`### Batch ${b.n}. ${b.title} (${b.count})`, '');
    const fam = new Map<string, typeof b.items>();
    for (const r of b.items) fam.set(r.family, [...(fam.get(r.family) ?? []), r]);
    for (const [f, xs] of [...fam.entries()].sort((a, c) => a[0].localeCompare(c[0]))) md.push(`- **${f}** (${xs.length}): ${xs.map((r) => `\`${r.id}\`${r.fails.length && b.n === 8 ? ` [${r.fails.join(', ')}]` : ''}`).join(', ')}`);
    md.push('');
  }
  fs.writeFileSync(outMd, md.join('\n'));
}
