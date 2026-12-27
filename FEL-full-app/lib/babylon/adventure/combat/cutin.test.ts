import { describe, expect, it } from 'vitest';
import { CutinController } from './cutin';

describe('CutinController (#18)', () => {
  it('falls back on missing clip with exact budgets, 0.28 slow-mo, 0.4 s skip lock, +0.3 s iframes, and 8 s special cooldown', () => {
    const c = new CutinController();
    const r = c.trigger({ tier: 'special', actorId: 'p1', targetId: 'm1', nowSec: 0, reducedMotion: false });
    expect(r.requested?.moveId).toBe('SP-01');
    expect(r.presenterDone?.reason).toBe('missing');
    expect(r.pushIn?.budgetSec).toBe(1.0);
    expect(r.pushIn?.worldTimeScale).toBe(0.28);
    expect(r.pushIn?.hideBars).toBe(false);
    expect(r.iframeSec).toBeCloseTo(1.3, 4);

    // Skip refused before 0.4 s, allowed at 0.4 s
    c.tick(0.3);
    expect(c.trySkip()).toBe(false);
    c.tick(0.15);
    expect(c.trySkip()).toBe(true);

    // Special cooldown 8 s blocks second push-in within 8 s
    const r2 = c.trigger({ tier: 'special', actorId: 'p1', targetId: 'm1', nowSec: 5, reducedMotion: false });
    expect(r2.pushIn).toBeNull();
    expect(r2.landHitNow).toBe(true);

    // Finisher hides bars
    const f = c.trigger({ tier: 'finisher', actorId: 'p1', targetId: 'm1', nowSec: 10, reducedMotion: false });
    expect(f.pushIn?.budgetSec).toBe(2.0);
    expect(f.pushIn?.hideBars).toBe(true);
    expect(c.barsHidden).toBe(true);
  });

  it('skips cutin:request, push-in and slow-mo in reduced motion and shows steady banner', () => {
    const c = new CutinController();
    const r = c.trigger({ tier: 'ultimate', actorId: 'p1', targetId: null, nowSec: 0, reducedMotion: true });
    expect(r.requested).toBeNull();
    expect(r.pushIn).toBeNull();
    expect(r.reducedBanner).toBe('ULTIMATE');
    expect(r.landHitNow).toBe(true);
  });
});
