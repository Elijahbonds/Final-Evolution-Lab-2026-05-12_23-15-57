#!/usr/bin/env -S npx tsx
// scripts/library/apply-coach-muscles.ts — writes scripts/library/coachMuscles.ts's answer into the data files already on disk.
// Run: npx tsx scripts/library/apply-coach-muscles.ts   (a second run changes nothing)
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { LibraryExercise } from '../../lib/library/types';
import { coachMuscles } from './coachMuscles';
import { DATA, writeEntries } from './common';

let n = 0;
for (const d of ['seed', 'authored']) for (const f of readdirSync(path.join(DATA, d)).filter((x) => x.endsWith('.json') && x !== 'SOURCE.json')) {
  const file = path.join(DATA, d, f);
  const before = JSON.parse(readFileSync(file, 'utf8')) as LibraryExercise[];
  const after = before.map(coachMuscles);
  const changed = after.filter((e, i) => JSON.stringify(e) !== JSON.stringify(before[i])).length;
  if (changed) { writeEntries(file, after); console.log(`${d}/${f}: ${changed}`); n += changed; }
}
console.log(`${n} entries changed`);
