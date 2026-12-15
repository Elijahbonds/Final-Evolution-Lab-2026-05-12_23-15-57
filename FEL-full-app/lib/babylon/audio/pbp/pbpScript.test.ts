// lane/hoops-sound: the booth's production script is the lines in pbpLines.ts, row for row, and the importer can read it.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseTarget, rowsFromCsv, splitFileId } from '../voice/voiceScript';
import { allPbpLines } from './pbpLines';
import { PBP_SCRIPT_PATH, pbpScriptCsv, pbpScriptRows } from './pbpScript';
import { BOOTH_CAST, BOOTH_GROUP } from './boothIds';

describe('the booth production script', () => {
  it(`${PBP_SCRIPT_PATH} is up to date (npx tsx scripts/mic/pbp-script.mts writes it)`, () => {
    expect(readFileSync(PBP_SCRIPT_PATH, 'utf8')).toBe(pbpScriptCsv());
  });
  it('one row per line, ids and targets agree, and the importer parses it', () => {
    const rows = rowsFromCsv(readFileSync(PBP_SCRIPT_PATH, 'utf8'), 'booth.csv');
    expect(rows.length).toBe(allPbpLines().length);
    expect(rows.length).toBe(pbpScriptRows().length);
    for (const r of rows) {
      const t = parseTarget(r.target)!, id = splitFileId(r.id)!;
      expect(t.voice).toBe(BOOTH_CAST); expect(t.group).toBe(BOOTH_GROUP);
      expect(id.voice).toBe(BOOTH_CAST); expect(id.lineId).toBe(t.lineId);
      expect(r.maxSec).toBeGreaterThan(0); expect(r.maxSec).toBeLessThan(8);
    }
  });
  it('the booth bank ships empty (no take is rendered yet), in the bank format THE MIC reads', () => {
    const bank = JSON.parse(readFileSync(`public/audio/voice/v1/${BOOTH_CAST}/${BOOTH_GROUP}.json`, 'utf8'));
    expect(bank).toEqual({ cast: BOOTH_CAST, group: BOOTH_GROUP, bank: '', lines: [] });
  });
});
