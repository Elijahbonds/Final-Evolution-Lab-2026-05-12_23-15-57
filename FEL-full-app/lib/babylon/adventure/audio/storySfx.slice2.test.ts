import { describe, expect, it } from 'vitest';
import { StorySfx } from './storySfx';
import { PERFECT_BLOCK_CHIME } from '../combat/barsTuning';

describe('StorySfx perfectBlock chime (#17)', () => {
  it('plays powerUp vol 0.4 pitch 1.8 tag story.parry.perfect when enabled and stays silent when OFF', () => {
    const calls: Array<{ name: string; opts: any }> = [];
    const sfx = new StorySfx(
      { on: () => () => {} } as any,
      { playerId: 'p1', actor: () => ({ id: 'p1', pos: { x: 0, y: 0, z: 0 } }) as any } as any,
      (name, opts) => calls.push({ name, opts }),
      () => 0.5,
      false,
    );
    expect(sfx.perfectBlock('p1', false)).toBe(false);
    expect(calls).toHaveLength(0);

    expect(sfx.perfectBlock('p1', true)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe(PERFECT_BLOCK_CHIME.cue);
    expect(calls[0].opts.volume).toBe(0.4);
    expect(calls[0].opts.pitch).toBe(1.8);
    expect(calls[0].opts.tag).toBe('story.parry.perfect');
    sfx.dispose();
  });
});
