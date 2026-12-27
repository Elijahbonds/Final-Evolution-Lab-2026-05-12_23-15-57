import { describe, expect, it, afterEach } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { phase5Allowed, PHASE5_BLOCKED_MODES } from './phase5Guard';
import { P5_KEY_LIGHT } from './phase5KeyLight';
import { P5_CONTACT_GROUND } from '../visual/phase5ContactGround';
import { P5_SKY_HAZE } from './phase5SkyHaze';
import { P5_COURT_SURFACES } from '../visual/phase5CourtSurfaces';
import { P5_NIGHT_ARENA } from './phase5NightArena';
import { P5_LIVING_ARENA } from '../visual/phase5LivingArena';
import { P5_CROSSROADS_DRESS } from '@/lib/adventure/city/phase5CrossroadsDress';

describe('Phase 5 switches & shared guard', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('all seven Phase 5 switches exist in knobs.ts with def: 0 and constants === 0', () => {
    const ids = [
      'look.p5KeyLight',
      'look.p5ContactGround',
      'look.p5SkyHaze',
      'look.p5CourtSurfaces',
      'look.p5NightArena',
      'venue.p5LivingArena',
      'city.p5CrossroadsDress',
    ];
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, id).toBeDefined();
      expect(k?.def, id).toBe(0);
    }
    expect([
      P5_KEY_LIGHT,
      P5_CONTACT_GROUND,
      P5_SKY_HAZE,
      P5_COURT_SURFACES,
      P5_NIGHT_ARENA,
      P5_LIVING_ARENA,
      P5_CROSSROADS_DRESS,
    ]).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('phase5Allowed blocks dunk, dunkduel, karate, karate_endless, karate-endless, physics_arena*, null, empty, and /play/dunk', () => {
    for (const bad of ['dunk', 'dunkduel', 'karate', 'karate_endless', 'karate-endless', 'physics_arena', 'physics_arena_v2', '', null, undefined]) {
      expect(phase5Allowed(bad), String(bad)).toBe(false);
    }
    expect(PHASE5_BLOCKED_MODES.has('dunk')).toBe(true);
    expect(phase5Allowed('volleyball')).toBe(true);
    expect(phase5Allowed('karate-vs')).toBe(true);
    expect(phase5Allowed('skateboard')).toBe(true);

    (globalThis as { window?: { location: { pathname: string; search: string } } }).window = { location: { pathname: '/play/dunk', search: '' } };
    expect(phase5Allowed('volleyball')).toBe(false);

    (globalThis as { window?: { location: { pathname: string; search: string } } }).window = { location: { pathname: '/play/volleyball', search: '?look=legacy' } };
    expect(phase5Allowed('volleyball')).toBe(false);
  });
});
