// lane/combat-hud: the shared fight bars, rendered — the fill, the trail, the mirror, the figure beside each bar, the boss's phase ticks.
import { describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BossBar, FightBar, FighterBars, bossPhaseTicks } from './combat-bars';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('combat bars', () => {
  it('a bar is a fill and a trail at the value, with the figure beside it', () => {
    const m = html(h(FightBar, { value: 64, max: 100, tone: 'you', figure: 64, label: 'HP' }));
    expect(m).toContain('data-fight-fill');
    expect(m).toContain('data-fight-trail');
    expect(m.match(/width:64%/g)?.length).toBe(2);
    expect(m).toContain('>64<');
    expect(m).toContain('>HP<');
  });
  it('clamps: over max is full, junk is empty', () => {
    expect(html(h(FightBar, { value: 150, max: 100, tone: 'you' }))).toContain('width:100%');
    expect(html(h(FightBar, { value: Number.NaN, max: 100, tone: 'you' }))).toContain('width:0%');
  });
  it('the rival side is mirrored: it drains toward its own corner', () => {
    const m = html(h(FighterBars, { side: 'foe', hp: 40, energy: 20, guard: 70 }));
    expect(m).toContain('data-fighter-bars="foe"');
    expect(m).toContain('right:0');
    expect(m).toContain('flex-row-reverse');
    expect(m).toContain('data-fight-bar="danger"');
    expect(m).toContain('data-fight-bar="them"');   // the guard
  });
  it('a side draws only the meters its mode has; a full energy lights up', () => {
    const plain = html(h(FighterBars, { side: 'you', hp: 100 }));
    expect(plain.match(/data-fight-bar=/g)?.length).toBe(1);
    const full = html(h(FighterBars, { side: 'you', hp: 100, energy: 100 }));
    expect(full).toContain('box-shadow');
    expect(full).toContain('a super is ready');
    const horde = html(h(FighterBars, { side: 'you', hp: null, energy: 40 }));   // the horde publishes no health
    expect(horde.match(/data-fight-bar=/g)?.length).toBe(1);
    expect(horde).toContain('data-fight-bar="power"');
  });
  it('the boss bar: a tick per phase threshold, the passed ones dimmed; nothing without a boss', () => {
    expect(bossPhaseTicks('0.66,0.33', 0.5)).toEqual([{ at: 0.66, dim: true }, { at: 0.33, dim: false }]);
    expect(bossPhaseTicks('1,0,x', 0.5)).toEqual([]);
    const m = html(h(BossBar, { name: 'Stonebanner', hp: 450, hpMax: 900, phases: '0.66,0.33', phase: 2 }));
    expect(m).toContain('data-boss-bar');
    expect(m).toContain('STONEBANNER · PHASE 2');
    expect(m.match(/data-fight-tick/g)?.length).toBe(2);
    expect(html(h(BossBar, { hp: 0, hpMax: 0 }))).toBe('');
  });
  it('no raw hex in the shared piece (the TV HUD palette only)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('components/games/combat-bars.tsx', 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
