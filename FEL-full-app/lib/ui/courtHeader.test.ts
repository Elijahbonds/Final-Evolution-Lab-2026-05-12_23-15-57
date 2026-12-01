// courtHeader (lib/ui/courtHeader.ts): the hoops game header names the court the player picked. Pins the knob's two ends, that the
// light copy of the court names, ids and storage key matches the real module (lib/babylon/nexus/courtLocations.ts), that the
// modes named are exactly the shells whose game reads the pick, and the wiring in the shell. Pictures: the lane's probe.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { COURT_LOCATIONS, COURT_LOCATION_IDS, COURT_LOCATION_KEY } from '@/lib/babylon/nexus/courtLocations';
import { COURT_HEADER_NAME, COURT_NAMES, COURT_PICK_KEY, COURT_PICK_MODES, courtHeaderName, headerVenue, pickedCourt } from './courtHeader';

const read = (f: string) => readFileSync(f, 'utf8');

describe('ui.courtHeaderName', () => {
  it('ships ON as measured; its catalogue row matches; 0..1', () => {
    expect(COURT_HEADER_NAME).toBe(1);
    const k = FEEL_KNOB_BY_ID.get('ui.courtHeaderName')!;
    expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]);
    expect(courtHeaderName()).toBe(true);
    expect(k.label).not.toMatch(/['"&<>]/);
  });
  it('the light copy matches the real courts: every ready court, its name, the storage key', () => {
    const ready = COURT_LOCATION_IDS.filter((id) => COURT_LOCATIONS[id].ready);
    expect(Object.keys(COURT_NAMES).sort()).toEqual([...ready].sort());
    for (const id of ready) expect(COURT_NAMES[id]).toBe(COURT_LOCATIONS[id].name);
    expect(COURT_PICK_KEY).toBe(COURT_LOCATION_KEY);
  });
  it('reads the pick the way the game does: ?location= wins, then the remembered pick, then Venice', () => {
    expect(pickedCourt('?location=canopy', 'blossom')).toBe('canopy');
    expect(pickedCourt('?location=nowhere', 'blossom')).toBe('blossom');
    expect(pickedCourt('', 'mars')).toBe('venice');
    expect(pickedCourt('', null)).toBe('venice');
  });
  it('on: the picked court for the five hoops shells; Venice and every other mode print the loader\'s venue', () => {
    expect(headerVenue('hoops1v1', 'Venice Beach Court', 'canopy', true)).toBe('Canopy Court');
    expect(headerVenue('threePoint', 'Venice Beach Court', 'blossom', true)).toBe('Blossom Park');
    expect(headerVenue('hoops1v1', 'Venice Beach Court', 'venice', true)).toBe('Venice Beach Court');
    expect(headerVenue('tennis', 'Venice Tennis Court', 'canopy', true)).toBe('Venice Tennis Court');
    expect(headerVenue('carnival', 'Venice Beach Carnival', 'orbit', true)).toBe('Venice Beach Carnival');
  });
  it('off: the loader\'s venue, always (today)', () => {
    for (const m of COURT_PICK_MODES) expect(headerVenue(m, 'Venice Beach Court', 'canopy', false)).toBe('Venice Beach Court');
  });
  it('the five modes are the shells whose game reads the pick (each loader names one, each game component reads readCourtLocation)', () => {
    const loaders: Record<string, string> = { hoops1v1: 'onevone', hoops3v3: 'threevthree', dunkContest: 'dunk', dunkduel: 'dunkduel', threePoint: 'threepoint' };
    expect([...COURT_PICK_MODES].sort()).toEqual(Object.keys(loaders).sort());
    for (const [mode, dir] of Object.entries(loaders)) expect(read(`app/play/${dir}/_components/loader.tsx`)).toMatch(new RegExp(`mode="${mode}"`));
    for (const f of ['basketball-babylon', 'three-v-three-babylon', 'dunk-babylon', 'dunkduel-babylon', 'three-point-babylon']) {
      expect(read(`components/games/${f}.tsx`)).toMatch(/location: readCourtLocation\(\)/);
    }
  });
  it('the shell prints it in the header, read after mount (the server and first paint say the loader\'s venue)', () => {
    const shell = read('components/games/game-shell.tsx');
    expect(shell).toMatch(/\{headerVenue\(mode, venue, court\)\}<\/p>/);
    expect(shell).toMatch(/useState\('venice'\);\n\s*useEffect\(\(\) => \{ setCourt\(readPickedCourt\(\)\); \}, \[\]\);/);
  });
});
