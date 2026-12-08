// lane/hoops-online SIDE BY SIDE: the join card, the routing for the game, the rematch, and where it is never offered.
import { describe, it, expect, beforeEach } from 'vitest';
import type { FelInput } from '@/lib/babylon/core/InputBus';
import { SBS_KEYS_SLOT, SideBySide, deviceName, rememberSeats, rememberedSeats, sideBySideHeadline, sideBySideRequested, type SbsBus } from './sideBySide';

function fakeBus(pads: { slot: number; name: string }[] = [{ slot: 0, name: 'Xbox Wireless Controller' }, { slot: 1, name: 'DualSense Wireless Controller' }]) {
  let fn: ((e: FelInput, slot: number) => void) | null = null;
  const emitted: FelInput[] = [];
  const bus: SbsBus & { slot(e: FelInput, s: number): void; emitted: FelInput[] } = {
    padFilter: null, keysSlot: null, emitted,
    onSlot: (f) => { fn = f; return () => { fn = null; }; },
    emit: (e) => { emitted.push(e); },
    pads: () => pads,
    slot: (e, s) => fn?.(e, s),
  };
  return bus;
}
const A = (pressed = true): FelInput => ({ t: 'button', btn: 'A', pressed });

beforeEach(() => rememberSeats(null, null));

describe('Side by Side: the join card', () => {
  it('attach: no device reaches the game (pads filtered out, the keyboard on its own slot)', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    expect(bus.padFilter!(0)).toBe(false); expect(bus.padFilter!(1)).toBe(false);
    expect(bus.keysSlot).toBe(SBS_KEYS_SLOT);
    expect(s.step).toBe('join');
  });
  it('first A sits P1, a different device\'s A sits P2, P1\'s A again tips off (a START to wake the game)', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot(A(), 0);
    expect(s.p1).toEqual({ device: 'pad0', name: 'XBOX PAD' });
    bus.slot(A(false), 0); bus.slot(A(), 0);   // P1 again with nobody in P2: solo against the AI
    expect(s.step).toBe('live'); expect(s.headToHead).toBe(false);
  });
  it('two pads: P1 pad 0, P2 pad 1; live routing — pad 0 on the merged stream, pad 1 on its slot only, the keyboard with P1', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot(A(), 0); bus.slot(A(), 1);
    expect(s.p2).toEqual({ device: 'pad1', name: 'DUALSENS PAD' });   // the party's rule: the family name, 8 letters
    bus.slot(A(), 0);
    expect(s.headToHead).toBe(true);
    expect(bus.padFilter!(0)).toBe(true); expect(bus.padFilter!(1)).toBe(false);
    expect(bus.keysSlot).toBeNull();
    expect(bus.emitted).toEqual([{ t: 'button', btn: 'START', pressed: true }, { t: 'button', btn: 'START', pressed: false }]);
  });
  it('pad and keyboard: P1 the pad, P2 the keyboard (J) — the keyboard stays routed to its slot, and P2 is driven by it', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot(A(), 0); bus.slot(A(), SBS_KEYS_SLOT); bus.slot(A(), 0);
    expect(s.p2?.device).toBe('keys');
    expect(bus.keysSlot).toBe(SBS_KEYS_SLOT);
    bus.slot({ t: 'stick', side: 'L', x: 1, y: 0 }, SBS_KEYS_SLOT);
    bus.slot({ t: 'stick', side: 'L', x: -1, y: 0 }, 0);   // P1's stick never reaches P2
    expect(s.p2Source.poll(1 / 60).moveX).toBe(1);
  });
  it('keyboard P1 and pad P2: no pad reaches the merged stream, the keyboard does', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot(A(), SBS_KEYS_SLOT); bus.slot(A(), 1); bus.slot(A(), SBS_KEYS_SLOT);
    expect(bus.padFilter!(0)).toBe(false); expect(bus.padFilter!(1)).toBe(false);
    expect(bus.keysSlot).toBeNull();
    bus.slot({ t: 'button', btn: 'X', pressed: true }, 1);
    expect(s.p2Source.poll(1 / 60).actionHeld).toBe(1);
  });
  it('P2 is neutral until seated, and a stick before the tip-off is not his', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot({ t: 'stick', side: 'L', x: 1, y: 0 }, 1);
    expect(s.p2Source.poll(1 / 60).moveX).toBe(0);
  });
  it('go(false): tipped off by the card\'s START button — no second START (it would pause the game)', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    s.go(false);
    expect(bus.emitted).toEqual([]);
    expect(bus.padFilter).toBeNull();   // nobody seated: everything feeds the hero, as solo
    expect(bus.keysSlot).toBeNull();
  });
  it('dispose: the bus back to how every other game reads it', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach(); s.dispose();
    expect(bus.padFilter).toBeNull(); expect(bus.keysSlot).toBeNull();
  });
});

describe('Side by Side: the rematch keeps the seats', () => {
  it('the devices that tipped off sit down again without a press', () => {
    const bus = fakeBus(); const s = new SideBySide(bus); s.attach();
    bus.slot(A(), 1); bus.slot(A(), 0); bus.slot(A(), 1);
    expect(rememberedSeats()).toEqual(['pad1', 'pad0']);
    const bus2 = fakeBus(); const again = new SideBySide(bus2); again.attach();
    expect(again.p1?.device).toBe('pad1'); expect(again.p2?.device).toBe('pad0');
    expect(again.step).toBe('join');   // still P1's press to tip off
  });
  it('a pad that is gone is not re-seated', () => {
    rememberSeats('pad0', 'pad3');
    const s = new SideBySide(fakeBus()); s.attach();
    expect(s.p1).toBeNull(); expect(s.p2).toBeNull();
  });
});

describe('Side by Side: where it is offered', () => {
  it('?sbs=1 on a plain run', () => { expect(sideBySideRequested('?sbs=1')).toBe(true); expect(sideBySideRequested('')).toBe(false); });
  it('never on a ranked, staked, challenge, story, online, party or bracket run', () => {
    for (const q of ['?sbs=1&arena=x', '?sbs=1&mp=x', '?sbs=1&c=x', '?sbs=1&story=1', '?sbs=1&net=r', '?sbs=1&party=1', '?sbs=1&ranked=1', '?sbs=1&cup=lf1&m=0']) expect(sideBySideRequested(q), q).toBe(false);
  });
  it('device names and the end line', () => {
    expect(deviceName('keys', [])).toBe('KEYBOARD');
    expect(deviceName('pad0', [{ slot: 0, name: 'Wireless Controller' }])).toBe('GAME PAD');
    expect(sideBySideHeadline('WIN')).toBe('P1 WINS'); expect(sideBySideHeadline('LOSS')).toBe('P2 WINS');
  });
});
