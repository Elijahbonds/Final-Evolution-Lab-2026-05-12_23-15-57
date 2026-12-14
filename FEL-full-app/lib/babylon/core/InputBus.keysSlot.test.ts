// lane/hoops-online SIDE BY SIDE: InputBus.keysSlot sends the keyboard to the slot stream (a keyboard P2 beside a pad P1, or the join
// card keeping every device off the merged stream). null — the default — is today: the keyboard feeds the merged stream.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InputBus, type FelInput } from './InputBus';

const g = globalThis as unknown as Record<string, unknown>;
const saved: Record<string, unknown> = {};
let keyHandler: ((ev: { key: string; type: string; preventDefault: () => void }) => void) | null = null;

beforeEach(() => {
  for (const k of ['window', 'navigator', 'requestAnimationFrame', 'cancelAnimationFrame']) saved[k] = g[k];
  keyHandler = null;
  g.window = { addEventListener: (type: string, fn: unknown) => { if (type === 'keydown') keyHandler = fn as typeof keyHandler; }, removeEventListener: () => {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 0, getGamepads: () => [null, null, null, null] } });
  g.requestAnimationFrame = () => 0;
  g.cancelAnimationFrame = () => {};
});
afterEach(() => {
  for (const k of ['window', 'requestAnimationFrame', 'cancelAnimationFrame']) g[k] = saved[k];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: saved.navigator });
});

function rig() {
  const bus = new InputBus();
  const merged: FelInput[] = [], slots: [FelInput, number][] = [];
  bus.on((e) => merged.push(e));
  bus.onSlot((e, s) => slots.push([e, s]));
  bus.start();
  const key = (k: string, down = true) => keyHandler!({ key: k, type: down ? 'keydown' : 'keyup', preventDefault: () => {} });
  return { bus, merged, slots, key };
}

describe('InputBus.keysSlot (Side by Side)', () => {
  it('null (the default): J, W and Shift reach the merged stream exactly as before, nothing on the slots', () => {
    const { bus, merged, slots, key } = rig();
    expect(bus.keysSlot).toBeNull();
    key('j'); key('j', false); key('w'); key('Shift');
    expect(merged).toEqual([
      { t: 'button', btn: 'A', pressed: true }, { t: 'button', btn: 'A', pressed: false },
      { t: 'stick', side: 'L', x: 0, y: -1 }, { t: 'button', btn: 'R1', pressed: true, src: 'key' },
    ]);
    expect(slots).toEqual([]);
  });
  it('a slot: every key goes to that slot only, and the merged stream hears nothing', () => {
    const { bus, merged, slots, key } = rig();
    bus.keysSlot = 7;
    key('j'); key('d'); key('l'); key('l', false); key('Shift');
    expect(merged).toEqual([]);
    expect(slots.map(([e, s]) => [e.t, s])).toEqual([['button', 7], ['stick', 7], ['button', 7], ['button', 7], ['button', 7]]);
    expect(slots[1][0]).toEqual({ t: 'stick', side: 'L', x: 1, y: 0 });
  });
  it('a blur lets go of a held key on the slot it was routed to', () => {
    const { bus, slots, key } = rig();
    bus.keysSlot = 7;
    key('w');
    slots.length = 0;
    (bus as unknown as { onBlur: () => void }).onBlur();
    expect(slots).toEqual([[{ t: 'stick', side: 'L', x: 0, y: 0 }, 7]]);
  });
});
