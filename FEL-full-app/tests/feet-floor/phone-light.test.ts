import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PHONE_LIGHT } from '@/lib/babylon/core/phoneLight';
import { phoneLightAsked, phoneLightTry, resetPhoneLightForTests } from '@/lib/babylon/core/phoneLightTry';
import { askPhoneLight, mayTryPhoneLight } from '@/components/games/phone-light-asker';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const says = (may: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => ({ may }) })) as unknown as typeof fetch;
const TRY = '?playtest=1&phonelight=1';
describe('the soft light on a phone waits for one try on a real one (ui.phoneLight)', () => {
  afterEach(() => { resetPhoneLightForTests(); });
  it('ships off, in the code and on the panel', () => { expect(PHONE_LIGHT).toBe(0); expect(FEEL_KNOB_BY_ID.get('ui.phoneLight')?.def).toBe(0); });
  it('only a playtest address that asks for it asks the server; every other visit asks nothing', async () => {
    for (const s of ['', '?phonelight=1', '?playtest=1', '?playtest=1&phonelight=0', '?playtest=0&phonelight=1']) {
      const f = says(true); await askPhoneLight(s, f); expect(phoneLightAsked(s)).toBe(false); expect(phoneLightTry(s)).toBeNull(); expect(f).not.toHaveBeenCalled();
    }
  });
  it('the page asks once and the game hears the answer, a yes or a no', async () => {
    for (const may of [true, false]) { resetPhoneLightForTests(); const f = says(may); const heard = phoneLightTry(TRY); await askPhoneLight(TRY, f); expect(f).toHaveBeenCalledTimes(1); expect(await heard).toBe(may); }
  });
  it('anything but a plain yes is a no', async () => {
    expect(await mayTryPhoneLight(says(true))).toBe(true);
    for (const no of [says(false), says(true, false), says('yes'), vi.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch]) expect(await mayTryPhoneLight(no)).toBe(false);
    expect(readFileSync('app/api/prq/try/route.ts', 'utf8')).toContain('mayTryBody(userId)');   // his own account, by the settings that already say who that is
  });
  it('the asker is on the play pages', () => { expect(readFileSync('app/play/layout.tsx', 'utf8')).toContain('<PhoneLightAsker />'); expect(readFileSync('components/games/phone-light-asker.tsx', 'utf8')).toContain('askPhoneLight(window.location.search, fetch)'); });
  it('the crowd on a phone and in a locked mode gives its flat normal map back', () => {
    const src = readFileSync('lib/babylon/visual/crowd/crowdBake.ts', 'utf8'); expect(src).toContain('adoptMaterial(mesh.material as PBRMaterial | null, sculpt)'); expect(src).toContain('sculpted && anatomicalSculptOn()'); expect(src).toContain('!movesLocked(scene) &&');
  });
});
