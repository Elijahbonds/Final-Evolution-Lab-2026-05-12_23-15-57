// HAND-MADE BUTTONS ON THE KIT (docs/QUALITY-PLAN.md Q15; switch ui.kitButtons, ships 0).
//   0  a moved button renders <button> with exactly the attributes it was written with: the markup of before;
//   1  it draws the kit's look for its kind (the main pill, the chip, a quiet text button) and keeps where it sat.
// Either way its handler, its label, its type and its disabled state are the caller's, passed straight through.
// lib/ui/kit-buttons.json is the count, file by file (scripts/probes/quality-p6/button-read.mts --json writes it): hand-made
// buttons on pages may only fall, and no money, legal, consent or age page is moved by this pass.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import counts from '@/lib/ui/kit-buttons.json';
import { KitButton, kitButtonProps, kitLook, kitPlace } from '@/components/ui/fel/kit-button';
import { chipActionClass } from '@/components/ui/fel/chip';
import { PILL_FILL, PILL_GLOW, PILL_SHAPE, PrimaryCta } from '@/components/ui/fel/primary-cta';
import { Chip } from '@/components/ui/fel/chip';
import { BUTTON_HELD, buttonHeld, buttonScope } from '@/lib/ui/kitButtonScope';
import { KIT_BUTTONS, kitButtonsOn } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const ROOT = join(__dirname, '..', '..');
const saved = counts as { measured: string; total: { kit: number; hand: number }; files: Record<string, { kit: number; hand: number }> };
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('ui.kitButtons ships 0, and 0 is the button as it was written', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(KIT_BUTTONS).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.kitButtons')?.def).toBe(KIT_BUTTONS);
    expect(kitButtonsOn()).toBe(false);
  });

  it('off: the same markup as a plain <button> with the same attributes, in the same order', () => {
    const cases: Record<string, unknown>[] = [
      { type: 'button', 'data-breath-start': true, className: 'inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-bold text-black', style: { background: '#FFB020' } },
      { type: 'submit', disabled: true, className: 'fel-heading flex w-full items-center justify-center gap-2 rounded-md bg-fel-cyan py-3 text-[20px] font-bold text-black disabled:opacity-50' },
      { type: 'button', 'aria-label': 'Share', 'data-invite-share': '', className: 'mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-fel-wire-20 px-5 text-sm font-bold text-white' },
      { className: 'text-xs text-fel-white-60 underline', title: 'x' },
    ];
    for (const c of cases) for (const kit of ['primary', 'secondary', 'quiet'] as const) {
      expect(html(createElement(KitButton, { kit, ...c }, 'Go', createElement('b', null, 'now')))).toBe(html(createElement('button', c, 'Go', createElement('b', null, 'now'))));
    }
  });

  it('off: the attributes are the caller\'s own object, nothing added (no kit marker, no kit class)', () => {
    const rest = { type: 'button' as const, className: 'a b', onClick: () => undefined };
    expect(kitButtonProps('primary', rest, false)).toBe(rest);
    expect(html(createElement(KitButton, { kit: 'primary', className: 'a b' }, 'Go'))).toBe('<button class="a b">Go</button>');
  });
});

describe('ui.kitButtons 1: the kit\'s three looks, and nothing about what the button does', () => {
  it('the handler, type, disabled, aria and data attributes and the children are passed through untouched', () => {
    const onClick = () => undefined;
    for (const kit of ['primary', 'secondary', 'quiet'] as const) {
      const rest = { type: 'submit' as const, disabled: true, onClick, 'aria-label': 'Send', 'data-invite-make': '', className: 'mt-4 w-full rounded-xl bg-fel-cyan', children: 'Make my invite link' };
      const p = kitButtonProps(kit, rest, true) as Record<string, unknown>;
      for (const k of ['type', 'disabled', 'onClick', 'aria-label', 'data-invite-make', 'children']) expect(p[k], `${kit} ${k}`).toBe((rest as Record<string, unknown>)[k]);
      expect(p['data-fel-kit']).toBe(kit);
    }
  });

  it('primary is PrimaryCta\'s pill and fill; secondary is the Chip a link draws; quiet is a 44 px text button', () => {
    const cta = html(createElement(PrimaryCta, { onClick: () => undefined }, 'Go'));
    const primary = html(createElement('button', kitButtonProps('primary', { className: 'x' }, true), 'Go'));
    for (const c of `${PILL_SHAPE} ${PILL_GLOW}`.split(' ')) { expect(cta).toContain(c.replace(/&/g, '&amp;')); expect(primary).toContain(c.replace(/&/g, '&amp;')); }
    expect(kitButtonProps('primary', { className: 'x' }, true).style).toBe(PILL_FILL);
    const chip = html(createElement(Chip, { href: '/x' }, 'Go'));
    for (const c of chipActionClass('neutral').split(' ')) { expect(chip).toContain(c); expect(kitLook('secondary')).toContain(c); }
    expect(kitLook('quiet')).toContain('min-h-11');
    expect(kitLook('quiet')).not.toContain('border');
    for (const kit of ['primary', 'secondary', 'quiet'] as const) expect(kitLook(kit)).toContain('disabled:opacity-50');
  });

  it('a fill that came from data stays that fill, without the cyan glow (the one-colour call is the owner\'s, not made here)', () => {
    const style = { background: '#FFB020' };
    const p = kitButtonProps('primary', { className: 'inline-flex rounded-xl text-black', style }, true);
    expect(p.style).toBe(style);
    expect(p.className).not.toContain(PILL_GLOW);
    expect(p.className).toContain('rounded-full');
  });

  it('where the button sat is kept (margins, width, placement, show and hide); how it looked is not', () => {
    expect(kitPlace('mt-4 inline-flex min-h-11 w-full items-center rounded-xl border border-fel-wire-20 px-5 text-sm font-bold text-white sm:ml-auto hidden sm:inline-flex shrink-0 col-span-2 -mb-1'))
      .toBe('mt-4 w-full sm:ml-auto hidden sm:inline-flex shrink-0 col-span-2 -mb-1');
    expect(kitPlace(undefined)).toBe('');
    const p = kitButtonProps('secondary', { className: 'mt-4 rounded-xl border-fel-wire-20 text-white', style: { color: 'red' } }, true);
    expect(p.className!.split(' ').slice(-1)).toEqual(['mt-4']);
    expect(p.className).not.toContain('rounded-xl');
    expect(p.style).toBeUndefined();
  });
});

