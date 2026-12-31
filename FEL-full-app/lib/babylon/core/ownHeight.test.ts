/** lane/travel, world.seams step 3: your own height in the Sanctuary and the story; drawing only, and nothing with the switch off. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { drawOwnHeight } from './ownHeight';

const run = (why: string, heightIn: number) => ({ why, heightIn }) as never, scene = { metadata: {}, isDisposed: false };
describe('your own height', () => {
  it('off: nothing is asked, nothing is scaled', async () => {
    const load = vi.fn(), draw = vi.fn();
    expect(await drawOwnHeight(scene, {} as never, { on: () => false, load, draw })).toBe(false); expect(load).not.toHaveBeenCalled(); expect(draw).not.toHaveBeenCalled();
  });
  it('on: a tall player is drawn taller, a player with no rating as before', async () => {
    const draw = vi.fn();
    expect(await drawOwnHeight(scene, {} as never, { on: () => true, load: async () => run('rated', 84), draw })).toBe(true); expect(draw.mock.calls[0][1]).toBeGreaterThan(1);
    expect(await drawOwnHeight(scene, {} as never, { on: () => true, load: async () => run('guest', 84), draw })).toBe(false); expect(draw).toHaveBeenCalledTimes(1);
  });
  it('a failed answer or a page already left changes nothing', async () => {
    const draw = vi.fn();
    expect(await drawOwnHeight(scene, {} as never, { on: () => true, load: async () => { throw new Error('no'); }, draw })).toBe(false);
    expect(await drawOwnHeight({ metadata: {}, isDisposed: true }, {} as never, { on: () => true, load: async () => run('rated', 84), draw })).toBe(false); expect(draw).not.toHaveBeenCalled();
  });
  it('the online fight is not touched: everyone is drawn the same there', () => { expect(readFileSync('lib/babylon/modes/AdventureBRMode.ts', 'utf8')).not.toContain('drawOwnHeight'); });
});
