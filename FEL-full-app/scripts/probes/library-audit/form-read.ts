// lane/workout-moves (2026-12-28): the form reading (lib/babylon/anim/authored/clipForm.ts) of every exercise loop on both kit bodies, as a file.
//   npx tsx scripts/probes/library-audit/form-read.ts <out.json> [part/parts] [clip…]     (each quarter takes about a minute)
import fs from 'node:fs';
import path from 'node:path';
import { Logger } from '@babylonjs/core';
import { readForm, type FormBox, type FormReading } from '../../../lib/babylon/anim/authored/clipForm';
import { DEMO_PROPS, PROP_SHAPES } from '../../../lib/library/demo';
import { BODY_LIST, CLIP_NAMES } from './rig';
import { loadFormRig } from './form-rig';

process.chdir(path.join(__dirname, '..', '..', '..'));
Logger.LogLevels = Logger.ErrorLogLevel;
(async () => {
  const [out, ...rest] = process.argv.slice(2), part = /^\d+\/\d+$/.test(rest[0] ?? '') ? rest.shift()!.split('/').map(Number) : [1, 1];
  const names = rest.length ? rest : CLIP_NAMES.filter((_, i) => i % part[1] === part[0] - 1);
  const t0 = Date.now(), all: Record<string, Record<string, FormReading>> = {};
  for (const b of BODY_LIST) {
    const r = await loadFormRig(b);
    for (const c of names) { const g = r.rig.build(c); if (!g) continue; (all[c] ??= {})[b] = readForm(r.body, r.loop(g), DEMO_PROPS[c] ? (PROP_SHAPES[DEMO_PROPS[c]] as readonly FormBox[]) : []); g.dispose(); }
  }
  if (out === '-') for (const [c, x] of Object.entries(all)) for (const [b, r] of Object.entries(x)) console.log(c, b, JSON.stringify(r, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  else fs.writeFileSync(out, JSON.stringify(all, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
  console.error(`${names.length} loops in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(0);
})();
