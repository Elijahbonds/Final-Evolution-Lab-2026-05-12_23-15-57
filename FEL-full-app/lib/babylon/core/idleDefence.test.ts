// lane/grade-c (2026-12-23): the defence stops a runner who does nothing, and only him.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { IDLE_BOX, boxSpot, isPlayingInput, runsInto, walkUp01 } from './idleDefence';
import { stepRun, type RunState } from './RushRun';

const SRC = readFileSync(resolve(__dirname, '../modes/FootballRushMode.ts'), 'utf8');

describe('idleDefence', () => {
  it('any steer, push, button or trigger is somebody playing; a resting thumb, a release and the look stick are not', () => {
    expect(isPlayingInput({ t: 'stick', side: 'L', x: 0.4, y: 0 })).toBe(true);
    expect(isPlayingInput({ t: 'stick', side: 'L', x: 0, y: -1 })).toBe(true);
    expect(isPlayingInput({ t: 'button', pressed: true })).toBe(true);
    expect(isPlayingInput({ t: 'dpad', pressed: true })).toBe(true);
    expect(isPlayingInput({ t: 'trigger', side: 'R', value: 1 })).toBe(true);
    expect(isPlayingInput({ t: 'stick', side: 'L', x: 0.1, y: 0.1 })).toBe(false);
    expect(isPlayingInput({ t: 'stick', side: 'R', x: 1, y: 0 })).toBe(false);
    expect(isPlayingInput({ t: 'button', pressed: false })).toBe(false);
    expect(isPlayingInput({ t: 'trigger', side: 'R', value: 0 })).toBe(false);
  });
  it('the front is at its own alignment when the wait starts and in the box before the ball is live', () => {
    expect(walkUp01(0)).toBe(0); expect(walkUp01(IDLE_BOX.walkFrom)).toBe(0);
    expect(walkUp01(IDLE_BOX.walkTo)).toBe(1); expect(walkUp01(1)).toBe(1);
    let last = 0; for (let u = 0; u <= 1; u += 0.05) { const w = walkUp01(u); expect(w).toBeGreaterThanOrEqual(last); last = w; }
  });
  it('six men fit the box without standing in each other, one of them on his line', () => {
    const spots = Array.from({ length: 6 }, (_, i) => boxSpot(i, { x: 3, z: 10 }));
    expect(spots[0].x).toBe(3);
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.82);   // MobSteering BODY_SPACING
  });
  it('an untouched runner is stopped short enough that four downs never make ten yards', () => {
    let r: RunState = { vx: 0, vz: 0 }; const p = { x: 0, z: 0 }, man = boxSpot(0, p); let t = 0;
    while (!runsInto(p, man) && t < 2) { r = stepRun(r, { x: 0, y: 0 }, 1 / 60, { boost: 1, trucking: false, held: false, grip: 1, drag: 1 }); p.z += r.vz / 60; t += 1 / 60; }
    expect(t).toBeLessThan(0.6);
    expect(4 * p.z / 0.9144).toBeLessThan(10);
  });
  it('the mode: only after an untouched play, only while nobody plays, and an input puts the front back before the snap reads it', () => {
    expect(SRC).toContain("feel('football.idleDefence', FOOTBALL_IDLE_DEFENCE)");
    expect(SRC).toContain('if (touched || lastTouched || !defenders.length || !idleOn()');
    expect(SRC).toMatch(/isPlayingInput\(e\)\) somebodyPlays\(\);[\s\S]{0,400}if \(e\.t === 'stick' && e\.side === 'L'\)/);
    expect(SRC).toContain('if (boxed && !touched) for (const m of defenders)');
    expect(SRC).toContain('const PRESNAP_AUTOSNAP_SEC = 3;');   // the auto-snap stays
  });
});
