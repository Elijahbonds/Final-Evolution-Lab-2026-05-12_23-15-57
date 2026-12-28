/**
 * Key 2 for the travel button (lane/travel). The shared key map binds no digits; the story binds 1 to 4 itself, and lane/open-fire has one
 * helper for every place (adventure/host/keys.ts): when it lands, this file goes and the city calls that. Losing the window lets go.
 */
import type { FelInput } from '@/lib/babylon/core/InputBus';

export function bindTravelKey(emit: (e: FelInput) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let held = false;
  const send = (down: boolean): void => { if (held !== down) { held = down; emit({ t: 'dpad', dir: 'down', pressed: down }); } };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== '2' || e.repeat) return;
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? ''))) return;
    send(e.type === 'keydown');
  };
  const onBlur = (): void => send(false);
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey); window.addEventListener('blur', onBlur);
  return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('blur', onBlur); };
}
