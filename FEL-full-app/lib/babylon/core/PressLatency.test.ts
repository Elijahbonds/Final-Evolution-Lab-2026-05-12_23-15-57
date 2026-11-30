import { describe, expect, it } from 'vitest';
import { PressLatencyProbe, crossedUp, pressDevice, pressStats, pressTable, type PressSample } from './PressLatency';

const s = (action: string, device: PressSample['device'], ms: number, frames: number): PressSample => ({ action, device, ms, frames });

describe('pressStats (CO-3): median and p90 per action and device', () => {
  it('uses the nearest-rank quantile InputBus.bodyStats uses', () => {
    // 1..10: median = the 5th, p90 = the 9th (ceil(q·n) − 1, as bodyStats)
    const list = Array.from({ length: 10 }, (_, i) => s('shoot', 'pad', (i + 1) * 10, i + 1)).reverse();
    expect(pressStats(list)['shoot pad']).toEqual({ n: 10, medMs: 50, p90Ms: 90, medFrames: 5, p90Frames: 9 });
  });
  it('keeps every action × device in its own row', () => {
    const st = pressStats([s('shoot', 'pad', 16, 1), s('shoot', 'touch', 33, 2), s('hesi', 'pad', 0, 0), s('shoot', 'pad', 50, 3)]);
    expect(Object.keys(st).sort()).toEqual(['hesi pad', 'shoot pad', 'shoot touch']);
    expect(st['shoot pad']).toEqual({ n: 2, medMs: 16, p90Ms: 50, medFrames: 1, p90Frames: 3 });
    expect(st['shoot touch'].n).toBe(1);
  });
  it('one sample is its own median and p90; no samples, no rows', () => {
    expect(pressStats([s('block', 'keyboard', 7, 0)])['block keyboard']).toEqual({ n: 1, medMs: 7, p90Ms: 7, medFrames: 0, p90Frames: 0 });
    expect(pressStats([])).toEqual({});
  });
  it('does not reorder the caller’s samples', () => {
    const list = [s('pass', 'pad', 30, 2), s('pass', 'pad', 10, 1)];
    pressStats(list);
    expect(list.map((x) => x.ms)).toEqual([30, 10]);
  });
});

describe('pressTable (CO-3): a row under n says UNMEASURED, never a number', () => {
  it('prints numbers only at n ≥ minN', () => {
    const many = Array.from({ length: 20 }, (_, i) => s('shoot', 'pad', i, i % 3));
    const t = pressTable(pressStats([...many, s('post', 'touch', 40, 2)]), 20);
    const rows = t.split('\n');
    expect(rows[0]).toBe('| Action | Device | n | Median frames | p90 frames | Median ms | p90 ms |');
    expect(rows).toContain('| post | touch | 1 | UNMEASURED (n < 20) | | | |');
    expect(rows).toContain('| shoot | pad | 20 | 1 | 2 | 9.0 | 17.0 |');
  });
});

describe('PressLatencyProbe (CO-3): a start consumes the newest press on its wire', () => {
  it('counts mode frames and ms from the press to the start', () => {
    const p = new PressLatencyProbe();
    p.press('shoot', 'pad', 1000);
    p.tick(); p.tick();
    expect(p.start('shoot', 'shoot', 1033)).toEqual({ action: 'shoot', device: 'pad', ms: 33, frames: 2 });
    expect(p.start('shoot', 'shoot', 1050)).toBeNull();   // consumed: one press, one sample
  });
  it('a start with no press behind it records nothing; wires do not cross', () => {
    const p = new PressLatencyProbe();
    p.press('pass', 'touch', 10);
    expect(p.start('block', 'block', 20)).toBeNull();
    expect(p.samples()).toEqual([]);
    expect(p.start('pass', 'pass', 20)?.device).toBe('touch');
  });
  it('a re-press replaces the stale one; a same-frame start is 0 frames', () => {
    const p = new PressLatencyProbe();
    p.press('rflick', 'keyboard', 0);
    p.tick();
    p.press('rflick', 'pad', 100);
    expect(p.start('rflick', 'hesi', 100)).toEqual({ action: 'hesi', device: 'pad', ms: 0, frames: 0 });
    expect(p.stats()['hesi pad'].n).toBe(1);
    p.reset();
    expect(p.samples()).toEqual([]);
    expect(p.start('rflick', 'hesi', 200)).toBeNull();
  });
});

