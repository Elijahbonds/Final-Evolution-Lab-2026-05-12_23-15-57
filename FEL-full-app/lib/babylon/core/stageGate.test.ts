// lane/travel, world seams: a place built behind another touches nothing of the page's until it goes live, and one handed over takes nothing with it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StageGate } from './stageGate';
import { prewarmInSlices } from './shaderPrewarm';

const h = readFileSync('lib/babylon/core/ModeHarness.ts', 'utf8');
describe('the stage gate', () => {
  it('what waits runs once, in order, the moment the place goes live; after that at once', () => {
    const g = new StageGate(), said: string[] = [];
    g.whenLive(() => said.push('a')); g.whenLive(() => said.push('b'));
    expect([g.live, said]).toEqual([false, []]);
    g.open(); g.open(); g.whenLive(() => said.push('c'));
    expect([g.live, said]).toEqual([true, ['a', 'b', 'c']]);
  });
  it('the harness: behind, no frame, no sound mode, no dev handle; handed over, the page\'s one of each is the next place\'s', () => {
    expect(h).toContain("engine.runRenderLoop(() => {\n    if (gate && !gate.live) return;");
    expect(h).toContain('whenLive(() => SoundKit.setActiveMode(def.modeId));');
    const down = h.slice(h.indexOf('return () => {\n    unwatchFit();'));
    for (const once of ['agentBridge()?.detach()', 'clearReady()', 'setSignedOutVisitor(false)']) expect(down).toMatch(new RegExp(`if \\(!gate\\?\\.handedOver\\) ${once.replace(/[()?.]/g, '\\$&')}`));
    expect(down.slice(down.indexOf('if (!gate?.handedOver) {'), down.indexOf('VoiceKit.stopAll'))).toMatch(/stopAmbient[\s\S]*exitBed[\s\S]*setActiveMode\(null\)[\s\S]*useSampleBank\(null\)/);
  });
  it('without a gate nothing changes: every use of it is behind `gate`', () => {
    for (const l of h.split('\n')) if (/\bgate\b/.test(l) && !/^\s*(\/\/|\*|\/\*\*)/.test(l)) expect(l, l).toMatch(/gate\?|if \(gate|!gate|opts\.gate|!!gate|import /);
  });
  it('compiling is sliced: a few milliseconds, then a frame', async () => {
    let t = 0, waits = 0; const mesh = (ms: number) => ({ isReady: () => { t += ms; return true; }, isDisposed: () => false, subMeshes: [1] });
    const n = await prewarmInSlices({ isDisposed: false, meshes: [3, 3, 3, 3, 1, 9].map(mesh) }, async () => { waits++; }, () => t, 4);
    expect([n, waits]).toEqual([4, 3]);
  });
});
