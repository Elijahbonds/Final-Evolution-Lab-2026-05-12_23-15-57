// GROUP-SESSIONS (2026-12-29): which demo a station's card shows (plan section 16). The loop is the LIBRARY's choice;
// this file holds the session's copy of each entry's tags to the library's own rows, and the fallback to null.
import { describe, expect, it } from 'vitest';
import { demoFor } from '@/lib/library/demo';
import { loadLibraryFiles } from '@/lib/library/files';
import { STATION_LIBRARY_TAGS, stationDemo } from './stationDemo';
import { stationsOf } from './template';
import { SHORT_SESSION } from './templates/short';
import { STATION_CIRCUIT } from './templates/stationCircuit';

const library = loadLibraryFiles();
const stations = [...stationsOf(STATION_CIRCUIT), ...stationsOf(SHORT_SESSION)];

describe('a station\'s demo', () => {
  it('every station of every template has a row, and each row is the library entry\'s own tags', () => {
    for (const s of stations) {
      const row = STATION_LIBRARY_TAGS[s.libraryId];
      const entry = library.find((e) => e.id === s.libraryId);
      expect(entry, s.libraryId).toBeTruthy();
      expect(row, s.libraryId).toEqual({ family: entry!.family, variation: entry!.variation, equipment: [...entry!.equipment] });
    }
    // and no row is for an entry the library does not have
    for (const id of Object.keys(STATION_LIBRARY_TAGS)) expect(library.some((e) => e.id === id), id).toBe(true);
  });

  it('the loop is whatever the library\'s rule says for that entry, hold and all: nothing is chosen here', () => {
    for (const s of stations) {
      const want = demoFor(library.find((e) => e.id === s.libraryId)!);
      const got = stationDemo(s);
      if (want === null) expect(got, s.libraryId).toBeNull();   // the library hid it or has no faithful loop: the fallback
      else expect(got, s.libraryId).toEqual({ clip: want.clip, hold: want.hold, equipment: STATION_LIBRARY_TAGS[s.libraryId].equipment });
    }
  });

  it('a reading, not a rule: which default stations have a loop today', () => {
    const rows = stationsOf(STATION_CIRCUIT).map((s) => `${s.id}=${stationDemo(s)?.clip ?? 'none'}`);
    console.log('station demos today:', rows.join(' '));
    expect(rows).toHaveLength(10);
  });

  it('a station whose entry has no row, or a name that is not an entry at all, has no demo (the neutral fallback)', () => {
    expect(stationDemo({ libraryId: 'not-a-library-entry' })).toBeNull();
    expect(stationDemo({ libraryId: 'toString' })).toBeNull();
    expect(stationDemo({ libraryId: '' })).toBeNull();
  });
});
