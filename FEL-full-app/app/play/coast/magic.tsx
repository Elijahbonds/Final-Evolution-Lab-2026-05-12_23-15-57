'use client';

// /play/coast, lane/world-change (world.change; 0 = none of this): the four spells the Coast lends you, and the slam. A tap casts at once;
// keys 5 to 8 do the same; on a pad the d-pad picks,
// R2 casts and Y slams (F and I on a keyboard), so the bar shows which one is up.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowDownToLine, Flame, Flower2, Mountain, Snowflake, type LucideIcon } from 'lucide-react';
import { changeUi } from '@/lib/adventure/change/ui';

const ICON: Record<string, LucideIcon> = { ice: Snowflake, earth: Mountain, fire: Flame, light: Flower2 };
/** What each does here, in a word: the button's name for a screen reader too. */
const DOES: Record<string, string> = { ice: 'Freeze', earth: 'Raise', fire: 'Burn', light: 'Bloom' };
const NOTE_MS = 2600;

export function CoastMagicBar({ touch }: { touch: boolean }) {
  const ui = useSyncExternalStore(changeUi.subscribe, changeUi.getSnapshot, changeUi.getSnapshot);
  const [note, setNote] = useState(false);
  useEffect(() => {
    if (!ui.noteAt) return;
    setNote(true);
    const t = setTimeout(() => setNote(false), NOTE_MS);
    return () => clearTimeout(t);
  }, [ui.noteAt]);
  // a computer casts each with one key: 5 to 8, which nothing else here uses
  const count = ui.spells.length;
  useEffect(() => {
    if (!count) return;
    const onKey = (e: KeyboardEvent) => {
      const k = '5678'.indexOf(e.key);
      if (k < 0 || k >= count || e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
      changeUi.press(k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);
  if (!count) return null;
  const button = (key: string, label: string, Icon: LucideIcon, on: boolean, hint: string, press: () => void) => (
    <button key={key} type="button" data-testid={`coast-magic-${key}`} aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); press(); }} onKeyDown={(e) => { if (e.key === 'Enter') press(); }}
      className={`inline-flex min-h-[52px] min-w-[52px] flex-col items-center justify-center rounded-xl text-xs font-bold ${on ? 'bg-fel-them text-black' : 'bg-fel-backdrop-60 text-white'}`}>
      <Icon aria-hidden className="h-6 w-6" /><span>{label}{!touch && <span className="ml-1 opacity-75">{hint}</span>}</span>
    </button>
  );
  return (
    <div data-testid="coast-magic" role="group" aria-label="Your magic"
      className={`absolute z-10 flex gap-1.5 ${touch ? 'right-3 top-[10.5rem] flex-col landscape:right-auto landscape:left-1/2 landscape:top-[4.25rem] landscape:-translate-x-1/2 landscape:flex-row' : 'bottom-5 left-1/2 -translate-x-1/2'}`}>
      {ui.spells.map((s, k) => button(s.element, DOES[s.element] ?? s.name, ICON[s.element] ?? Flame, k === ui.slot, String(k + 5), () => changeUi.press(k)))}
      {button('slam', 'Slam', ArrowDownToLine, false, 'I', () => changeUi.press('slam'))}
      <div aria-label={`Energy ${ui.energy10 * 10} percent`} role="img" className={`self-stretch overflow-hidden rounded-full bg-fel-backdrop-60 ${touch ? 'h-2 landscape:hidden' : 'hidden'}`}>
        <div className="h-full bg-fel-them" style={{ width: `${ui.energy10 * 10}%` }} />
      </div>
      {note && <p role="status" className={`absolute whitespace-nowrap rounded-full bg-fel-backdrop-75 px-3 py-1 text-sm text-white ${touch ? 'right-0 top-full mt-1' : 'bottom-full left-0 mb-1'}`}>{ui.note}</p>}
    </div>
  );
}
