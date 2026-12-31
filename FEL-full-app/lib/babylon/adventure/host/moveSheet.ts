/**
 * THE MOVE LIST (lane/open-fire): what a player can do in the Adventure and which buttons do it on THEIR device. The controls and pause
 * screens draw it (components/adventure/MoveList). It cannot drift: host/fireAll.test.ts plays every row headless on every device and
 * fails when a row's buttons do not do what the row says, or when a move the scripted player knows has no row.
 * Pure: words only. `—` = this device has no way to do it.
 */

import { stickStrikesOn } from '../combat/strings';   // the table: STICK_STRIKES there (lane/fight-moves)

export type SheetDevice = 'pad' | 'keys' | 'touch';
export const SHEET_DEVICES: readonly { id: SheetDevice; label: string }[] = [{ id: 'pad', label: 'PAD' }, { id: 'keys', label: 'KEYS' }, { id: 'touch', label: 'TOUCH' }];
export type SheetGroup = 'MOVE' | 'STRIKE' | 'DEFEND' | 'LOCK ON' | 'MAGIC' | 'PARTNER' | 'SUPERS';

export interface SheetRow {
  group: SheetGroup;
  name: string;
  pad: string;
  keys: string;
  touch: string;
  /** The scripted player's moves this row stands for (host/fireAll FIRE_MOVES ids; `spell *` = every spell). */
  proves: readonly string[];
  /** Shown only with the drive bar on (true) or off (false). Absent = always. */
  drive?: boolean;
  /** Shown only with combat.stickStrikesV1 on. */
  stick?: boolean;
  /** Where the story opens it, when it does. */
  opens?: string;
}

const RIDE = 'needs a partner that can carry you';

