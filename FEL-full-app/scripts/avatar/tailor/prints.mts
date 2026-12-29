// prints: what each rival wears (scripts/avatar/rivalWear.mts) for the tailor's carry.py: the print pictures and one wear.json.
//   npx tsx scripts/avatar/tailor/prints.mts <dir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { writePrints } from '../rivalPrints.mts';
import * as wear from '../rivalWear.mts';
const dir = process.argv[2]; if (!dir) throw new Error('usage: prints.mts <dir>');
mkdirSync(dir, { recursive: true });
const table = Object.values(wear).find((v) => v && typeof v === 'object' && 'blaze' in (v as object)) as Record<string, wear.RivalWear>;
const out: Record<string, unknown> = {};
for (const [who, w] of Object.entries(table)) {
  await writePrints(dir, who, w.front, w.back);
  const sex = (JSON.parse(readFileSync(`public/models/rivals/${who}.json`, 'utf8')) as { sex: string }).sex;
  out[who] = { sex, top: w.top, topId: wear.TOP_ID[w.top], bottom: w.bottom, bottomId: wear.BOTTOM_ID[w.bottom], jersey: w.jersey, shorts: w.shorts, bands: w.topBands ?? [], bottomBands: w.bottomBands ?? [] };
}
writeFileSync(`${dir}/wear.json`, JSON.stringify(out, null, 1)); console.log(Object.keys(out).length, 'rivals');
