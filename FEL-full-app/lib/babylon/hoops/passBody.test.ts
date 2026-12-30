import { afterEach, expect, it, vi } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MOVE_LEGS_BEAT } from '../anim/moveLegs';
import { isResolvable } from '../anim/clipRegistry';
import { passBody } from './passBody';
afterEach(() => { resetFeelOverride('anim.cleanClipsOn'); setFeelUser(false); });
it('the man who passes throws it, legs running on, and only with the knob on', () => {
  setFeelSession(null); setFeelUser(true); setFeelOverride('anim.cleanClipsOn', 0); const beat = vi.fn(); passBody({ beat }, 'chest'); expect(beat).not.toHaveBeenCalled();
  resetFeelOverride('anim.cleanClipsOn');   // as shipped: on
  for (const k of ['chest', 'lob', 'bounce'] as const) { passBody({ beat }, k); expect(beat).toHaveBeenLastCalledWith(`bball_pass_${k}`, { fadeSec: 0.05 }); expect(MOVE_LEGS_BEAT.test(`bball_pass_${k}`)).toBe(true); expect(isResolvable(`bball_pass_${k}`)).toBe(true); }
});
