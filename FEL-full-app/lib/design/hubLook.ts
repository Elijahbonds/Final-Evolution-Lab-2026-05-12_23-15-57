// THE HUB LOOK (docs/QUALITY-PLAN.md Q3, 2026-12-26). The Marketplace and FEL Kitchens were drawn in amber on their own
// brown gradients, with their own buttons and tabs: a second product inside the app. Both are inline-styled (they render
// inside a 3D room's panel, where the page's stylesheet classes were never used), so this is the app's system AS INLINE
// STYLES, built from the tokens (lib/design/tokens.ts) and the theme's own custom properties: the card surface, the type
// scale's sizes, the kit's primary pill and its neutral tabs. One place, so the two rooms cannot drift apart again.
// No colour is written here by hand.
import type { CSSProperties } from 'react';
import { COLOR, RADIUS } from './tokens';
import { TYPE_SIZES_PX } from './type';

const DISPLAY = 'var(--font-display, var(--font-sans, ui-sans-serif)), ui-sans-serif, system-ui, sans-serif';
const TEXT = 'var(--font-sans, ui-sans-serif), system-ui, sans-serif';
/** a token colour at an alpha, as #rrggbbaa (lib/design/palette.ts: data-built colours need real hex) */
const a = (hex: string, alpha: number): string => `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
const HAIRLINE = a(COLOR.text, 0.12);

export const HUB_LOOK = {
  /** the room's panel: the one card material */
  root: { color: COLOR.text, background: 'var(--fel-elev-1)', boxShadow: 'var(--fel-highlight)', border: `1px solid ${a(COLOR.text, 0.08)}`, padding: 20, borderRadius: RADIUS.card, fontFamily: TEXT },
  /** the room's name: the type scale's heading */
  title: { margin: 0, fontFamily: DISPLAY, fontSize: TYPE_SIZES_PX.heading.phone, fontWeight: 700, lineHeight: 1.1, letterSpacing: '0.03em', textTransform: 'uppercase', color: COLOR.text },
  /** the line under it: small */
  lede: { marginTop: 4, fontSize: TYPE_SIZES_PX.small.phone, lineHeight: 1.4, color: COLOR.textSoft },
  tabs: { display: 'flex', gap: 8, margin: '12px 0', flexWrap: 'wrap' },
  /** the kit's neutral segment; `tabOn` is the selected one */
  tab: { minHeight: 44, padding: '6px 16px', borderRadius: RADIUS.pill, border: `1px solid ${HAIRLINE}`, background: a(COLOR.text, 0.06), color: COLOR.textSoft, cursor: 'pointer', fontFamily: TEXT, fontSize: TYPE_SIZES_PX.label.phone, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase' },
  tabOn: { background: a(COLOR.text, 0.14), color: COLOR.text, borderColor: a(COLOR.text, 0.24) },
  row: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 },
  input: { minHeight: 44, padding: '8px 12px', borderRadius: 12, border: `1px solid ${COLOR.line}`, background: COLOR.surface2, color: COLOR.text, fontFamily: TEXT, fontSize: TYPE_SIZES_PX.body.phone },
  area: { width: '100%', minHeight: 120, marginTop: 10, padding: 12, borderRadius: 12, border: `1px solid ${COLOR.line}`, background: COLOR.surface2, color: COLOR.text, fontFamily: TEXT, fontSize: TYPE_SIZES_PX.body.phone },
  /** the one main action of a row: the accent pill (the kit's PrimaryCta, smaller) */
  btn: { minHeight: 44, padding: '8px 18px', borderRadius: RADIUS.pill, border: 'none', background: 'var(--fel-accent)', color: 'var(--fel-accent-ink)', fontFamily: DISPLAY, fontSize: TYPE_SIZES_PX.body.phone, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', cursor: 'pointer' },
  /** a second action: the accent as an outline */
  btnAlt: { minHeight: 44, padding: '8px 16px', borderRadius: RADIUS.pill, border: `1px solid ${a(COLOR.cyan, 0.4)}`, background: a(COLOR.cyan, 0.12), color: COLOR.cyan, fontFamily: TEXT, fontSize: TYPE_SIZES_PX.small.phone, fontWeight: 600, cursor: 'pointer' },
  card: { padding: 14, borderRadius: 16, background: COLOR.surface2, border: `1px solid ${COLOR.line}`, marginTop: 8 },
  tagRow: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 },
  tag: { fontSize: TYPE_SIZES_PX.label.phone, padding: '3px 10px', borderRadius: RADIUS.pill, background: a(COLOR.text, 0.06), border: `1px solid ${HAIRLINE}`, color: COLOR.textSoft },
  /** a claim that is somebody's own (a certification they say they hold) */
  tagClaim: { background: a(COLOR.emerald, 0.1), border: `1px solid ${a(COLOR.emerald, 0.4)}`, color: COLOR.emerald },
  /** a price, a figure worth reading */
  price: { fontFamily: DISPLAY, fontWeight: 800, color: COLOR.text },
  meta: { fontSize: TYPE_SIZES_PX.label.phone, color: COLOR.textDim },
  quiet: { fontSize: TYPE_SIZES_PX.small.phone, color: COLOR.textDim },
  step: { fontFamily: DISPLAY, fontSize: TYPE_SIZES_PX.body.phone, fontWeight: 700, letterSpacing: '0.03em', marginTop: 16, color: COLOR.text },
  /** the honest notice that the room is a preview / not live: the kit's warning tone, body size */
  notice: { marginTop: 10, padding: '10px 12px', borderRadius: 12, border: `1px solid ${a(COLOR.gold, 0.4)}`, background: a(COLOR.gold, 0.1), fontSize: TYPE_SIZES_PX.body.phone, lineHeight: 1.5, color: COLOR.text },
  /** a legal / compliance paragraph: body size, full strength, a hairline at the left */
  legal: { marginTop: 16, padding: '8px 12px', borderLeft: `3px solid ${COLOR.line}`, fontSize: TYPE_SIZES_PX.body.phone, lineHeight: 1.5, color: COLOR.textSoft },
  /** the short message after an action */
  note: { marginTop: 10, padding: '8px 14px', borderRadius: RADIUS.pill, background: a(COLOR.text, 0.14), color: COLOR.text, width: 'fit-content', fontSize: TYPE_SIZES_PX.small.phone },
  reader: { marginTop: 10, padding: 14, borderRadius: 12, background: COLOR.surface, border: `1px solid ${COLOR.line}`, maxHeight: 380, overflowY: 'auto', whiteSpace: 'pre-wrap', fontSize: TYPE_SIZES_PX.body.phone, lineHeight: 1.5, width: '100%' },
  /** good / held states in a line of text */
  good: { color: COLOR.emerald, fontWeight: 700 },
  held: { color: COLOR.gold, fontWeight: 700 },
} satisfies Record<string, CSSProperties>;
