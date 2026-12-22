// lane/combat-hud: the video stinger slot — the rules it keeps, pure (no clips ship).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { CLIP_DIR, ClipStinger, STINGER_ATTRS, STINGER_MAX_SEC, stingerPlan, stingerSec, stingerUrl } from './clipStinger';
import { SUPER_DEFS } from './supers';

describe('clip stinger', () => {
  it('plays a clip only with the switch on, a clip that loaded, and motion allowed', () => {
    expect(stingerPlan(true, true, false)).toBe('clip');
    expect(stingerPlan(false, true, false)).toBe('beat');
    expect(stingerPlan(true, false, false)).toBe('beat');
    expect(stingerPlan(true, true, true)).toBe('beat');
  });
  it('never longer than two seconds', () => {
    expect(STINGER_MAX_SEC).toBe(2);
    expect(stingerSec(1.2)).toBe(1.2);
    expect(stingerSec(9)).toBe(2);
    expect(stingerSec(NaN)).toBe(2);
    expect(stingerSec(0)).toBe(2);
  });
  it('muted, inline, no picture-in-picture; served from this site only', () => {
    expect(Object.keys(STINGER_ATTRS)).toEqual(expect.arrayContaining(['muted', 'playsinline', 'disablepictureinpicture']));
    expect(stingerUrl('duel.ultimate')).toBe('/clips/ultimates/duel.ultimate.mp4');
    expect(CLIP_DIR.startsWith('/')).toBe(true);   // a same-origin path, never a host
    const src = readFileSync('lib/babylon/combat/clipStinger.ts', 'utf8');
    expect(src).not.toMatch(/https?:\/\//);
    expect(src).not.toMatch(/fetch\(/);
  });
  it('ships no clips: the owner adds them (docs/CLIPS.md names one per ultimate)', () => {
    const dir = 'public/clips/ultimates';
    const clips = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mp4')) : [];
    expect(clips).toEqual([]);
    const brief = readFileSync('docs/CLIPS.md', 'utf8');
    for (const d of SUPER_DEFS.filter((x) => x.tier === 'ultimate')) expect(brief, d.id).toContain(`${d.id}.mp4`);
  });
  it('without a DOM it does nothing and reports nothing playing', () => {
    const s = new ClipStinger(null);
    s.prepare(['karate_vs.ultimate']);
    expect(s.ready('karate_vs.ultimate')).toBe(false);
    expect(s.play('karate_vs.ultimate', () => { throw new Error('no'); })).toBe(false);
    expect(s.playing).toBe(false);
    s.step(1); s.skip(); s.dispose();
  });
});
