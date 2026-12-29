import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PHONE_LIGHT, phoneLightAsked, phoneLightTry, resetPhoneLightForTests } from '@/lib/babylon/core/phoneLight';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const says = (may: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => ({ may }) })) as unknown as typeof fetch;
describe('the soft light on a phone waits for one try on a real one (ui.phoneLight)', () => {
  afterEach(() => resetPhoneLightForTests());
  it('ships off, in the code and on the panel', () => { expect(PHONE_LIGHT).toBe(0); expect(FEEL_KNOB_BY_ID.get('ui.phoneLight')?.def).toBe(0); });
  it('only a playtest address that asks for it asks the server, and every other visit asks nothing', () => {
    expect(phoneLightAsked('?playtest=1&phonelight=1')).toBe(true); const f = says(true);
    for (const s of ['', '?phonelight=1', '?playtest=1', '?playtest=1&phonelight=0', '?playtest=0&phonelight=1']) { expect(phoneLightAsked(s)).toBe(false); expect(phoneLightTry(s, f)).toBeNull(); }
    expect(f).not.toHaveBeenCalled();
  });
  it('the server decides, once a page: a yes, a no, an error and no answer', async () => {
    const f = says(true); expect(await phoneLightTry('?playtest=1&phonelight=1', f)).toBe(true); expect(await phoneLightTry('?playtest=1&phonelight=1', f)).toBe(true); expect(f).toHaveBeenCalledTimes(1);
    for (const no of [says(false), says(true, false), says('yes'), vi.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch]) { resetPhoneLightForTests(); expect(await phoneLightTry('?playtest=1&phonelight=1', no)).toBe(false); }
    expect(readFileSync('app/api/prq/try/route.ts', 'utf8')).toContain('mayTryBody(userId)');   // his own account, by the settings that already say who that is
  });
  it('the crowd on a phone and in a locked mode gives its flat normal map back', () => {
    const src = readFileSync('lib/babylon/visual/crowd/crowdBake.ts', 'utf8'); expect(src).toContain('adoptMaterial(mesh.material as PBRMaterial | null, sculpt)'); expect(src).toContain('sculpted && anatomicalSculptOn()'); expect(src).toContain('!movesLocked(scene) &&');
  });
});
