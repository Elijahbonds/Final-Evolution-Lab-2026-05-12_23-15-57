import { afterEach, describe, expect, it } from 'vitest';
import { feel, resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser, setShipped, shippedDef } from './feel';
import { FEEL_KNOB_BY_ID } from './knobs';
import { SHIP_ON } from './shipOn';
import { readFileSync } from 'node:fs';

const install = () => setShipped(new Map(SHIP_ON.map((id) => [id, 1])));
afterEach(() => { resetFeelForTests(); setShipped(null); });
describe('switched on for everyone', () => {
  it('every line is a real on/off switch that is 0 by itself, named once', () => {
    expect(new Set(SHIP_ON).size).toBe(SHIP_ON.length);
    for (const id of SHIP_ON) { const k = FEEL_KNOB_BY_ID.get(id); expect(k, id).toBeDefined(); expect([k!.def, k!.min, k!.step], id).toEqual([0, 0, 1]); }
  });
  it('is read as 1 by everyone once installed, and as the constant before', () => {
    setShipped(null); expect(feel('traverse.climb', 0)).toBe(0);
    install(); for (const id of SHIP_ON) expect(feel(id, 0), id).toBe(1); expect(feel('net.quickMatch', 0)).toBe(0);
  });
  it('the owner can still switch one off on their own device, and back', () => {
    install(); setFeelUser(true); setFeelSession(null); const k = FEEL_KNOB_BY_ID.get('traverse.climb')!;
    expect(shippedDef(k)).toBe(1); expect(setFeelOverride('traverse.climb', 0)).toBe(0); expect(feel('traverse.climb', 0)).toBe(0);
    setFeelOverride('traverse.climb', 1); expect(feel('traverse.climb', 0)).toBe(1);
  });
  it('holds nothing that is the owner’s own decision, and nothing that broke when it was tried', () => {
    for (const id of SHIP_ON) expect(id).not.toMatch(/^(net|rewards|advWin|crew|homes|gpu|prq|dunk|story|advStory|train)\.|nutrition|capturePixels|strainMap|athleteBrain|presence|MeAndShop|First60|^art\.(heroOne|castOne|ownerOne|growthReads)$|^anim\.(polishCarryOn|polishKnee|rigExtras|captureMovesOn)$/);
  });
  it('is loaded first by the page, on the server and in the browser', () => {
    expect(readFileSync('app/layout.tsx', 'utf8').split('\n')[0]).toContain("'@/lib/feel-panel/shipOn'");
    expect(readFileSync('components/providers.tsx', 'utf8').split('\n').filter((l) => l.startsWith('import'))[0]).toContain("'@/lib/feel-panel/shipOn'");
  });
});
