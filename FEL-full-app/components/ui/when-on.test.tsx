// whenOn (components/ui/when-on.tsx): with the switch at 0 the piece draws nothing and its file is never asked for.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { whenOn } from './when-on';

const ROOT = join(__dirname, '..', '..');

describe('whenOn', () => {
  it('draws nothing on the server and in the first paint, on or off, and asks for nothing', () => {
    let asked = 0;
    for (const on of [false, true]) {
      const Piece = whenOn<{ a: number }>(() => on, async () => { asked++; return () => createElement('p', null, 'here'); });
      expect(renderToStaticMarkup(createElement(Piece, { a: 1 }))).toBe('');
    }
    expect(asked).toBe(0);
  });
  it('the pieces that ship off are reached through it, never by a static import of the piece', () => {
    const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
    for (const [page, piece] of [
      ['app/train/page.tsx', /tournament-card'|reputation-card'/], ['components/games/game-shell.tsx', /\/run-feed'/],
      ['components/groups/group-screen.tsx', /\/crew-card'/], ['app/play/adventure/stage.tsx', /adventure\/skill-tree'/],
    ] as const) expect(read(page), page).not.toMatch(piece);
  });
});
