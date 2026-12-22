// lane/rewards-a (L8, R31): the sharer's ?ref= link. Teens and unknown ages carry no code (the server hands them none, and this
// module never invents one); the Share FEL tap pays nothing (it calls the share sheet and nothing else).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sw = vi.hoisted(() => ({ ref: true }));
vi.mock('@/lib/rewards/switches', async (orig) => ({ ...(await orig<typeof import('@/lib/rewards/switches')>()), shareRefOn: () => sw.ref }));

import { __resetShareRef, homeShareLink, linkWithRef, primeShareRef, refHomeLink, shareRefCode, withRef } from './shareRef';
import { friendsBroughtLine, shareFel, SHARE_FEL_TEXT } from '@/components/rewards/share-fel-card';

/** What GET /api/marketing/referral answers each kind of sharer (app/api/marketing/referral/route.ts). */
const ANSWER = {
  adult: { code: 'ABC2345', clicks: 4, signups: 2, conversions: 2, shardsEarned: 0 },
  teen: { code: null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0 },        // REFERRAL-AGE-GATE-2: a minor
  unknownAge: { code: null, clicks: 0, signups: 0, conversions: 0, shardsEarned: 0 },  // no birth year: not an adult
};

function server(answer: unknown, status = 200) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify(answer), { status }); }));
  return calls;
}

beforeEach(() => { sw.ref = true; __resetShareRef(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('linkWithRef (pure)', () => {
  it('adds a valid code, keeps relative and absolute links, keeps an existing referrer', () => {
    expect(linkWithRef('https://fel.app/c/XYZ', 'abc2345')).toBe('https://fel.app/c/XYZ?ref=ABC2345');
    expect(linkWithRef('/card/me', 'ABC2345')).toBe('/card/me?ref=ABC2345');
    expect(linkWithRef('https://fel.app/card/me?ref=OTHER12', 'ABC2345')).toBe('https://fel.app/card/me?ref=OTHER12');
    expect(homeShareLink('https://fel.app/', 'ABC2345')).toBe('https://fel.app/?ref=ABC2345');
  });
  it('no code, or a malformed one: the link is untouched', () => {
    for (const c of [null, undefined, '', 'ab', 'A B C D', 'abc-123', 'X'.repeat(17)]) expect(linkWithRef('https://fel.app/c/XYZ', c)).toBe('https://fel.app/c/XYZ');
  });
});

describe('every share link: a code for a verified adult only', () => {
  it('a verified adult: the link carries their code', async () => {
    server(ANSWER.adult);
    await primeShareRef();
    expect(shareRefCode()).toBe('ABC2345');
    expect(withRef('https://fel.app/c/XYZ')).toBe('https://fel.app/c/XYZ?ref=ABC2345');
    expect(refHomeLink('https://fel.app')).toBe('https://fel.app/?ref=ABC2345');
  });
  for (const who of ['teen', 'unknownAge'] as const) {
    it(`a ${who === 'teen' ? 'teen' : 'sharer of unknown age'}: NO code on any link`, async () => {
      server(ANSWER[who]);
      await primeShareRef();
      expect(shareRefCode()).toBeNull();
      expect(withRef('https://fel.app/c/XYZ')).toBe('https://fel.app/c/XYZ');
      expect(refHomeLink('https://fel.app')).toBeNull();
      expect(friendsBroughtLine({ code: null, conversions: 3 })).toBeNull();
    });
  }
  it('a guest (401) or a failed read: no code', async () => {
    server({ error: 'unauthorized' }, 401);
    await primeShareRef();
    expect(withRef('https://fel.app/c/XYZ')).toBe('https://fel.app/c/XYZ');
  });
  it('a code the server never sent is never added (a bad shape is dropped)', async () => {
    server({ code: 'not a code!', conversions: 9 });
    await primeShareRef();
    expect(shareRefCode()).toBeNull();
  });
  it('rewards.shareRef at 0: no request and every link as before, even for an adult', async () => {
    sw.ref = false;
    const calls = server(ANSWER.adult);
    await primeShareRef();
    expect(withRef('https://fel.app/c/XYZ')).toBe('https://fel.app/c/XYZ');
    expect(calls).toEqual([]);
  });
  it('one read a page, however many shares', async () => {
    const calls = server(ANSWER.adult);
    await Promise.all([primeShareRef(), primeShareRef(), primeShareRef()]);
    withRef('/a'); withRef('/b');
    expect(calls).toEqual(['/api/marketing/referral']);
  });
});

describe('the Share FEL tap pays nothing', () => {
  it('opens the sheet with the home link and makes no request at all', async () => {
    const calls = server({});
    const shared: ShareData[] = [];
    const r = await shareFel('https://fel.app', 'ABC2345', { share: async (d) => { shared.push(d); } });
    expect(r).toBe('shared');
    expect(shared).toEqual([{ title: 'FEL', text: SHARE_FEL_TEXT, url: 'https://fel.app/?ref=ABC2345' }]);
    expect(calls).toEqual([]);   // no pay route, no count, nothing
  });
  it('a teen tap: the bare home link, no name, no picture, no request', async () => {
    const calls = server({});
    const shared: ShareData[] = [];
    await shareFel('https://fel.app', null, { share: async (d) => { shared.push(d); } });
    expect(shared).toEqual([{ title: 'FEL', text: SHARE_FEL_TEXT, url: 'https://fel.app/' }]);
    expect(shared[0]).not.toHaveProperty('files');
    expect(calls).toEqual([]);
  });
  it('no share sheet: copies the link; a closed sheet is nothing', async () => {
    const copied: string[] = [];
    expect(await shareFel('https://fel.app', null, { clipboard: { writeText: async (t) => { copied.push(t); } } })).toBe('copied');
    expect(copied).toEqual(['https://fel.app/']);
    expect(await shareFel('https://fel.app', null, { share: async () => { throw new Error('AbortError'); } })).toBe('closed');
  });
  it('the end card line counts the friends an adult brought', () => {
    expect(friendsBroughtLine({ code: 'ABC2345', conversions: 2 })).toBe('Friends you brought: 2');
    expect(friendsBroughtLine(null)).toBeNull();
  });
});