describe('pressDevice / crossedUp (CO-3)', () => {
  it('names the hand from the DOM event in flight and the bus tag', () => {
    expect(pressDevice({ type: 'keydown' }, true)).toBe('keyboard');
    expect(pressDevice(undefined, true, 'key')).toBe('keyboard');
    expect(pressDevice(undefined, false, 'space')).toBe('keyboard');
    expect(pressDevice({ type: 'pointerdown' }, true)).toBe('touch');
    expect(pressDevice({ type: 'touchstart' }, false)).toBe('touch');
    expect(pressDevice({ type: 'message' }, false)).toBe('link');
    expect(pressDevice(undefined, true)).toBe('pad');
    expect(pressDevice(undefined, false)).toBe('keyboard');   // the keyboard sweep's timer steps
  });
  it('fires only on the sample that crosses the ring going up', () => {
    expect(crossedUp(0.3, 0.72, 0.72)).toBe(true);
    expect(crossedUp(0.72, 0.9, 0.72)).toBe(false);
    expect(crossedUp(0.9, 0.5, 0.72)).toBe(false);
    expect(crossedUp(0, 1, 0.32)).toBe(true);
  });
});

describe('PressLatencyProbe.feed (CO-3): which bus events are presses', () => {
  it('the face buttons and the post doors each press their own wire', () => {
    const p = new PressLatencyProbe();
    p.feed({ t: 'button', btn: 'X', pressed: true }, 'pad', 0);
    p.feed({ t: 'button', btn: 'A', pressed: true }, 'pad', 0);
    p.feed({ t: 'button', btn: 'Y', pressed: true }, 'pad', 0);
    p.feed({ t: 'button', btn: 'L1', pressed: true, src: 'key' }, 'keyboard', 0);
    expect(p.start('shoot', 'shoot', 5)?.device).toBe('pad');
    expect(p.start('pass', 'pass', 5)).not.toBeNull();
    expect(p.start('block', 'block', 5)).not.toBeNull();
    expect(p.start('post', 'post', 5)?.device).toBe('keyboard');
  });
  it('a release is not a press; a body event is nobody’s', () => {
    const p = new PressLatencyProbe();
    p.feed({ t: 'button', btn: 'X', pressed: false }, 'pad', 0);
    p.feed({ t: 'trigger', side: 'L', value: 1, src: 'body' }, 'pad', 0);
    p.feed({ t: 'stick', side: 'R', x: 1, y: 0, src: 'body' }, 'pad', 0);
    expect(p.start('shoot', 'shoot', 1)).toBeNull();
    expect(p.start('post', 'post', 1)).toBeNull();
    expect(p.start('rflick', 'flick', 1)).toBeNull();
  });
  it('the L trigger presses post once, on the sample that rises past 0.4', () => {
    const p = new PressLatencyProbe();
    p.feed({ t: 'trigger', side: 'L', value: 0.3 }, 'pad', 0);
    expect(p.start('post', 'post', 0)).toBeNull();
    p.feed({ t: 'trigger', side: 'L', value: 0.5 }, 'pad', 10);
    p.feed({ t: 'trigger', side: 'L', value: 0.9 }, 'pad', 20);   // still held: no new press
    expect(p.start('post', 'post', 30)?.ms).toBe(20);
  });
  it('the R stick stamps the flick ring and the home ring as it crosses them', () => {
    const p = new PressLatencyProbe();
    p.feed({ t: 'stick', side: 'R', x: 0.4, y: 0 }, 'touch', 100);   // out of home
    p.feed({ t: 'stick', side: 'R', x: 0.8, y: 0 }, 'touch', 116);   // past the flick ring
    expect(p.start('rflick', 'flick', 116)?.ms).toBe(0);
    expect(p.start('rstick', 'sweep', 150)?.ms).toBe(50);
    p.feed({ t: 'stick', side: 'R', x: 0, y: 0 }, 'touch', 200);
    p.feed({ t: 'stick', side: 'R', x: 0, y: -1 }, 'keyboard', 300);   // a key: both rings on one event
    expect(p.start('rflick', 'hesi', 300)?.device).toBe('keyboard');
    expect(p.start('rstick', 'sweep', 300)?.device).toBe('keyboard');
  });
});
