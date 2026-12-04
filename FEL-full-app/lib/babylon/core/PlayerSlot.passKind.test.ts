// lane/touch-2k (owner card v14 #6): the touch PASS's swipe rides its A press (FelInput button `pass`) to the slot as `intent.passKind`, for
// that one frame. A pad's or the keys' A carries none: the intent is exactly what it was (no `passKind` key at all).
import { describe, expect, it } from 'vitest';
import { LocalInputSource } from './PlayerSlot';

describe('LocalInputSource: the touch pass kind', () => {
  it('a tagged press: passKind on its frame with the press edge, gone the next', () => {
    const s = new LocalInputSource();
    s.feed({ t: 'button', btn: 'A', pressed: true, pass: 'lob' }); s.feed({ t: 'button', btn: 'A', pressed: false });
    const a = s.poll(); expect(a.pass).toBe(true); expect(a.passKind).toBe('lob'); expect(a.passHeld).toBe(false);
    const b = s.poll(); expect(b.pass).toBe(false); expect('passKind' in b).toBe(false);
  });
  it('a pad\'s A (no tag): no passKind key, the press read as before', () => {
    const s = new LocalInputSource();
    s.feed({ t: 'button', btn: 'A', pressed: true });
    const a = s.poll(); expect(a.pass).toBe(true); expect(a.passHeld).toBe(true); expect('passKind' in a).toBe(false);
  });
});
