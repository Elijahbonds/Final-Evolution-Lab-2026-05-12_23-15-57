// lane/motion-on: the four switches of the cleaned movement ship 1, and no locked mode can be reached by any of them, at any value.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { cleanClipsIn, kneeSideOn, polishCarryOn, polishLandOn } from './cleanMotion';
import { LOCKED_MODES } from '../scene/lookPolicy';
import { MODE_CLIP_SCOPES } from './clipScope';

const ASK = { 'anim.cleanClipsOn': cleanClipsIn, 'anim.polishCarryOn': polishCarryOn, 'anim.polishLand': polishLandOn, 'anim.polishKnee': kneeSideOn } as const;
const at = (felModeId: string) => ({ metadata: { felModeId } });
afterEach(() => { for (const k of Object.keys(ASK)) resetFeelOverride(k); setFeelUser(false); });
const LOCKED = ['dunk', 'dunkduel', ...LOCKED_MODES, ...Object.keys(MODE_CLIP_SCOPES).filter((m) => m.startsWith('physics_arena'))];

describe.each(Object.entries(ASK))('%s', (id, ask) => {
  it('ships on, goes off at 0, and never reaches a locked mode', () => {
    expect(LOCKED.length).toBeGreaterThanOrEqual(8);
    for (const m of ['onevone', 'threevthree', 'threepoint', 'golf', 'tennis', 'karate-vs']) expect(ask(at(m)), m).toBe(true);
    for (const m of LOCKED) expect(ask(at(m)), m).toBe(false);
    setFeelUser(true); setFeelSession(null); setFeelOverride(id, 1); for (const m of LOCKED) expect(ask(at(m)), `${m} at 1`).toBe(false);
    setFeelOverride(id, 0); for (const m of ['onevone', 'threevthree', 'golf']) expect(ask(at(m)), `${m} at 0`).toBe(false);
  });
});

it('nobody reads the four switches past that rule', () => {
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [p] : []; });
  const bad = files(join(__dirname, '..')).filter((p) => !p.endsWith('cleanMotion.ts') && /feel\(\s*'anim\.(cleanClipsOn|polishCarryOn|polishLand|polishKnee)'/.test(readFileSync(p, 'utf8')));
  expect(bad).toEqual([]);
});
