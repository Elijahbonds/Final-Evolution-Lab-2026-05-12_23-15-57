/**
 * Quality wave 6 loose end (pass 18 noted it). A roaming foe's mind is changed by registering it with the combat system
 * again (roam/mount.ts `remind`: its def to rouse it, its def noticing nobody to calm it). Registration gives a foe the win
 * conditions name (combat/rings.ts WIN_FOES: the brute, the caster) its WHOLE aura. So with `advWin.shield` on, a player who
 * wore an aura down, walked away until the group calmed and came back met a full aura again.
 *
 * `keepAura` reads the aura a body has and returns the call that puts it back after the re-registration. It reads and writes
 * the fight record the combat code already exports (combat/fightState.ts `fightStateOf`): no combat file is edited.
 *
 *   advWin.shield 0   returns null, having read nothing: registration does what it did, exactly.
 *   a first rouse     the aura is still whole, so putting it back changes nothing.
 *   never more        the aura put back is held to the new record's own size.
 * Only the aura is kept. Posture, and a boss's phases, are not this file's. No new switch and no new number.
 */

import type { AdventureActor } from '../contracts';
import { fightStateOf } from '../combat/fightState';
import { shieldOn } from '../combat/winSwitches';

export function keepAura(actor: AdventureActor): (() => void) | null {
  if (!shieldOn()) return null;
  const had = fightStateOf(actor).shield;
  return () => {
    const fs = fightStateOf(actor);
    fs.shield = Math.max(0, Math.min(fs.shieldMax, had));
  };
}
