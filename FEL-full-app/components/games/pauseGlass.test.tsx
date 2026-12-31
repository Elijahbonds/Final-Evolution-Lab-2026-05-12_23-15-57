// lane/pause-glass: the owner's smoked glass on the paused card, never in the four locked modes, and nothing but the look.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { IN_GAME_KIT_MODES } from '@/lib/ui/inGameKit';
import { PauseSheet } from './pause-sheet';
import { PausedLayer } from './paused-layer';

const ATTR = 'data-fel-v2-pause-glass';
const LOCKED = ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3', 'physics_arena_3pt'];
const sheet = (modeId: string): string => renderToStaticMarkup(h(PauseSheet, { onResume: () => {}, kit: { modeId, title: 'T', accent: '#fff' } }));
const layer = (modeId?: string): string => renderToStaticMarkup(h(PausedLayer, { onResume: () => {}, modeId }));

afterEach(() => resetFeelForTests());

describe('the smoked glass on the pause', () => {
  it('is on the kit\'s sheet in every kit mode but the locked ones, and on the tap-to-resume layer', () => {
    for (const m of IN_GAME_KIT_MODES) expect(sheet(m).includes(ATTR), m).toBe(!LOCKED.includes(m));
    for (const m of ['karate_vs', 'duel', 'golf', 'tennis']) expect(layer(m), m).toContain(ATTR);
  });
  it('is not in a locked mode, nor on a layer with no mode', () => {
    for (const m of LOCKED) { expect(sheet(m), m).not.toContain(ATTR); expect(layer(m), m).not.toContain(ATTR); }
    expect(layer()).not.toContain(ATTR);
  });
  it('the switch off, the markup is what it was; on, one attribute more and nothing else', () => {
    const on = [sheet('onevone'), layer('golf')];
    setFeelUser(true); setFeelSession(null); setFeelOverride('ui.v2MenuGlass', 0);
    const off = [sheet('onevone'), layer('golf')];
    off.forEach((o, i) => { expect(o).not.toContain(ATTR); expect(on[i].replace(` ${ATTR}="1"`, '')).toBe(o); });
  });
  it('the rules set a material only: no size, place, type or motion', () => {
    const css = readFileSync(path.join(process.cwd(), 'app/styles/visual-v2-glass.css'), 'utf8');
    const part = css.slice(css.indexOf('/* lane/pause-glass'), css.indexOf('/* Unified HUD Type'));
    const props = [...part.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/[{;]\s*([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(props.length).toBeGreaterThan(5);
    for (const p of props) expect(['--v2-pause-face', 'background', 'background-image', 'border-color', 'box-shadow', '-webkit-backdrop-filter', 'backdrop-filter'], p).toContain(p);
  });
});
