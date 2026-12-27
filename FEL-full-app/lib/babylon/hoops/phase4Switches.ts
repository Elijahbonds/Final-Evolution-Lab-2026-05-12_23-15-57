/**
 * FEL Quality Phase 4: Basketball / Hoops Physics, Rim/Net & Court Feel (#19-#24).
 *
 * All six switches ship OFF (0). Each switch is ON only when its server env
 * (threaded from the page as an optional prop, default false) is ON or its
 * owner preview knob is ON. No switch depends on another.
 */
import { feel } from '../../feel-panel/feel';

/** #19 Smooth hand changes. Knob `hoops.handChangeSmoothOn`. */
export const HAND_CHANGE_SMOOTH_ON = 0;
/** #20 Varied contact reactions. Knob `hoops.contactReactVariedOn`. */
export const CONTACT_REACT_VARIED_ON = 0;
/** #21 Swats go straight to a live rebound. Knob `hoops.swatLiveBoardOn`. */
export const SWAT_LIVE_BOARD_ON = 0;
/** #22 One honest shot rule in the 3-point contest. Knob `hoops.threePtSkillShotOn`. */
export const THREE_PT_SKILL_SHOT_ON = 0;
/** #23 Rim, backboard and net response. Knob `hoops.rimNetFeelOn`. */
export const RIM_NET_FEEL_ON = 0;
/** #24 Dunk, layup and jumper body feel in 1v1 and 3v3. Knob `hoops.shotBodyFeelOn`. */
export const SHOT_BODY_FEEL_ON = 0;

export interface HoopsPhase4ServerFlags {
  handChangeSmoothOn?: boolean;
  contactReactVariedOn?: boolean;
  swatLiveBoardOn?: boolean;
  threePtSkillShotOn?: boolean;
  rimNetFeelOn?: boolean;
  shotBodyFeelOn?: boolean;
}

const serverFlags: Required<HoopsPhase4ServerFlags> = {
  handChangeSmoothOn: false,
  contactReactVariedOn: false,
  swatLiveBoardOn: false,
  threePtSkillShotOn: false,
  rimNetFeelOn: false,
  shotBodyFeelOn: false,
};

/** Apply optional server-env flags for the mounted hoops host. Unspecified flags stay false. */
export function setHoopsPhase4ServerFlags(flags?: HoopsPhase4ServerFlags): void {
  serverFlags.handChangeSmoothOn = Boolean(flags?.handChangeSmoothOn);
  serverFlags.contactReactVariedOn = Boolean(flags?.contactReactVariedOn);
  serverFlags.swatLiveBoardOn = Boolean(flags?.swatLiveBoardOn);
  serverFlags.threePtSkillShotOn = Boolean(flags?.threePtSkillShotOn);
  serverFlags.rimNetFeelOn = Boolean(flags?.rimNetFeelOn);
  serverFlags.shotBodyFeelOn = Boolean(flags?.shotBodyFeelOn);
}

/** Reset all server-env flags to false (unmount / test cleanup). */
export function resetHoopsPhase4ServerFlags(): void {
  setHoopsPhase4ServerFlags();
}

export function handChangeSmoothOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.handChangeSmoothOn)
    || feel('hoops.handChangeSmoothOn', HAND_CHANGE_SMOOTH_ON) >= 0.5;
}

export function contactReactVariedOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.contactReactVariedOn)
    || feel('hoops.contactReactVariedOn', CONTACT_REACT_VARIED_ON) >= 0.5;
}

export function swatLiveBoardOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.swatLiveBoardOn)
    || feel('hoops.swatLiveBoardOn', SWAT_LIVE_BOARD_ON) >= 0.5;
}

export function threePtSkillShotOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.threePtSkillShotOn)
    || feel('hoops.threePtSkillShotOn', THREE_PT_SKILL_SHOT_ON) >= 0.5;
}

export function rimNetFeelOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.rimNetFeelOn)
    || feel('hoops.rimNetFeelOn', RIM_NET_FEEL_ON) >= 0.5;
}

export function shotBodyFeelOn(serverOn?: boolean): boolean {
  return Boolean(serverOn || serverFlags.shotBodyFeelOn)
    || feel('hoops.shotBodyFeelOn', SHOT_BODY_FEEL_ON) >= 0.5;
}
