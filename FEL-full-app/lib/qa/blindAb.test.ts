// blindAb — the shuffle, the sealed key, the sheet and the score (quality pass 8, plan #58).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildSheet, keyText, mulberry32, scorePicks, sheetHtml, shuffled, type AbPair, type AbPicks } from './blindAb';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const pairs = (n: number, phase = 'Phase 5'): AbPair[] => Array.from({ length: n }, (_, i) => ({
  id: `mode${i}__desktop__a000.png`, phase, before: `/out/2026-12-21-before/mode${i}__desktop__a000.png`, after: `/out/2026-12-22-after/mode${i}__desktop__a000.png`,
  references: i === 0 ? ['/refs/ref-arena.png'] : [],
}));

describe('the seeded shuffle', () => {
  it('the same seed gives the same numbers; another seed does not', () => {
    const a = mulberry32(7), b = mulberry32(7), c = mulberry32(8);
    const xs = [a(), a(), a()], ys = [b(), b(), b()], zs = [c(), c(), c()];
    expect(xs).toEqual(ys); expect(xs).not.toEqual(zs);
    for (const x of xs) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });

  it('a shuffle keeps every item once and leaves its input alone', () => {
    const src = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = shuffled(src, mulberry32(3));
    expect([...out].sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(shuffled(src, mulberry32(3))).toEqual(out);
  });
});

describe('buildSheet', () => {
  it('is rebuilt exactly from its recorded seed', () => {
    const a = buildSheet(pairs(12), 20261222, 's1'), b = buildSheet(pairs(12), 20261222, 's1');
    expect(a).toEqual(b);
    expect(a.key.seed).toBe(20261222);
    expect(buildSheet(pairs(12), 99, 's1').key.entries.map((e) => e.pairId + e.after)).not.toEqual(a.key.entries.map((e) => e.pairId + e.after));
  });

  it('shuffles the order and the sides: over many pairs the after frame is on both sides, and not in input order', () => {
    const s = buildSheet(pairs(40), 5, 's');
    const sides = s.key.entries.map((e) => e.after);
    expect(sides.filter((x) => x === 'L').length).toBeGreaterThan(8);
    expect(sides.filter((x) => x === 'R').length).toBeGreaterThan(8);
    expect(s.key.entries.map((e) => e.pairId)).not.toEqual(pairs(40).map((p) => p.id));
    expect([...s.key.entries.map((e) => e.pairId)].sort()).toEqual(pairs(40).map((p) => p.id).sort());
  });

  it('the key says which side is the after frame, and the copies follow it', () => {
    const s = buildSheet(pairs(6), 11, 's');
    for (const e of s.key.entries) {
      const afterSrc = e.after === 'L' ? e.leftSource : e.rightSource, beforeSrc = e.after === 'L' ? e.rightSource : e.leftSource;
      expect(afterSrc).toContain('-after/'); expect(beforeSrc).toContain('-before/');
      const slot = s.slots.find((x) => x.n === e.n)!;
      expect(s.copies).toContainEqual({ from: e.leftSource, to: slot.left });
      expect(s.copies).toContainEqual({ from: e.rightSource, to: slot.right });
    }
    expect(s.slots.map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('references ride with their pair and are never a candidate', () => {
    const s = buildSheet(pairs(4), 2, 's');
    const withRef = s.key.entries.find((e) => e.pairId.startsWith('mode0'))!;
    const slot = s.slots.find((x) => x.n === withRef.n)!;
    expect(slot.references).toEqual([`pair-0${withRef.n}-ref1.png`]);
    expect(withRef.referenceSources).toEqual(['/refs/ref-arena.png']);
    expect(s.slots.filter((x) => x.references.length)).toHaveLength(1);
  });

  it('refuses nothing to compare, a pair of one frame, a repeated id and a seed that is not an integer', () => {
    expect(() => buildSheet([], 1, 's')).toThrow(/no pairs/);
    expect(() => buildSheet([{ id: 'a', phase: 'p', before: 'x', after: 'x' }], 1, 's')).toThrow(/two different frames/);
    expect(() => buildSheet([...pairs(1), ...pairs(1)], 1, 's')).toThrow(/share the id/);
    expect(() => buildSheet(pairs(2), 1.5, 's')).toThrow(/integer/);
  });
});

describe('the sheet', () => {
  const s = buildSheet(pairs(5), 77, '2026-12-22-abc');
  const key = keyText(s.key);
  const html = sheetHtml(s.slots, s.sheetId, sha(key));

  it('LABELS ARE STRIPPED: no source path, set name, pair id, phase or side-of-after anywhere in the page', () => {
    for (const leak of ['before', 'after', 'mode0', 'mode3', '__desktop__', 'Phase 5', '2026-12-21', '/out/', '/refs/', 'ref-arena', String(s.key.seed)]) {
      expect(html.toLowerCase(), leak).not.toContain(leak.toLowerCase());
    }
    expect(html).toContain('pair-01-L.png'); expect(html).toContain('pair-05-R.png');
    expect(html.match(/<section class="pair"/g)).toHaveLength(5);
  });

  it('NO OUTSIDE REQUESTS: no URL with a scheme or a host in any src or href, and a policy that says so', () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/src="\/\//);
    expect(html).not.toMatch(/<link\b|<iframe\b|@import|url\(/i);
    expect(html).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
    expect(html).toContain("default-src 'none'; img-src 'self'");
    for (const m of html.matchAll(/src="([^"]+)"/g)) expect(m[1]).toMatch(/^pair-\d\d-(L|R|ref\d+)\.png$/);
  });

  it('carries the key\'s hash, not the key', () => {
    expect(html).toContain(sha(key));
    expect(() => sheetHtml(s.slots, s.sheetId, 'not-a-hash')).toThrow(/SHA-256/);
    expect(keyText(s.key)).toBe(key);   // canonical: the same key, the same text, the same hash
  });
});

describe('the score', () => {
  const s = buildSheet([...pairs(3, 'Phase 5'), { id: 'ui.png', phase: 'Phase 7', before: '/b/ui.png', after: '/a/ui.png' }], 31, 'sheet-x');
  const hash = sha(keyText(s.key));
  const other = (side: 'L' | 'R'): 'L' | 'R' => (side === 'L' ? 'R' : 'L');
  const picksWith = (f: (e: (typeof s.key.entries)[number]) => string | undefined): AbPicks => ({
    version: 1, sheetId: 'sheet-x', keySha256: hash,
    picks: Object.fromEntries(s.key.entries.map((e) => [String(e.n), f(e)]).filter(([, v]) => v !== undefined)) as Record<string, string>,
  });

  it('PASS only when the after frame was picked for every pair of every phase', () => {
    const r = scorePicks(s.key, hash, picksWith((e) => e.after));
    expect(r.verdict).toBe('pass');
    expect(r.phases).toEqual([{ phase: 'Phase 5', pairs: 3, pickedAfter: 3, pass: true }, { phase: 'Phase 7', pairs: 1, pickedAfter: 1, pass: true }]);
  });

  it('one before-frame pick fails that phase, and only that phase', () => {
    const miss = s.key.entries.find((e) => e.phase === 'Phase 5')!;
    const r = scorePicks(s.key, hash, picksWith((e) => (e === miss ? other(e.after) : e.after)));
    expect(r.verdict).toBe('fail');
    expect(r.phases.find((p) => p.phase === 'Phase 5')).toMatchObject({ pickedAfter: 2, pass: false });
    expect(r.phases.find((p) => p.phase === 'Phase 7')).toMatchObject({ pass: true });
    expect(r.why).toContain('Phase 5 (2/3)');
  });

  it('"No difference" and an unanswered pair are not picks of the after frame', () => {
    const one = s.key.entries[0];
    expect(scorePicks(s.key, hash, picksWith((e) => (e === one ? 'same' : e.after))).verdict).toBe('fail');
    const r = scorePicks(s.key, hash, picksWith((e) => (e === one ? undefined : e.after)));
    expect(r.verdict).toBe('fail');
    expect(r.pairs.find((p) => p.n === one.n)).toMatchObject({ pick: null, pickedAfter: false });
    expect(scorePicks(s.key, hash, picksWith((e) => (e === one ? 'left' : e.after))).pairs.find((p) => p.n === one.n)!.pick).toBeNull();
  });

  it('THE SEAL: a key edited after the sheet was made does not score', () => {
    const forged = { ...s.key, entries: s.key.entries.map((e) => ({ ...e, after: other(e.after) })) };
    const r = scorePicks(forged, sha(keyText(forged)), picksWith((e) => other(e.after)));
    expect(r).toMatchObject({ verdict: 'invalid' });
    expect(r.why).toMatch(/hash/);
  });

  it('picks for another sheet, or a file that is not a picks file, are invalid', () => {
    expect(scorePicks(s.key, hash, { ...picksWith((e) => e.after), sheetId: 'other' }).verdict).toBe('invalid');
    expect(scorePicks(s.key, hash, { version: 2 } as unknown as AbPicks).verdict).toBe('invalid');
    expect(scorePicks(s.key, hash, null as unknown as AbPicks).verdict).toBe('invalid');
  });
});
