// Every mode the game can mount has its line in the party's fixed list (server/netd/src/activityLines.ts), and so do the
// city's and Venice's courts. Read from the source, so a new mode names itself here.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { knownActivity } from '@/server/netd/src/activityLines';
import { ONLINE_MODES } from '@/server/netd/src/partyRules';
import { PARTY_MODES } from '@/lib/party/catalog';
import { CITY_PARTY_PLACES, cityActivity } from '@/lib/adventure/city/cityLinks';
import { veniceActivity } from '@/lib/adventure/venice/hubReturn';
import { activityLine } from './activity';

const dir = join(process.cwd(), 'lib/babylon/modes');
const src = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
/** `foo-me`, `foo-rival`, `foo-support`: a cast member's stage name, not a mode. */
const cast = /-(me|rival|support)$/;
const ids = [...new Set([...src.matchAll(/(?:\bmodeId|MODE_ID)\s*[:=]\s*'([\w-]+)'/g)].map((m) => m[1]).filter((i) => !cast.test(i)))];

describe('the party activity line', () => {
  it('names every mode, and the scan finds them', () => {
    expect(ids.length).toBeGreaterThan(35);
    const all = [...ids, ...ONLINE_MODES.map((m) => m.id), ...PARTY_MODES.flatMap((m) => [m.id, m.infoKey])];
    expect(all.filter((i) => activityLine(i, '') === null)).toEqual([]);
  });
  it('names every court a host starts from', () => {
    for (const s of Object.keys(CITY_PARTY_PLACES)) expect(knownActivity(cityActivity(s)), s).toBe(cityActivity(s));
    for (const s of ['court.ones', 'court.run', 'court.flight', 'court.arc']) expect(knownActivity(veniceActivity(s)), s).toBeTruthy();
  });
  it('anything else is nothing', () => {
    for (const v of ['Playing with fire', 'hello', '', null, 3]) expect(knownActivity(v)).toBeNull();
    expect(activityLine('a_mode_nobody_listed', '')).toBeNull();
  });
});
