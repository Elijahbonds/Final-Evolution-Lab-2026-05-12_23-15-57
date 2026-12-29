// art.clothArms may show in 1v1 and nowhere else, whatever the switch says (lane/cloth-bar, 2026-12-29).
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ARM_MODES, clothArmsOn } from './clothArms';
import { MODES } from '../modes/registry';

afterEach(() => resetFeelForTests());
describe('the raised arm\'s sleeve is 1v1\'s alone', () => {
  it('ships on there (the owner, 2026-12-29)', () => { expect(clothArmsOn('onevone')).toBe(true); });
  it('switched on, it is on in 1v1 and off in every other mode of the registry, and where no mode is named', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothArms', 1);
    expect(clothArmsOn('onevone')).toBe(true); expect([...ARM_MODES]).toEqual(['onevone']); expect(Object.keys(MODES)).toContain('onevone');
    for (const m of [...Object.keys(MODES).filter((k) => k !== 'onevone'), 'karate-vs', null, undefined]) expect(clothArmsOn(m), String(m)).toBe(false);
  });
});
