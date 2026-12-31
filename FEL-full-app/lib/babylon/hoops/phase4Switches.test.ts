import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import {
  HAND_CHANGE_SMOOTH_ON,
  CONTACT_REACT_VARIED_ON,
  SWAT_LIVE_BOARD_ON,
  THREE_PT_SKILL_SHOT_ON,
  RIM_NET_FEEL_ON,
  SHOT_BODY_FEEL_ON,
  handChangeSmoothOn,
  contactReactVariedOn,
  swatLiveBoardOn,
  threePtSkillShotOn,
  rimNetFeelOn,
  shotBodyFeelOn,
  setHoopsPhase4ServerFlags,
  resetHoopsPhase4ServerFlags,
} from './phase4Switches';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';
import {
  hoopsHandChangeSmoothEnabled,
  hoopsContactReactVariedEnabled,
  hoopsSwatLiveBoardEnabled,
  hoopsThreePtSkillShotEnabled,
  hoopsRimNetFeelEnabled,
  hoopsShotBodyFeelEnabled,
} from '../../flags';

const ENV_KEYS = [
  'HOOPS_HAND_CHANGE_SMOOTH_ENABLED',
  'HOOPS_CONTACT_REACT_VARIED_ENABLED',
  'HOOPS_SWAT_LIVE_BOARD_ENABLED',
  'HOOPS_THREE_PT_SKILL_SHOT_ENABLED',
  'HOOPS_RIM_NET_FEEL_ENABLED',
  'HOOPS_SHOT_BODY_FEEL_ENABLED',
] as const;

// on since 2026-12-30 (lane/switch-on-2): each case starts with it at 0, so the "at 0" cases still hold what 0 does
beforeEach(() => { setFeelUser(true); setFeelSession(null); for (const id of ['hoops.handChangeSmoothOn', 'hoops.contactReactVariedOn', 'hoops.swatLiveBoardOn', 'hoops.threePtSkillShotOn', 'hoops.rimNetFeelOn', 'hoops.shotBodyFeelOn']) setFeelOverride(id, 0); });
afterEach(() => resetFeelForTests());
afterEach(() => {
  resetHoopsPhase4ServerFlags();
  for (const k of ENV_KEYS) delete process.env[k];
});

describe('Phase 4 Hoops switch contract (#19-#24)', () => {
  it('all six ship 1 (owner, 2026-12-30: turn those switches on)', () => {
    expect(HAND_CHANGE_SMOOTH_ON).toBe(1);
    expect(CONTACT_REACT_VARIED_ON).toBe(1);
    expect(SWAT_LIVE_BOARD_ON).toBe(1);
    expect(THREE_PT_SKILL_SHOT_ON).toBe(1);
    expect(RIM_NET_FEEL_ON).toBe(1);
    expect(SHOT_BODY_FEEL_ON).toBe(1);
  });

  it('all six knob rows exist with def: 1 in group Hoops · quality phase 4', () => {
    const ids = [
      'hoops.handChangeSmoothOn',
      'hoops.contactReactVariedOn',
      'hoops.swatLiveBoardOn',
      'hoops.threePtSkillShotOn',
      'hoops.rimNetFeelOn',
      'hoops.shotBodyFeelOn',
    ];
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id);
      expect(k, `knob ${id} missing`).toBeDefined();
      expect(k!.def).toBe(1);
      expect(k!.min).toBe(0);
      expect(k!.max).toBe(1);
      expect(k!.step).toBe(1);
      expect(k!.group).toBe('Hoops · quality phase 4');
    }
  });

  it('each server reader is false when env is unset, "0" or "false" and true when "1"', () => {
    const pairs: [string, () => boolean][] = [
      ['HOOPS_HAND_CHANGE_SMOOTH_ENABLED', hoopsHandChangeSmoothEnabled],
      ['HOOPS_CONTACT_REACT_VARIED_ENABLED', hoopsContactReactVariedEnabled],
      ['HOOPS_SWAT_LIVE_BOARD_ENABLED', hoopsSwatLiveBoardEnabled],
      ['HOOPS_THREE_PT_SKILL_SHOT_ENABLED', hoopsThreePtSkillShotEnabled],
      ['HOOPS_RIM_NET_FEEL_ENABLED', hoopsRimNetFeelEnabled],
      ['HOOPS_SHOT_BODY_FEEL_ENABLED', hoopsShotBodyFeelEnabled],
    ];
    for (const [envKey, fn] of pairs) {
      delete process.env[envKey];
      expect(fn()).toBe(false);
      process.env[envKey] = '0';
      expect(fn()).toBe(false);
      process.env[envKey] = 'false';
      expect(fn()).toBe(false);
      process.env[envKey] = '1';
      expect(fn()).toBe(true);
      delete process.env[envKey];
    }
  });

  it('no switch turns another on', () => {
    const cases: Array<[Parameters<typeof setHoopsPhase4ServerFlags>[0], () => boolean, Array<() => boolean>]> = [
      [{ handChangeSmoothOn: true }, handChangeSmoothOn, [contactReactVariedOn, swatLiveBoardOn, threePtSkillShotOn, rimNetFeelOn, shotBodyFeelOn]],
      [{ contactReactVariedOn: true }, contactReactVariedOn, [handChangeSmoothOn, swatLiveBoardOn, threePtSkillShotOn, rimNetFeelOn, shotBodyFeelOn]],
      [{ swatLiveBoardOn: true }, swatLiveBoardOn, [handChangeSmoothOn, contactReactVariedOn, threePtSkillShotOn, rimNetFeelOn, shotBodyFeelOn]],
      [{ threePtSkillShotOn: true }, threePtSkillShotOn, [handChangeSmoothOn, contactReactVariedOn, swatLiveBoardOn, rimNetFeelOn, shotBodyFeelOn]],
      [{ rimNetFeelOn: true }, rimNetFeelOn, [handChangeSmoothOn, contactReactVariedOn, swatLiveBoardOn, threePtSkillShotOn, shotBodyFeelOn]],
      [{ shotBodyFeelOn: true }, shotBodyFeelOn, [handChangeSmoothOn, contactReactVariedOn, swatLiveBoardOn, threePtSkillShotOn, rimNetFeelOn]],
    ];
    for (const [flagObj, expectedOn, expectedOff] of cases) {
      setHoopsPhase4ServerFlags(flagObj);
      expect(expectedOn()).toBe(true);
      for (const other of expectedOff) expect(other()).toBe(false);
      resetHoopsPhase4ServerFlags();
    }
  });
});
