// A borrowed MC never names its home court (guestCourt.ts): on the shipped scripts, with the mapping cast.ts ships.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MC_BY_COURT, CAST } from './cast';
import { DAY_COURTS, guestLines, HOME_WORDS, MC_HOME } from './guestCourt';

const lines = (mc: string): { id: string; moment: string; text: string }[] => JSON.parse(readFileSync(join(__dirname, 'script', `${mc}.json`), 'utf8')).lines;

describe('a guest MC', () => {
  it('the homes are the cast\'s own: every MC with a court, and that court', () => {
    const mcs = CAST.filter((c) => c.role === 'mc' && c.court);
    expect(Object.keys(MC_HOME).sort()).toEqual(mcs.map((c) => c.id).sort());
    for (const c of mcs) { expect(MC_HOME[c.id]).toBe(c.court); expect(HOME_WORDS[c.id]).toBeInstanceOf(RegExp); }
  });
  it('at home nothing is dropped: the same array comes back (the five courts as before)', () => {
    for (const [court, mc] of Object.entries(MC_BY_COURT)) {
      if (MC_HOME[mc] !== court) continue;
      const l = lines(mc);
      expect(guestLines(mc, court, l)).toBe(l);
    }
    const l = lines('boardwalk');
    expect(guestLines('boardwalk', undefined, l)).toBe(l); expect(guestLines('scoop', 'recgym', l)).toBe(l);
  });
  it('away, no kept line names the home court, and most of the script is kept', () => {
    for (const court of ['recgym', 'lot', 'nightrun'] as const) {
      const mc = MC_BY_COURT[court], all = lines(mc), kept = guestLines(mc, court, all);
      expect(MC_HOME[mc]).not.toBe(court);
      for (const k of kept) expect(HOME_WORDS[mc].test(k.text), k.text).toBe(false);
      expect(kept.length).toBeGreaterThan(all.length * 0.7);
      expect(kept.length).toBeLessThan(all.length);
      // the plays themselves are still called
      for (const m of ['game.make', 'game.block', 'game.steal']) expect(kept.some((k) => k.moment.startsWith(m)), `${court} ${m}`).toBe(true);
    }
  });
  it('Uncle June does not say "Blossom" in the gym; Velvet does not say "rooftop" in the hall; nobody says "tonight" in the car park', () => {
    expect(guestLines('unclejune', 'recgym', lines('unclejune')).some((l) => /blossom|petal|park/i.test(l.text))).toBe(false);
    expect(guestLines('velvet', 'nightrun', lines('velvet')).some((l) => /rooftop|skyline/i.test(l.text))).toBe(false);
    expect(DAY_COURTS.has('lot')).toBe(true);
    expect(guestLines('unclejune', 'lot', lines('unclejune')).some((l) => /\b(tonight|night)\b/i.test(l.text))).toBe(false);
    expect(guestLines('velvet', 'nightrun', lines('velvet')).some((l) => /\btonight\b/i.test(l.text))).toBe(true);   // the night court keeps its night
  });
});
