// lane/trydunk-bytes (FDB-4, 2026-12-16): on /try the contest waits for the first dunk.
//
// The guest's bar of record is under 8,000,000 B from a cold /try open to DunkMode's `fel:dunk1-in` mark. Since dunk.preloadSet
// shipped on (2026-12-02), the contest's preload (his body, the venue's dressing with the parked bus and sedan, the onlookers, the
// finalists: seven rival bodies and 3.3 MB of props) loaded behind the intro, before that mark: 16.0 MB on the cloud rig. On /try the
// preload now waits on the first-dunk hold (firstDunkHold.ts, phone-skin2048's hold moved to a shared home), released at the mark.
// This guards it without a browser: the hold's rule, the preload's first steps, the release, and /try's prefetch list.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { afterDunk1OnTry, dunk1OnTry, firstDunkIn, heldForDunk1, resetFirstDunkHoldForTests, waitsForDunk1 } from '../core/firstDunkHold';
import { phoneSkinFirstDunkIn, phoneSkinWaitsForDunk1 } from '../core/phoneSkinMap';
import { DUNK_FIRST_FILES } from '@/lib/try/prefetchDunk';

const ROOT = path.resolve(__dirname, '../../..');
const dunk = readFileSync(path.join(ROOT, 'lib/babylon/modes/DunkMode.ts'), 'utf8');
const between = (src: string, from: string, to: string) => { const a = src.indexOf(from); const b = src.indexOf(to, a + from.length); return a < 0 || b < 0 ? '' : src.slice(a, b); };

afterEach(() => { resetFirstDunkHoldForTests(); vi.unstubAllGlobals(); });

describe('the first-dunk hold (firstDunkHold.ts)', () => {
  it('holds on /try until dunk 1 is in, and nowhere else', () => {
    expect(waitsForDunk1('/try', false)).toBe(true);
    expect(waitsForDunk1('/try', true)).toBe(false);
    expect(waitsForDunk1('/play/dunk', false)).toBe(false);
    expect(waitsForDunk1(null, false)).toBe(false);
    expect(phoneSkinWaitsForDunk1).toBe(waitsForDunk1);   // the 2048 skin and the contest wait on one hold
  });
  it('on /try a held start runs once, at the release; after it, at once', async () => {
    vi.stubGlobal('location', { pathname: '/try' });
    const ran: string[] = [];
    afterDunk1OnTry(() => ran.push('skin'));
    let resolved = false; const p = dunk1OnTry().then(() => { resolved = true; });
    await Promise.resolve();
    expect(heldForDunk1()).toBe(true);
    expect(ran).toEqual([]); expect(resolved).toBe(false);
    phoneSkinFirstDunkIn();   // DunkMode's call at the mark releases the shared hold
    await p;
    expect(ran).toEqual(['skin']); expect(resolved).toBe(true);
    firstDunkIn();   // a later set does not run them twice
    expect(ran).toEqual(['skin']);
    afterDunk1OnTry(() => ran.push('again'));   // DUNK AGAIN on /try: at once
    expect(ran).toEqual(['skin', 'again']);
  });
  it('every other page starts at once', () => {
    vi.stubGlobal('location', { pathname: '/play/dunk' });
    const ran: string[] = [];
    afterDunk1OnTry(() => ran.push('now'));
    expect(ran).toEqual(['now']);
    expect(heldForDunk1()).toBe(false);
  });
});

describe('DunkMode: /try\'s contest preload waits for the mark', () => {
  const pre = between(dunk, 'async function preloadContestSet(ctx: ModeContext)', '\n  /** RUNUP-STALL-3: resolves on the scene');
  it('the hold is the preload\'s first step: nothing is held, fetched or set up before it', () => {
    const hold = pre.indexOf('if (heldForDunk1()) {');
    const wait = pre.indexOf('await dunk1OnTry();');
    expect(hold).toBeGreaterThan(0);
    expect(wait).toBeGreaterThan(hold);
    for (const step of ['preloadHold = true;', 'dunkVenue?.paceDressing?.();', 'await bringRival(ctx);', 'await dunkVenue?.mountDressing();', 'await Onlookers.settled(ctx.scene);', 'await prespawnFinalists(ctx);', 'progress(0);'])
      expect(pre.indexOf(step), step).toBeGreaterThan(wait);
    expect(pre).toMatch(/await dunk1OnTry\(\);\n\s+if \(preloadHold \|\| ctx\.scene\.isDisposed\) return;/);   // a scene gone by the mark preloads nothing
  });
  it('the mark releases it: the contest set calls the hold\'s release right after its fel:dunk1-in mark', () => {
    const set = between(dunk, 'function startContestSet(ctx: ModeContext)', '\n  /** His body,');
    const mark = set.indexOf("performance.mark('fel:dunk1-in')");
    const release = set.indexOf('phoneSkinFirstDunkIn();');
    expect(mark).toBeGreaterThan(0);
    expect(release).toBeGreaterThan(mark);
    expect(dunk).toContain("import { dunk1OnTry, heldForDunk1 } from '@/lib/babylon/core/firstDunkHold';");
  });
});

describe('/try\'s prefetch list (the files fetched during the age step) carries none of the contest', () => {
  it('no rival body, no parked bus or sedan', () => {
    for (const f of DUNK_FIRST_FILES) {
      expect(f).not.toMatch(/^\/models\/rivals\//);
      expect(f).not.toMatch(/\/meshy\/(sedan|hoopbus)\.glb$/);
    }
  });
});