describe('the pages: hand-made buttons only fall, and held pages are not moved', () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) { if (e !== 'node_modules' && e !== 'api') walk(p, out); } else if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(p);
    }
    return out;
  }
  const files = ['app', 'components'].flatMap((d) => walk(join(ROOT, d))).map((f) => ({ rel: relative(ROOT, f), src: readFileSync(f, 'utf8') }));
  const hand = (src: string) => (src.match(/<button\b/g) ?? []).length;
  const kit = (src: string) => (src.match(/<KitButton\b/g) ?? []).length;

  it('the counters and the scope (controls)', () => {
    expect(hand('<button type="button">A</button><buttonish /><KitButton kit="quiet">B</KitButton>')).toBe(1);
    expect(kit('<button type="button">A</button><KitButton kit="quiet">B</KitButton>')).toBe(1);
    expect(buttonScope('components/games/boot-splash.tsx')).toBe('game');
    expect(buttonScope('app/play/onevone/page.tsx')).toBe('game');
    expect(buttonScope('app/play/page.tsx')).toBe('page');
    expect(buttonScope('components/studio/studio-shell.tsx')).toBe('tool');
    for (const rel of ['components/wallet/coin-store.tsx', 'components/age-step.tsx', 'app/consent/guardian/page.tsx', 'components/account/delete-account.tsx', 'components/stripe/verify-checkout-params.tsx', 'components/closet-view.tsx', 'components/party/social/party-chat.tsx']) expect(buttonHeld(rel), rel).not.toBeNull();
    expect(buttonHeld('components/onboarding/first-win.tsx')).toBeNull();
    for (const why of Object.values(BUTTON_HELD)) expect(why.length).toBeGreaterThan(4);
  });

  it('no page file holds more hand-made buttons than the saved count, and the total is at most the 2026-12-29 reading', () => {
    const over: string[] = []; let total = 0;
    for (const f of files) {
      if (buttonScope(f.rel) !== 'page' || f.rel === 'components/ui/fel/kit-button.tsx' || f.rel === 'components/ui/fel/primary-cta.tsx') continue;
      const n = hand(f.src); total += n;
      const was = saved.files[f.rel]?.hand ?? 0;
      if (n > was) over.push(`${f.rel}: ${was} saved, ${n} written`);
    }
    expect(over).toEqual([]);
    expect(total).toBeLessThanOrEqual(saved.total.hand);
    expect(saved.total.hand + saved.total.kit).toBeLessThanOrEqual(1167);
  });

  it('every moved button names one of the three kinds, and none is in a game, a tool or a held page', () => {
    const wrong: string[] = []; let moved = 0;
    for (const f of files) {
      const n = kit(f.src);
      if (!n || f.rel === 'components/ui/fel/kit-button.tsx') continue;
      moved += n;
      if (buttonScope(f.rel) !== 'page') wrong.push(`${f.rel}: a game or a tool`);
      if (buttonHeld(f.rel)) wrong.push(`${f.rel}: held (${buttonHeld(f.rel)})`);
      if ((f.src.match(/<KitButton kit="(?:primary|secondary|quiet)"/g) ?? []).length !== n) wrong.push(`${f.rel}: a KitButton without one of the three kinds`);
      if ((f.src.match(/<\/KitButton>/g) ?? []).length !== n) wrong.push(`${f.rel}: open and close tags do not pair`);
      if (!f.src.includes("import { KitButton } from '@/components/ui/fel/kit-button';")) wrong.push(`${f.rel}: no import`);
      if (n !== (saved.files[f.rel]?.kit ?? 0)) wrong.push(`${f.rel}: ${saved.files[f.rel]?.kit ?? 0} saved as moved, ${n} written`);
    }
    expect(wrong).toEqual([]);
    expect(moved).toBe(saved.total.kit);
  });
});
