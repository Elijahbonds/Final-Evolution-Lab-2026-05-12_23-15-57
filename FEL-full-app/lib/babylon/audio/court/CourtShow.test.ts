// lane/hoops-sound: the court show inside THE MIC — the booth's calls reach the caption chip only when the booth is free, a play
// call with no rendered take stays unsaid (the MC has it), the result waits for the MC's own line, and the runs (and only they) get
// a show with the booth's bank on THE MIC's list.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let CourtShow: typeof import('./CourtShow').CourtShow;
let ModeMic: typeof import('../mic/ModeMic').ModeMic;
let calls: string[] = [];
beforeEach(async () => {
  vi.resetModules();
  ({ CourtShow } = await import('./CourtShow'));
  ({ ModeMic } = await import('../mic/ModeMic'));
  calls = [];
  vi.stubGlobal('window', { location: { search: '' } });   // a page with no Web Audio
  vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const url = String(u); calls.push(url);
    if (url.endsWith('.bin')) return new Response(new Uint8Array(16), { status: 200 });
    const f = path.resolve('public', url.replace(/^\//, ''));
    return url.endsWith('.json') && existsSync(f) ? new Response(readFileSync(f), { status: 200 }) : new Response('', { status: 404 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

function host(busy = 0) {
  const said: { text: string; who: string }[] = [];
  const h = { court: 'venice', busy, boothBusyUntil: () => h.busy, caption: (text: string, who: string) => { said.push({ text, who }); }, voiced: () => {} };
  return { h, said };
}

describe('CourtShow', () => {
  it('the open waits for the MC, then the booth calls the first bucket as a caption on the chip', () => {
    const { h, said } = host(5);
    const s = new CourtShow(h, { mode: 'ones' });
    s.hear({ moment: 'game.intro.ones', priority: 2 }, 1);
    s.tick(2, true);
    expect(said).toEqual([]);           // the MC's welcome is still on
    h.busy = 0;
    s.tick(6, true);
    expect(said.length).toBe(1); expect(said[0].who).toBe('BOOTH');
    s.score(0, 0, 11, null, 7);
    s.score(1, 0, 11, null, 10);
    expect(said.length).toBe(2);
    expect(s.log.map((l) => `${l.event}:${l.how}`)).toEqual(['tip.ones:caption', 'first:caption']);
    s.dispose();
  });
  it('a play call with no rendered take stays unsaid: the MC calls the bucket', () => {
    const { h, said } = host();
    const s = new CourtShow(h, { mode: 'ones' });
    expect(s.hear({ moment: 'game.dunk', priority: 2 }, 1)).toBe(false);
    expect(said).toEqual([]);
    expect(s.log[0].how).toBe('unsaid');
    s.dispose();
  });
  it('a call while the booth talks waits its turn; a bigger one replaces it', () => {
    const { h, said } = host(10);
    const s = new CourtShow(h, { mode: 'ones' });
    s.score(0, 0, 11, null, 0);
    s.score(0, 1, 11, null, 2);        // first (waits)
    s.score(1, 1, 11, null, 4);        // the tie (bigger: replaces it)
    expect(said).toEqual([]);
    h.busy = 0; s.tick(5, true);
    expect(s.log.map((l) => `${l.event}:${l.how}`)).toEqual(['tie:caption']);
    s.dispose();
  });
  it('the result comes after the MC has had the turn (the runs stop ticking once the game is over)', async () => {
    const { h, said } = host(0);
    const s = new CourtShow(h, { mode: 'ones', cup: 'final' });
    s.score(0, 0, 11, null, 0); s.score(11, 9, 11, null, 30);
    s.hear({ moment: 'game.win', priority: 3 }, 31);
    expect(said).toEqual([]);           // not on the same frame as the MC's own call
    await new Promise((r) => setTimeout(r, 20));
    expect(s.log.at(-1)!.event).toBe('cup.champion');
    expect(said.length).toBe(1);
    s.dispose();
  });
  it('THE HOOK: a power event is a booth call', () => {
    const { h } = host();
    const s = new CourtShow(h, { mode: 'threes' });
    s.power({ kind: 'evo.on', side: 'them', power: 'titanShell' }, 3);
    expect(s.log[0].event).toBe('evo.on');
    s.dispose();
  });
});

describe('THE MIC carries the show in the runs and 3-Point only', () => {
  const ctx = { location: 'venice', setHud: () => {}, phase: () => 'playing' } as never;
  it('1v1, 3v3 and 3-Point get a show, with the booth bank on the list; the dunk does not', async () => {
    const one = new ModeMic(ctx, { groups: ['game', 'names'], court: 'venice', players: { foe: 'hooper_a' } });
    const three = new ModeMic(ctx, { groups: ['game', 'names'], court: 'rooftop', players: { mate0: 'hooper_b', foe0: 'hooper_a' } });
    const pt = new ModeMic(ctx, { groups: ['three', 'names'], court: 'venice' });
    const dunk = new ModeMic(ctx, { groups: ['dunk', 'names'], court: 'venice' });
    expect(one.courtShow).not.toBeNull(); expect(three.courtShow).not.toBeNull(); expect(pt.courtShow).not.toBeNull();
    expect(dunk.courtShow).toBeNull();
    await vi.waitFor(() => expect(one.ready).toBe(true));
    expect(calls.some((u) => u.endsWith('/booth/pbp.json'))).toBe(true);
    one.score(0, 0, 11); one.score(1, 0, 11);
    expect(one.courtShow!.log.at(-1)!.event).toBe('first');
    for (const m of [one, three, pt, dunk]) m.dispose();
  });
});
