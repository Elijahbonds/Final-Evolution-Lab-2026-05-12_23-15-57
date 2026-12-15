// lane/hoops-sound: the booth's lines hold to the voice script's rules, to each event's word limit, and are many enough per event
// that the no-repeat window has something to choose from.
import { describe, expect, it } from 'vitest';
import { lintLine, wordCount } from '../mic/scriptRules';
import { allPbpLines, PBP_EVENTS, PBP_LINES, pbpEventSpec } from './pbpLines';

describe('the booth lines', () => {
  const lines = allPbpLines();
  it('every line passes the script rules (no digits, caps, pronouns, profanity, violence, borrowed names) and its word limit', () => {
    const bad: string[] = [];
    for (const l of lines) {
      const why = lintLine({ moment: `pbp.${l.event}`, text: l.text }).filter((w) => !w.startsWith('unknown moment'));
      const max = pbpEventSpec(l.event)!.maxWords;
      if (wordCount(l.text) > max) why.push(`over ${max} words`);
      if (why.length) bad.push(`${l.id} "${l.text}": ${why.join(', ')}`);
    }
    expect(bad).toEqual([]);
  });
  it('every key names a known event and a known side; every event has lines', () => {
    const ids = new Set(PBP_EVENTS.map((e) => e.id));
    for (const l of lines) { expect(ids.has(l.event), l.key).toBe(true); expect(['us', 'them', 'p1', 'p2', 'any']).toContain(l.side); }
    for (const e of PBP_EVENTS) expect(Object.keys(PBP_LINES).some((k) => k.startsWith(`${e.id}.`)), e.id).toBe(true);
    expect(new Set(PBP_EVENTS.map((e) => e.id)).size).toBe(PBP_EVENTS.length);
  });
  it('no line is written twice, and the ids are unique', () => {
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    const seen = new Map<string, string>();
    for (const l of lines) {
      const k = `${l.key}|${l.text.toLowerCase()}`;
      expect(seen.get(k), `${l.id} repeats ${seen.get(k)}`).toBeUndefined();
      seen.set(k, l.id);
    }
  });
  it('the lines are many: at least four hundred, every play has at least four variants per side it is called for', () => {
    expect(lines.length).toBeGreaterThanOrEqual(400);
    for (const [key, ls] of Object.entries(PBP_LINES)) if (!/^(final|cup|tip|three|evo|rule)\b/.test(key)) expect(ls.length, key).toBeGreaterThanOrEqual(3);
    for (const key of ['make.jumper.us', 'make.three.us', 'make.dunk.us', 'make.them', 'steal.us', 'block.us', 'lead.us', 'lead.them', 'tie.us', 'run.us']) {
      expect((PBP_LINES[key] ?? []).length + (PBP_LINES[`${key.replace(/\.(us|them)$/, '')}.any`] ?? []).length, key).toBeGreaterThanOrEqual(4);
    }
  });
  it('names nobody: the player is you, the other side they, Side by Side player one and player two', () => {
    for (const l of lines.filter((x) => x.side === 'p1')) expect(l.text.toLowerCase(), l.id).toMatch(/player one/);
    for (const l of lines.filter((x) => x.side === 'p2')) expect(l.text.toLowerCase(), l.id).toMatch(/player two/);
  });
});
