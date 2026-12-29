/**
 * The Adventure's own keys, over the shared key map (core/InputBus KEYMAP binds none of them): 1 partner, 2 fuse / ride, 3 and 4 the
 * spell slot (the d-pad), and Z / X the right stick (lane/open-fire: a keyboard had no way to turn the camera). The lock goes to the next
 * foe on U / O (lane/lock-swarm, inputMap lockKey, handed in as `first`). One helper for the yard, the story, the battle royale and the coast: the coast named the 2 key and nothing listened to it.
 */
import type { FelInput } from '../../core/InputBus';
import { DIGIT_DPAD } from './inputMap';

/** Z looks left, X looks right, and that is all they do: past 0.7 (LOCK.flick) the stick would pass the lock too, which is U / O. [TUNE] 0.85 -> 0.6 at the join */
export const KEY_LOOK: Readonly<Record<string, number>> = Object.freeze({ z: -0.6, x: 0.6 });

type KeyEv = { key: string; type: string; repeat?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target?: unknown };
interface KeyTarget { addEventListener(t: string, f: (ev: never) => void): void; removeEventListener(t: string, f: (ev: never) => void): void }

/** Listen; returns the way to stop. Losing the window lets go of everything held (its key-up never comes). `first` hears every key before
 *  this map does and answers true when it was its own (lockKey); it is told the key-up too when the window is lost. */
export function bindAdventureKeys(emit: (e: FelInput) => void, win: KeyTarget | null = typeof window === 'undefined' ? null : window as unknown as KeyTarget, first?: (ev: KeyboardEvent) => boolean): () => void {
  if (!win) return () => {};
  const passed = new Set<string>();
  const held = new Set<string>();
  const look = (): void => { let x = 0; for (const k of held) x += KEY_LOOK[k] ?? 0; emit({ t: 'stick', side: 'R', x, y: 0 }); };
  const onKey = (ev: KeyEv): void => {
    if (first?.(ev as KeyboardEvent)) { if (ev.type === 'keydown') passed.add(ev.key); else passed.delete(ev.key); return; }
    const key = ev.key?.toLowerCase?.() ?? '', down = ev.type === 'keydown';
    const dir = DIGIT_DPAD[key];
    if ((!dir && !(key in KEY_LOOK)) || ev.repeat) return;
    if (down && (ev.ctrlKey || ev.metaKey || ev.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target as { tagName?: string } | null)?.tagName ?? ''))) return;
    if (down === held.has(key)) return;
    if (down) held.add(key); else held.delete(key);
    if (dir) emit({ t: 'dpad', dir, pressed: down }); else look();
  };
  const onBlur = (): void => {
    const was = [...held];
    held.clear();
    for (const k of was) if (DIGIT_DPAD[k]) emit({ t: 'dpad', dir: DIGIT_DPAD[k], pressed: false });
    if (was.some((k) => k in KEY_LOOK)) look();
    for (const key of passed) first?.({ key, type: 'keyup', repeat: false } as KeyboardEvent);
    passed.clear();
  };
  win.addEventListener('keydown', onKey as never);
  win.addEventListener('keyup', onKey as never);
  win.addEventListener('blur', onBlur as never);
  return () => { win.removeEventListener('keydown', onKey as never); win.removeEventListener('keyup', onKey as never); win.removeEventListener('blur', onBlur as never); };
}
