// Rebirth on the partner card (owner 2026-12-01: "Yes, build it"): a partner that does not qualify cannot be started over (the button is
// off and the card says what is missing); one that does needs two presses, and the second is behind a warning that says plainly the
// partner becomes a baby in the story too. Never automatic: nothing in the panel calls onConfirm but the confirm button.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RebirthPanel } from './RebirthPanel';
import type { RebirthView } from './rebirth';

const view = (ok: boolean, o: Partial<RebirthView> = {}): RebirthView => ({
  ok, count: 0, keepPct: 35,
  needs: [
    { id: 'stage', done: true, have: 2, need: 2 }, { id: 'days', done: ok, have: ok ? 14 : 9, need: 14 },
    { id: 'hearts', done: true, have: 5, need: 4 }, { id: 'mood', done: true, have: 80, need: 70 }, { id: 'care', done: ok, have: ok ? 6 : 3, need: 4 },
  ],
  ...o,
});
const html = (v: RebirthView, asking = false) => renderToStaticMarkup(createElement(RebirthPanel, { view: v, name: 'ZEPHYR', onConfirm: () => { throw new Error('never on render'); }, asking }));
const startBtn = (h: string) => h.match(/<button[^>]*data-testid="sanctuary-rebirth-start"[^>]*>/)?.[0] ?? '';

describe('the rebirth panel', () => {
  it('a partner that does not qualify: the button is off, and the card shows what is missing and how far along it is', () => {
    const h = html(view(false));
    expect(startBtn(h)).toContain('disabled=""');
    expect(h).toContain('9 of 14 days at its last stage');
    expect(h).toContain('Cared for on 3 of the last 14 days (4 needed)');
    expect(h).toMatch(/data-testid="sanctuary-rebirth-need-days" data-done="false"/);
    expect(h).not.toContain('sanctuary-rebirth-warning');
    expect(h).not.toContain('sanctuary-rebirth-confirm');
  });

  it('a partner that qualifies: the first press only opens the warning; the warning says it is a baby in the story too', () => {
    expect(startBtn(html(view(true)))).not.toContain('disabled=""');
    expect(html(view(true))).not.toContain('sanctuary-rebirth-confirm');
    const w = html(view(true), true);
    expect(w).toContain('role="alertdialog"');
    expect(w).toContain('This cannot be undone. ZEPHYR becomes a baby again, here and in the story.');
    expect(w).toContain('If ZEPHYR carries you or flies you in the story, it cannot until it grows up again.');
    expect(w).toContain('data-testid="sanctuary-rebirth-cancel"');
    expect(w).toContain('data-testid="sanctuary-rebirth-confirm"');
    // the warning never opens for a partner that does not qualify
    expect(html(view(false), true)).not.toContain('sanctuary-rebirth-warning');
  });

  it('says what is kept and how often it has started over', () => {
    expect(html(view(true))).toContain('35% of the');
    expect(html(view(true, { count: 2 }))).toContain('Started over 2 times.');
    expect(html(view(true))).not.toContain('sanctuary-rebirth-count');
  });

  it('only the confirm button calls onConfirm; every button is phone sized', () => {
    const src = readFileSync('lib/sanctuary/RebirthPanel.tsx', 'utf8');
    expect(src.match(/onConfirm\(\)/g)?.length).toBe(1);
    expect(src).toMatch(/data-testid="sanctuary-rebirth-confirm" onClick=\{\(\) => \{ setAsking\(false\); onConfirm\(\); \}\}/);
    const buttons = [...html(view(true)).matchAll(/<button[^>]*>/g), ...html(view(true), true).matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    expect(buttons.length).toBe(3);   // start; then cancel and confirm
    for (const b of buttons) expect(b).toContain('min-h-[44px]');
  });
});
