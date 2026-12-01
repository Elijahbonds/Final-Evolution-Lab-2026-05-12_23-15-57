// lane/venice-arrival (2026-12-01): a hidden page pauses the hub (ModeHarness onHidden: a phone switched to another app), and the touch deck
// is drawn only while 'playing'. Measured (scripts/probes/venice-arrival/arrive.mts ACT=hide, 2 of 2): back on the page the hub stays
// 'paused' and a stick push does not wake it, so a phone had a frozen park and no controls. The page now shows the one pause screen
// every game shows (PausedLayer), whose tap is a real press: the harness resumes on it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const stage = readFileSync(join(__dirname, '../../../app/play/venice/stage.tsx'), 'utf8');

describe('the Venice hub has a pause screen', () => {
  it('a paused hub shows PausedLayer, and its tap presses START on the hub bus', () => {
    expect(stage).toMatch(/import \{ PausedLayer \} from '@\/components\/games\/paused-layer';/);
    expect(stage).toMatch(/phase === 'paused' && !err && <PausedLayer onResume=\{\(\) => busRef\.current\?\.emit\(\{ t: 'button', btn: 'START', pressed: true \}\)\}/);
  });
  it('the touch deck is still drawn only while playing (the pause screen is the way back)', () => {
    expect(stage).toMatch(/touch && busRef\.current && phase === 'playing' && <TouchOverlay/);
  });
});
