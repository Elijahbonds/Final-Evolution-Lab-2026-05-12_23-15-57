// BS-11 switch: the apex re-read ships OFF. With no feel override the contact is read once, at the takeoff, as before;
// the 1v1 flight only re-reads when the owner's knob hoops.apexRecheckOn is 1.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APEX_RECHECK_ON, apexRecheckOn } from './ContactDunk';
import { FEEL_KNOBS } from '../../feel-panel/knobs';

describe('BS-11: the apex re-read is behind an off-by-default switch', () => {
  it('the constant is 0 and, with no override, the switch reads off', () => {
    expect(APEX_RECHECK_ON).toBe(0);
    expect(apexRecheckOn()).toBe(false);
  });

  it('the knob exists, defaults to 0 and names its source constant', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'hoops.apexRecheckOn');
    expect(k).toBeDefined();
    expect(k!.def).toBe(0);
    expect(k!.min).toBe(0);
    expect(k!.max).toBe(1);
    expect(k!.source).toBe('lib/babylon/core/ContactDunk.ts APEX_RECHECK_ON');
  });

  it('the 1v1 flight gates the re-read on the switch', () => {
    const one = readFileSync('lib/babylon/modes/OneVOneMode.ts', 'utf8');
    expect(one).toMatch(/if \(!apexDone && k >= APEX_RECHECK_K && apexRecheckOn\(\)\) \{/);
  });
});