export const MOVE_SHEET: readonly SheetRow[] = [
  { group: 'MOVE', name: 'Run', pad: 'L STICK', keys: 'WASD · ARROWS', touch: 'LEFT PAD', proves: [] },
  { group: 'MOVE', name: 'Look round', pad: 'R STICK', keys: 'Z · X', touch: 'RIGHT PAD', proves: [] },
  { group: 'MOVE', name: 'Jump', pad: 'A', keys: 'SPACE', touch: 'JUMP', proves: ['jump'] },
  { group: 'MOVE', name: 'Dash', pad: 'B', keys: 'SHIFT', touch: 'DASH', proves: ['dash', 'air dash'] },
  { group: 'MOVE', name: 'Sprint', pad: 'HOLD B', keys: 'HOLD SHIFT', touch: 'HOLD DASH', proves: ['sprint (hold dash)'] },
  { group: 'MOVE', name: 'Home in on a foe', pad: 'A in the air', keys: 'SPACE in the air', touch: 'JUMP in the air', proves: ['homing jump'] },
  { group: 'MOVE', name: 'Fly (fused)', pad: 'A in the air', keys: 'SPACE in the air', touch: 'JUMP in the air', proves: [], opens: 'opens at the end of Chapter 1' },
  { group: 'MOVE', name: 'Fly up · down', pad: 'HOLD A · L1', keys: 'HOLD SPACE · Q', touch: 'HOLD JUMP · ◎ GUARD', proves: ['climb (flight)', 'descend (flight)'] },
  { group: 'MOVE', name: 'Fly fast', pad: 'B · HOLD B', keys: 'SHIFT · HOLD', touch: 'DASH · HOLD', proves: ['flight burst', 'cruise'] },
  { group: 'MOVE', name: 'Ride a rail', pad: 'LAND ON IT · LEAN', keys: 'LAND ON IT · A / D', touch: 'LAND ON IT · LEAN', proves: [] },
  { group: 'MOVE', name: 'Rail trick · hop off', pad: 'X or Y · A', keys: 'L or I · SPACE', touch: 'LIGHT or HEAVY · JUMP', proves: ['rail trick', 'hop off a rail'] },
  { group: 'MOVE', name: 'Run along a wall', pad: 'JUMP AT IT · A', keys: 'JUMP AT IT · SPACE', touch: 'JUMP AT IT · JUMP', proves: ['wall run'] },
  { group: 'STRIKE', name: 'Light strikes', pad: 'X · X · X', keys: 'L · L · L', touch: 'LIGHT × 3', proves: ['light', 'light string', 'strike lands'] },
  { group: 'STRIKE', name: 'Heavy strike', pad: 'Y', keys: 'I', touch: 'HEAVY', proves: ['heavy'] },
  { group: 'STRIKE', name: 'Launch, then hit them in the air', pad: 'X · X · Y · X', keys: 'L · L · I · L', touch: 'LIGHT × 2 · HEAVY · LIGHT', proves: ['light light heavy', 'air string (after a launch)'] },
  { group: 'STRIKE', name: 'Rush in', pad: 'STICK IN + Y', keys: 'W + I', touch: 'LEFT PAD IN + HEAVY', proves: ['rush (stick in + heavy)'] },
  { group: 'STRIKE', name: 'Dash attack', pad: 'B · X', keys: 'SHIFT · L', touch: 'DASH · LIGHT', proves: ['dash attack'] },
  { group: 'STRIKE', name: 'Jump attack', pad: 'A · X or Y', keys: 'SPACE · L or I', touch: 'JUMP · LIGHT or HEAVY', proves: ['jump attack', 'jump heavy'] },
  { group: 'STRIKE', name: 'Charged heavy', pad: 'HOLD Y', keys: 'HOLD I', touch: 'HOLD HEAVY', proves: ['charged heavy (hold)'] },
  { group: 'STRIKE', name: 'Strike off a sprint', pad: 'HOLD B · X or Y', keys: 'HOLD SHIFT · L or I', touch: 'HOLD DASH · LIGHT or HEAVY', proves: ['strike off the run'] },
  { group: 'STRIKE', name: 'Strike out of a roll', pad: 'STICK + B · X or Y', keys: 'WASD + SHIFT · L or I', touch: 'LEFT PAD + DASH · LIGHT or HEAVY', proves: ['strike out of a roll'] },
  { group: 'STRIKE', name: 'Spinning kick', pad: 'STICK BACK + X', keys: 'S + L', touch: 'LEFT PAD BACK + LIGHT', proves: ['back kick (stick back + light)'], stick: true },
  { group: 'STRIKE', name: 'Round kick · elbow', pad: 'STICK SIDEWAYS + X · Y', keys: 'A or D + L · I', touch: 'LEFT PAD SIDEWAYS + LIGHT · HEAVY', proves: ['round kick (stick sideways + light)', 'spinning elbow (stick sideways + heavy)'], stick: true },
  { group: 'STRIKE', name: 'Uppercut', pad: 'X · STICK BACK + X', keys: 'L · S + L', touch: 'LIGHT · LEFT PAD BACK + LIGHT', proves: ['uppercut (light, stick back + light)'], stick: true },
  { group: 'DEFEND', name: 'Guard', pad: 'HOLD L1', keys: 'HOLD Q', touch: 'HOLD ◎ GUARD', proves: ['guard', 'guard blocks a hit'] },
  { group: 'DEFEND', name: 'Parry', pad: 'L1 as the hit lands', keys: 'Q as the hit lands', touch: '◎ GUARD as it lands', proves: ['parry'] },
  { group: 'DEFEND', name: 'Vanish from a hit', pad: 'HOLD L1 · B', keys: 'HOLD Q · SHIFT', touch: 'HOLD ◎ GUARD · DASH', proves: ['substitution (guard + dash)'] },
  { group: 'DEFEND', name: 'Roll (locked on)', pad: 'STICK + B', keys: 'WASD + SHIFT', touch: 'LEFT PAD + DASH', proves: ['dodge roll (locked)'] },
  { group: 'LOCK ON', name: 'Lock on · let go', pad: 'R1', keys: 'E', touch: '◎ LOCK', proves: ['lock on', 'lock off'] },
  { group: 'LOCK ON', name: 'Next foe', pad: 'FLICK R STICK', keys: 'U · O', touch: 'FLICK RIGHT PAD', proves: ['lock to the next foe'] },
  { group: 'LOCK ON', name: 'Homing dash', pad: 'B · B', keys: 'SHIFT · SHIFT', touch: 'DASH · DASH', proves: ['homing dash (double tap, locked)'] },
  { group: 'MAGIC', name: 'Cast the spell in your slot', pad: 'R2', keys: 'F', touch: '◎ CAST', proves: ['spell *'] },
  { group: 'MAGIC', name: 'Change slot', pad: 'D-PAD ◀ ▶', keys: '3 · 4', touch: '◀ ▶', proves: ['spell slot step', 'spell slot back'] },
  { group: 'MAGIC', name: 'Slow time', pad: 'HOLD L2', keys: 'HOLD R', touch: 'HOLD ◎ SLOW', proves: ['slow-time', 'slow-time from its slot'], opens: 'learned in Chapter 2' },
  { group: 'MAGIC', name: 'Lift a foe and throw it', pad: 'HOLD R2, let go', keys: 'HOLD F, let go', touch: 'HOLD ◎ CAST, let go', proves: ['lift: hold it, then throw'], opens: 'needs the lift spell' },
  { group: 'PARTNER', name: 'Tell your partner what to do', pad: 'D-PAD ▲', keys: '1', touch: '◎ PARTNER', proves: ['partner command'] },
  { group: 'PARTNER', name: 'Fuse · come apart', pad: 'D-PAD ▼ (bond full)', keys: '2 (bond full)', touch: '◎ FUSE (bond full)', proves: ['fuse', 'come apart'], opens: 'opens at the end of Chapter 1' },
  { group: 'PARTNER', name: 'Ride · get off', pad: 'D-PAD ▼', keys: '2', touch: '◎ FUSE · RIDE', proves: ['ride', 'ride with the meter full', 'get off'], opens: RIDE },
  { group: 'PARTNER', name: 'Help your partner up', pad: 'STAND BESIDE THEM', keys: 'STAND BESIDE THEM', touch: 'STAND BESIDE THEM', proves: ['help the partner up'] },
  { group: 'SUPERS', name: 'Special', pad: 'STICK BACK + Y', keys: 'S + I', touch: 'LEFT PAD BACK + HEAVY', proves: ['special (stick back + heavy)'], drive: false },
  { group: 'SUPERS', name: 'Finisher (a weak, stunned foe)', pad: 'Y', keys: 'I', touch: 'HEAVY', proves: ['finisher (heavy on a low, staggered foe)'], drive: false },
  { group: 'SUPERS', name: 'Ultimate (spell bar full)', pad: 'Y', keys: 'I', touch: 'HEAVY', proves: ['ultimate (heavy at a full meter)'], drive: false },
  { group: 'SUPERS', name: 'Special · Finisher', pad: 'HOLD L1 · Y', keys: 'HOLD Q · I', touch: 'HOLD ◎ GUARD · HEAVY', proves: ['drive special (guard + heavy)', 'drive finisher (guard + heavy)'], drive: true },
  { group: 'SUPERS', name: 'Ultimate (drive bar full)', pad: 'HOLD L1 + HOLD Y', keys: 'HOLD Q + HOLD I', touch: 'HOLD ◎ GUARD + HOLD HEAVY', proves: ['drive ultimate (guard + hold heavy)'], drive: true },
];

/** The rows this player can use: the supers as the drive switch has them, and only what this device has buttons for. */
export function sheetFor(device: SheetDevice, drive: boolean, stick = stickStrikesOn()): readonly SheetRow[] {
  return MOVE_SHEET.filter((r) => (!r.stick || stick) && (r.drive === undefined || r.drive === drive) && r[device] !== '—');
}
