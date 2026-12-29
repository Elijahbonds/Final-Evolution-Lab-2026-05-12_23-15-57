/**
 * A pad in a script's hands (lane/open-fire): pressed by NAME, laid out by this layer's own standard mapping, so a scripted player never
 * knows a button's number. A test rig (adventure/host/fireKit.ts): nothing in the game imports it.
 */
import { STANDARD_MAPPING } from './profiles';

export type PadControl =
  | keyof typeof STANDARD_MAPPING.buttons | `dpad.${keyof typeof STANDARD_MAPPING.dpad}` | `trigger.${keyof typeof STANDARD_MAPPING.triggers}`;

const indexOf = (c: PadControl): number => {
  const m = STANDARD_MAPPING;
  if (c.startsWith('dpad.')) return m.dpad[c.slice(5) as keyof typeof m.dpad];
  if (c.startsWith('trigger.')) return m.triggers[c.slice(8) as keyof typeof m.triggers];
  return m.buttons[c as keyof typeof m.buttons];
};

export class FakePad {
  /** What `navigator.getGamepads()` would hand over. */
  readonly state = {
    index: 0, id: 'Xbox Wireless Controller', mapping: 'standard', connected: true, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
  };
  press(c: PadControl, down: boolean): void { const b = this.state.buttons[indexOf(c)]; b.pressed = down; b.value = down ? 1 : 0; }
  /** A stick as the hardware says it: y is down-positive. */
  stick(side: 'L' | 'R', x: number, y: number): void {
    const a = STANDARD_MAPPING.axes;
    this.state.axes[side === 'L' ? a.lx : a.rx] = x; this.state.axes[side === 'L' ? a.ly : a.ry] = y;
  }
}
