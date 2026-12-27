// LIBRARY-AUDIT (2026-12-26, audit only): what the exercise library holds, counted from the data files themselves.
//   npx tsx scripts/probes/library-audit/counts.ts [out.json]
// Reads data/library/** through lib/library/files.ts and the demo chooser (lib/library/demo.ts); writes nothing to the repo.
import fs from 'node:fs';
import { loadLibraryFiles } from '../../../lib/library/files';
import { demoFor, DEMO_CLIPS, DEMO_PROPS, reviewMovementOf, muscleMap } from '../../../lib/library/demo';
import { EXERCISE_CLIPS } from '../../../lib/babylon/anim/authored/exercise';
import { MUSCLES, EQUIPMENT, CATEGORIES } from '../../../lib/library/vocab';
import { MUSCLE_REGIONS } from '../../../lib/library/anatomy';

const all = loadLibraryFiles();
const tally = <T,>(xs: T[], key: (x: T) => string | string[]) => { const m: Record<string, number> = {}; for (const x of xs) for (const k of [key(x)].flat()) m[k] = (m[k] ?? 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
const pct = (n: number, d: number) => `${n} of ${d} (${(100 * n / d).toFixed(1)}%)`;
const bases = all.filter((e) => !e.variantOf);
const withDemo = all.filter((e) => demoFor(e));
const clipUse = tally(withDemo, (e) => demoFor(e)!.clip);
const out = {
  entries: all.length,
  bases: bases.length, variants: all.length - bases.length,
  status: tally(all, (e) => e.review.status),
  source: tally(all, (e) => e.source.kind),
  category: tally(all, (e) => e.category),
  level: tally(all, (e) => e.level),
  pattern: tally(all, (e) => e.pattern),
  youthOk: all.filter((e) => e.youthOk).length,
  demo: {
    entriesWithLoop: pct(withDemo.length, all.length),
    basesWithLoop: pct(bases.filter((e) => demoFor(e)).length, bases.length),
    approvedWithLoop: pct(all.filter((e) => e.review.status === 'approved' && demoFor(e)).length, all.filter((e) => e.review.status === 'approved').length),
    byCategory: Object.fromEntries(CATEGORIES.map((c) => { const xs = all.filter((e) => e.category === c.id); return [c.id, pct(xs.filter((e) => demoFor(e)).length, xs.length)]; })),
    distinctLoopsUsed: Object.keys(clipUse).length,
    demoClipsListed: DEMO_CLIPS.length,
    exerciseBuilders: EXERCISE_CLIPS.length,
    buildersNoEntryPlays: EXERCISE_CLIPS.filter((c) => !clipUse[c]).length,
    mostShared: Object.entries(clipUse).slice(0, 12),
    video: all.filter((e) => e.demo.videoUrl).length,
    imageRef: all.filter((e) => e.demo.imageRef).length,
    holds: withDemo.filter((e) => demoFor(e)!.hold != null).length,
  },
  props: {
    loopsWithProp: Object.keys(DEMO_PROPS).length,
    propKinds: [...new Set(Object.values(DEMO_PROPS))].length,
    equipment: Object.fromEntries(EQUIPMENT.map((q) => { const xs = all.filter((e) => (e.equipment as string[]).includes(q.id)); const d = xs.filter((e) => demoFor(e)); const p = d.filter((e) => DEMO_PROPS[demoFor(e)!.clip]); return [q.id, `${xs.length} entries, ${d.length} with a loop, ${p.length} with a drawn prop`]; })),
    noEquipment: all.filter((e) => e.equipment.length === 0).length,
  },
  muscles: {
    vocab: MUSCLES.length,
    regionsPainted: Object.keys(MUSCLE_REGIONS).length,
    anatomyKeys: [...new Set(MUSCLES.map((m) => (m as { anatomyKey?: string }).anatomyKey))].length,
    entriesWithPrimary: pct(all.filter((e) => e.primaryMuscles.length).length, all.length),
    entriesWithSecondary: pct(all.filter((e) => e.secondaryMuscles.length).length, all.length),
    entriesWithPaintablePrimary: pct(all.filter((e) => muscleMap(e).primary.some((k) => MUSCLE_REGIONS[k])).length, all.length),
    primaryTally: tally(all, (e) => e.primaryMuscles as string[]),
  },
  text: {
    setup: pct(all.filter((e) => e.setup?.trim()).length, all.length),
    cues1plus: pct(all.filter((e) => e.cues.length >= 1).length, all.length),
    cuesMean: +(all.reduce((s, e) => s + e.cues.length, 0) / all.length).toFixed(2),
    faults1plus: pct(all.filter((e) => e.faults.length >= 1).length, all.length),
    faultsMean: +(all.reduce((s, e) => s + e.faults.length, 0) / all.length).toFixed(2),
    cautions: pct(all.filter((e) => e.cautions.length).length, all.length),
    regression: pct(all.filter((e) => e.regressionId).length, all.length),
    progression: pct(all.filter((e) => e.progressionId).length, all.length),
    either: pct(all.filter((e) => e.regressionId || e.progressionId).length, all.length),
    basesEither: pct(bases.filter((e) => e.regressionId || e.progressionId).length, bases.length),
    danglingLinks: all.filter((e) => [e.regressionId, e.progressionId, e.variantOf].some((id) => id && !all.some((x) => x.id === id))).length,
    aliases: pct(all.filter((e) => e.aliases.length).length, all.length),
    distinctCueLines: new Set(all.flatMap((e) => e.cues)).size, cueLines: all.reduce((s, e) => s + e.cues.length, 0),
    distinctSetups: new Set(all.map((e) => e.setup)).size,
    distinctFaults: new Set(all.flatMap((e) => e.faults.map((f) => f.fault))).size, faultLines: all.reduce((s, e) => s + e.faults.length, 0),
    sourceUrl: pct(all.filter((e) => e.source.url).length, all.length),
    licences: tally(all, (e) => e.source.licence),
  },
  cameraReview: { entries: pct(all.filter((e) => reviewMovementOf(e)).length, all.length), by: tally(all.filter((e) => reviewMovementOf(e)), (e) => reviewMovementOf(e)!) },
  sport: tally(all, (e) => e.sportTags as string[]), goals: tally(all, (e) => e.goals as string[]),
};
const file = process.argv[2];
if (file) fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
