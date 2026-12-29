// lane/workout-moves (2026-12-28): how often a person meets each demo: which entries, which plans, which screens play it.
//   npx tsx scripts/probes/library-audit/usage.ts <out.json>
import fs from 'node:fs';
import { loadLibraryFiles } from '../../../lib/library/files';
import { authoredDemoFor, demoFor } from '../../../lib/library/demo';
import * as S from '../../../lib/library/surfaceDemo';
import { templateLibraryEntry } from '../../../lib/library/templateNames';
import { TEMPLATE_EXERCISES } from '../../../lib/coach/templateCatalogue';
import { SIGNATURE_PROGRAMS } from '../../../lib/signature/content';
import { expandPlan } from '../../../lib/signature/plan';

const all = loadLibraryFiles();
const use: Record<string, { approved: string[]; drafts: string[]; hold: number; screens: string[]; plans: string[]; category: string[]; equipment: string[] }> = {};
const row = (c: string) => (use[c] ??= { approved: [], drafts: [], hold: 0, screens: [], plans: [], category: [], equipment: [] });
const none: { name: string; family: string; variation: string; category: string; status: string }[] = [];
for (const e of all) {
  const d = authoredDemoFor(e); if (!d || !demoFor(e)) none.push({ name: e.name, family: e.family, variation: e.variation, category: e.category, status: e.review.status });
  if (!d) continue; const r = row(d.clip); (e.review.status === 'approved' ? r.approved : r.drafts).push(e.name); if (d.hold != null) r.hold++; r.category.push(e.category); r.equipment.push(...(e.equipment as string[]));
}
for (const [k, t] of [['drill', S.DRILL_DEMO_LOOPS], ['screen', S.SCREEN_DEMO_LOOPS], ['warmup', S.WARMUP_DEMO_LOOPS], ['catalogue', S.CATALOGUE_DEMO_LOOPS], ['lesson', S.LESSON_DEMO_LOOPS]] as const) for (const [id, c] of Object.entries(t)) if (c) row(c).screens.push(`${k}:${id}`);
for (const t of TEMPLATE_EXERCISES) { const name = t.catalogue.name, e = templateLibraryEntry(all, name), c = e ? authoredDemoFor(e)?.clip : S.catalogueDemoLoop(name); if (c) row(c).plans.push(`template:${name}`); }
const byId = new Map(all.map((e) => [e.id, e]));
for (const p of SIGNATURE_PROGRAMS) for (const id of new Set(expandPlan(p, { youth: false, cap: false }).flatMap((w) => w.sessions.flatMap((s) => s.items.map((i) => i.ex))))) { const e = byId.get(id), c = e && authoredDemoFor(e)?.clip; if (c) row(c).plans.push(`signature:${p.id}`); }
for (const r of Object.values(use)) { r.category = [...new Set(r.category)]; r.equipment = [...new Set(r.equipment)]; }
fs.writeFileSync(process.argv[2], JSON.stringify({ use, none, total: all.length }));
console.log(all.length, 'entries', Object.keys(use).length, 'loops', none.length, 'without a demo');
