// Writes THE BOOTH's production script (tools/voice/script-pbp/booth.csv) from lib/babylon/audio/pbp/pbpLines.ts (lane/hoops-sound).
//   npx tsx tools/voice/pbp-script.mts            write it
//   npx tsx tools/voice/pbp-script.mts --check    exit 1 when the file is out of date
// Then render every row with the provider voice chosen for THE BOOTH (tools/voice/PERSONAS.md) and import:
//   npx tsx tools/voice/import-voices.mts <rendered folder> --script tools/voice/script-pbp
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ns from '../../lib/babylon/audio/pbp/pbpScript';

const m = ((ns as unknown as { default?: typeof ns }).default ?? ns) as typeof ns;
const APP = join(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(APP, m.PBP_SCRIPT_PATH);
const csv = m.pbpScriptCsv();
if (process.argv.includes('--check')) {
  const same = existsSync(out) && readFileSync(out, 'utf8') === csv;
  console.log(same ? `${m.PBP_SCRIPT_PATH}: up to date` : `${m.PBP_SCRIPT_PATH}: out of date, run npx tsx tools/voice/pbp-script.mts`);
  process.exit(same ? 0 : 1);
}
writeFileSync(out, csv);
console.log(`${m.pbpScriptRows().length} lines → ${m.PBP_SCRIPT_PATH}`);
