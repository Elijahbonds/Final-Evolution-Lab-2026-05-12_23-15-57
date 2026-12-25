// lane/motion-dunks: the between-the-legs is on in the contest, and NOTHING ELSE is: the switch brings its one take to the player's body and leaves
// every other captured move behind anim.captureMovesOn, which still ships 0.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAPTURE_MOVES_ON, capturedBuilders, captureMovesLevel } from '../anim/captureClip';
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { BETWEEN_LEGS, WHOLE_DUNK_ON } from '../core/WholeDunk';

const code = readFileSync('lib/babylon/modes/DunkMode.ts', 'utf8');
describe('only this dunk goes on', () => {
  it('the take is on, the other captures are off', () => { expect(WHOLE_DUNK_ON).toBe(1); expect(CAPTURE_MOVES_ON).toBe(0); expect(captureMovesLevel()).toBe(0); });
  it('the clip table is the one it was: not one move is swapped, not one is added', () => {
    const table: [string, () => null][] = [['dunk_between_legs', () => null], ['jump_shot', () => null]]; expect(capturedBuilders(null as never, null as never, CAPTURED_MOVES, table)).toBe(table);
  });
  it('the take has a name of its own, which no table and no mode plays', () => { expect(BETWEEN_LEGS.clip).toBe('dunk_whole_between_legs'); expect(CAPTURED_MOVES[BETWEEN_LEGS.clip]?.way?.length).toBeGreaterThan(0); expect(code).not.toContain("'dunk_whole_between_legs'"); });
  it('the player alone builds it, by its own switch and not by the captures\' level', () => { expect(code.match(/buildCaptureClip\(/g)).toHaveLength(1); expect(code).toMatch(/buildCaptureClip\(ctx\.scene, player\.skeleton, BETWEEN_LEGS\.clip/); expect(code).not.toMatch(/whole\.body = captureMovesLevel/); });
  it('every take built here is made right-handed like the other dunk clips: they are mirrored at load, before it exists', () => {
    const built = code.split('\n').filter((l) => l.includes('buildCaptureClip(')); expect(built.length).toBeGreaterThan(0);
    for (const l of built) expect(l).toMatch(/if \(g\) \{ player\.animator\.register\(g\); if \(RIGHT_HANDED\) mirrorGroupsInPlace\(\[g\], player\.skeleton\); \}/);
  });
});
