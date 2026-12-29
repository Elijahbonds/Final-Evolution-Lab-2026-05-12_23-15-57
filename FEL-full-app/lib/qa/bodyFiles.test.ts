// bodyFiles — the judge of a page's .glb requests, and its table built from the game's own constants (quality pass 8, plan #54).
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { COACH_BODY_MOBILE_URL, COACH_BODY_URL, KIT_BODY_MOBILE_URL, KIT_BODY_PHONE_KTX2_URL, KIT_BODY_URL, SCAN_BODY_MOBILE_URL, SCAN_BODY_URL, bodyUrlForTier } from '@/lib/babylon/core/heroBody';
import { FORGE_HERO_FULL_URL, FORGE_HERO_PHONE_URL } from '@/lib/babylon/core/heroPhoneFile';
import { BODY_FILE_PAIRS, judgeBodyFiles, pathOf } from './bodyFiles';

const pair = (full: string) => BODY_FILE_PAIRS.find((b) => b.full === full)!;

describe('the table is the game\'s', () => {
  it('every pair is the constants heroBody and heroPhoneFile serve, and every file is shipped', () => {
    expect(pair(SCAN_BODY_URL).phone).toEqual([SCAN_BODY_MOBILE_URL]);
    expect(pair(COACH_BODY_URL).phone).toEqual([COACH_BODY_MOBILE_URL]);
    expect(pair(KIT_BODY_URL.male).phone).toEqual([KIT_BODY_MOBILE_URL.male, KIT_BODY_PHONE_KTX2_URL.male]);
    expect(pair(KIT_BODY_URL.female).phone).toEqual([KIT_BODY_MOBILE_URL.female, KIT_BODY_PHONE_KTX2_URL.female]);
    expect(pair(FORGE_HERO_FULL_URL).phone).toEqual([FORGE_HERO_PHONE_URL]);
    expect(BODY_FILE_PAIRS).toHaveLength(5);
    for (const b of BODY_FILE_PAIRS) for (const f of [b.full, ...b.phone]) expect(existsSync(`public${f}`), f).toBe(true);
  });

  it('what the rule answers on a phone today is a file the judge calls a phone file', () => {
    for (const b of BODY_FILE_PAIRS.filter((x) => x.full !== FORGE_HERO_FULL_URL)) {
      expect(b.phone).toContain(bodyUrlForTier(b.full, 'mobile'));
      expect(bodyUrlForTier(b.full, 'desktop')).toBe(b.full);
    }
  });
});

describe('judgeBodyFiles', () => {
  const origin = 'http://127.0.0.1:3000';
  const other = [`${origin}/models/props/ball.glb?v=3`, `${origin}/_next/static/chunk.js`, `${origin}/models/rivals/ace.glb`];

  it('phone: the phone file passes; the full file fails', () => {
    const ok = judgeBodyFiles([...other, `${origin}${KIT_BODY_MOBILE_URL.male}`], 'phone');
    expect(ok).toMatchObject({ verdict: 'pass', phoneBodies: [KIT_BODY_MOBILE_URL.male], fullBodies: [] });
    expect(ok.glb).toEqual([KIT_BODY_MOBILE_URL.male, '/models/props/ball.glb', '/models/rivals/ace.glb']);
    expect(judgeBodyFiles([...other, `${origin}${KIT_BODY_URL.male}`], 'phone')).toMatchObject({ verdict: 'fail', fullBodies: [KIT_BODY_URL.male] });
    expect(judgeBodyFiles([`${origin}${KIT_BODY_PHONE_KTX2_URL.female}`], 'phone').verdict).toBe('pass');
  });

  it('desktop: the full file passes; a phone file fails', () => {
    expect(judgeBodyFiles([...other, `${origin}${KIT_BODY_URL.male}`], 'desktop').verdict).toBe('pass');
    expect(judgeBodyFiles([`${origin}${KIT_BODY_URL.male}`, `${origin}/models/elijah-meshy.mobile.glb`], 'desktop').verdict).toBe('fail');
  });

  it('no body file at all proves nothing, on either size', () => {
    expect(judgeBodyFiles(other, 'phone').verdict).toBe('unproven');
    expect(judgeBodyFiles(other, 'desktop').verdict).toBe('unproven');
    expect(judgeBodyFiles([], 'phone').verdict).toBe('unproven');
  });

  it('the forge hero: its full file on a phone is as shipped with the switch off, a failure with it on', () => {
    const reqs = [`${origin}/models/fel-hero.glb`, `${origin}${KIT_BODY_MOBILE_URL.male}`];
    expect(judgeBodyFiles(reqs, 'phone', false).verdict).toBe('pass');
    expect(judgeBodyFiles(reqs, 'phone', true).verdict).toBe('fail');
    expect(judgeBodyFiles([`${origin}/models/fel-hero.mobile.glb`], 'phone', true).verdict).toBe('pass');
  });

  it('paths: the query and the host are dropped, a repeated request counts once', () => {
    expect(pathOf('https://x.test/models/a.glb?cb=1#h')).toBe('/models/a.glb');
    expect(pathOf('/models/a.glb?x')).toBe('/models/a.glb');
    expect(judgeBodyFiles(['/models/a.glb', '/models/a.glb?x=1'], 'desktop').glb).toEqual(['/models/a.glb']);
  });
});
