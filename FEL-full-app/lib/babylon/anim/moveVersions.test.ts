// lane/motion-bar — a move's versions take turns, the move itself first, always under the move's own name.
import { describe, expect, it } from 'vitest';
import type { AnimationGroup } from '@babylonjs/core';
import { MoveVersions, isVersion, moveOf, versionAt } from './moveVersions';

const clip = (name: string) => ({ name }) as AnimationGroup;
describe('moveVersions', () => {
  it('names', () => { expect(isVersion('bump~2')).toBe(true); expect(isVersion('bump')).toBe(false); expect(moveOf('bump~2')).toBe('bump'); expect([0, 1, 2, 3, 4].map((k) => versionAt(k, 3))).toEqual([0, 1, 2, 0, 1]); });
  it('plays them in turn, builds each once and only when it is due, and leaves a move with one version alone', () => {
    const v = new MoveVersions(), first = clip('bump'), other = clip('other'); let built = 0;
    v.add('bump', () => { built++; return clip('bump~2'); }); v.add('bump', () => null);
    let now = first; const seen: AnimationGroup[] = []; for (let i = 0; i < 6; i++) { now = v.next('bump', now); seen.push(now); }
    expect(seen[0]).toBe(first); expect(seen[1]).not.toBe(first); expect(seen[1].name).toBe('bump');
    expect(seen[2]).toBe(first);   // a version that could not be built on this body: the move itself
    expect(seen[3]).toBe(first); expect(seen[4]).toBe(seen[1]); expect(built).toBe(1);
    expect(v.next('other', other)).toBe(other); expect(v.count('bump')).toBe(3); expect(v.count('other')).toBe(1);
  });
});
