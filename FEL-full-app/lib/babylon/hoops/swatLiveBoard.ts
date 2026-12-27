/**
 * #21 Swats go straight to a live rebound (behind `hoops.swatLiveBoardOn`, default OFF).
 *
 * Only swatted attempts start the live board on the swat frame; rattled-out rival
 * dunks keep the existing 900 ms schedule even when the switch is ON.
 */
import { swatLiveBoardOn } from './phase4Switches';

export function shouldSwatStartLiveBoard(swatted: boolean, serverOn?: boolean): boolean {
  return swatted && swatLiveBoardOn(serverOn);
}
