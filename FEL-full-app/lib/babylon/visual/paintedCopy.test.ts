// lane/magic-fx (2026-12-28): a painted texture's copy must carry its paint; Babylon's own clone does not.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DynamicTexture, NullEngine, Scene } from '@babylonjs/core';
import { installOffscreenShim } from '../../../tests/helpers/canvasShim';
import { paintedCopy } from './paintedCopy';

installOffscreenShim();
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : []; });

describe('paintedCopy', () => {
  it('draws the first canvas onto the copy, sends it to the card, and keeps how it is laid', () => {
    const scene = new Scene(new NullEngine()), t = new DynamicTexture('cloud', { width: 32, height: 16 }, scene, true); t.hasAlpha = true; t.uScale = 7; t.vOffset = 0.25; t.wrapU = 1;
    const drew = vi.fn(), sent = vi.spyOn(DynamicTexture.prototype, 'update'); vi.spyOn(DynamicTexture.prototype, 'getContext').mockReturnValue({ canvas: 'paint', drawImage: drew } as never);
    const c = paintedCopy(t, scene); expect(c !== t).toBe(true); expect(drew).toHaveBeenCalledWith('paint', 0, 0); expect(sent).toHaveBeenCalled(); expect([c.getSize().width, c.getSize().height, c.hasAlpha, c.uScale, c.vOffset, c.wrapU]).toEqual([32, 16, true, 7, 0.25, 1]); vi.restoreAllMocks(); scene.dispose();
  });
  it('nothing clones a painted texture straight: a file that paints one uses paintedCopy (or draws its own copy)', () => {
    const bad: string[] = [];
    for (const f of files('lib/babylon')) { const s = readFileSync(f, 'utf8'); for (const m of s.matchAll(/(?:const|let)\s+(\w+)\s*(?::[^=\n]+)?=\s*new DynamicTexture\(/g)) if (new RegExp(`\\b${m[1]}\\.clone\\(`).test(s)) bad.push(`${f}: ${m[1]}.clone()`); }
    expect(bad).toEqual([]);
  });
});
