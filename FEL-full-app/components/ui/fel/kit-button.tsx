'use client';
// KIT BUTTON (docs/QUALITY-PLAN.md Q15; switch ui.kitButtons, ships 0): a hand-made <button> moved onto the kit without
// touching what it does or says.
//
// A page that drew its own button now writes <KitButton kit="primary" ...> with EVERY attribute it had: the handler, type,
// disabled, aria and data attributes, its old className and style, and its children. Then:
//   0 (shipped)  it renders <button> with exactly those attributes, in the order they were written. The markup is the markup
//                of before; nothing about the kit is on the page.
//   1            it draws the kit's look for its kind, and keeps only WHERE it sat from the old class (margins, width, grid
//                and flex placement, show / hide by breakpoint):
//                  primary    the screen's main action: PrimaryCta's pill (./primary-cta.tsx). A fill that came from data
//                             (style.background: a mode's accent) is kept as it is, without the cyan glow; whether every
//                             mode's main button becomes one colour is the owner's open call 7, not decided here.
//                  secondary  an action beside it: the Chip a link draws (./chip.tsx), 44 px tall.
//                  quiet      a text button: the label type, no border, 44 px tall.
// The handler, the label, type and disabled are never read or changed here: they are passed straight to <button>.
import { useSyncExternalStore, type ButtonHTMLAttributes } from 'react';
import { subscribeFeel } from '@/lib/feel-panel/feel';
import { TYPE } from '@/lib/design/type';
import { kitButtonsOn } from '@/lib/ui/pageFrame';
import { chipActionClass } from './chip';
import { PILL_FILL, PILL_GLOW, PILL_SHAPE } from './primary-cta';

export type KitKind = 'primary' | 'secondary' | 'quiet';

const QUIET = `fel-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 ${TYPE.label} text-fel-soft hover:text-fel-text`;
const DISABLED = 'disabled:opacity-50';

/** The classes of the old button that say where it sits, not how it looks. Everything else is the kit's. */
const PLACE = /^(?:(?:sm|md|lg|xl|2xl):)?(?:-?m[trblxyse]?-\S+|w-full|w-auto|max-w-\S+|min-w-\S+|flex-1|flex-none|shrink-0|grow|self-\S+|justify-self-\S+|place-self-\S+|col-span-\S+|row-span-\S+|order-\S+|hidden|sr-only)$|^(?:sm|md|lg|xl|2xl):(?:inline-flex|flex|hidden)$/;
export const kitPlace = (className: string | undefined): string => (className ?? '').split(/\s+/).filter((c) => PLACE.test(c)).join(' ');

/** The look for a kind. `dataFill`: the button brought its own fill in `style` (kept), so the cyan glow is left off. */
export function kitLook(kit: KitKind, dataFill = false): string {
  if (kit === 'primary') return `${PILL_SHAPE} ${dataFill ? '' : PILL_GLOW} ${DISABLED}`.replace(/\s+/g, ' ');
  if (kit === 'secondary') return `${chipActionClass('neutral')} justify-center ${DISABLED}`;
  return `${QUIET} ${DISABLED}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/** The attributes <button> gets. Off: the caller's own, untouched (the same object). On: the same, with the kit's class and
 *  fill in place of the old look and `data-fel-kit` added; nothing else is read or changed. Pure, so a test can hold both. */
export function kitButtonProps(kit: KitKind, rest: ButtonProps, on: boolean): ButtonProps & { 'data-fel-kit'?: KitKind } {
  if (!on) return rest;
  const dataFill = kit === 'primary' && rest.style?.background !== undefined;
  const place = kitPlace(rest.className);
  return {
    ...rest,
    'data-fel-kit': kit,
    className: `${kitLook(kit, dataFill)}${place ? ` ${place}` : ''}`,
    style: kit === 'primary' ? (dataFill ? rest.style : PILL_FILL) : undefined,
  };
}

export function KitButton({ kit, ...rest }: ButtonProps & { kit: KitKind }) {
  // the server and the first client render read "off" (the shipped value), so turning the switch on never breaks hydration
  const on = useSyncExternalStore(subscribeFeel, kitButtonsOn, () => false);
  return <button {...kitButtonProps(kit, rest, on)} />;
}
