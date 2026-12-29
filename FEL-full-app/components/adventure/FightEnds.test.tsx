// Quality pass 30 (wave 8 loose end of pass 17; advWin.result, ships 0): how the fights ended, on the cards the Adventure
// already has. A server render: nothing here says how it looks on a phone.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { EMPTY_FIGHT_ENDS, fightEnds } from '@/lib/babylon/adventure/combat/fightEnds';
import { FightEnds, FightEndsView } from './FightEnds';
import { StoryEndCard } from './StoryEndCard';

const html = (el: ReturnType<typeof createElement>): string => renderToStaticMarkup(el);
const ENDING = {
  chapterId: 'ch01', chapterNumber: 1, chapterTitle: 'First Light', placeholder: false, recap: 'A recap.', xp: 120, level: 3,
  spells: [], unlocked: [], next: null, continued: { title: 'To be continued', text: '' }, draft: false,
};
const EXIT = { href: '/play', label: 'Back to Play' };
afterEach(() => fightEnds.reset());

describe('wave 8: how the fights ended, on a card', () => {
  it('an empty tally (always, with advWin.result at 0) draws nothing, alone and inside the chapter card', () => {
    expect(html(createElement(FightEndsView, { tally: EMPTY_FIGHT_ENDS }))).toBe('');
    expect(html(createElement(FightEnds))).toBe('');
    expect(html(createElement(StoryEndCard, { ending: ENDING, exit: EXIT, onExplore: () => {} }))).not.toContain('fight-ends');
  });

  it('a tally draws its heading and one row per end that happened, in plain words with the count', () => {
    const out = html(createElement(FightEndsView, { tally: { restored: 4, ringOut: 1, postureFinish: 0, restarts: 2 } }));
    expect(out).toContain('data-testid="fight-ends"');
    expect(out).toContain('HOW YOUR FIGHTS ENDED');
    expect(out).toMatch(/data-testid="fight-ends-restored"[^>]*><span>Restored<\/span><span[^>]*>4<\/span>/);
    expect(out).toMatch(/data-testid="fight-ends-ringOut"[^>]*><span>Out of the ring<\/span><span[^>]*>1<\/span>/);
    expect(out).not.toContain('fight-ends-postureFinish');
    expect(out).toMatch(/data-testid="fight-ends-restarts"[^>]*><span>You were pushed out of the ring and the round started again<\/span><span[^>]*>2<\/span>/);
    expect(out).not.toMatch(/<button|<a /);
  });

  it('the chapter card mounts it once, and the page tally it reads draws once a result has been counted', () => {
    // (a server render reads the server snapshot, which is empty by design: the tally lives in the browser)
    expect(readFileSync('components/adventure/StoryEndCard.tsx', 'utf8').split('<FightEnds />').length - 1).toBe(1);
    fightEnds.note({ id: 'foe', how: 'postureFinish', by: 'me', at: 1, to: 'win' }, { playerId: 'me', partnerId: null });
    const out = html(createElement(FightEndsView, { tally: fightEnds.getSnapshot() }));
    expect(out).toContain('data-testid="fight-ends"');
    expect(out).toMatch(/<span>Posture finish<\/span><span[^>]*>1<\/span>/);
  });

  it('the Battle Royale end screen takes it in one added line, and nothing else of that page changed for it', () => {
    const br = readFileSync('app/play/adventure-br/stage.tsx', 'utf8');
    expect(br.split('<FightEnds ').length - 1).toBe(1);
    expect(br).toMatch(/<FightEnds className="w-full max-w-xs" \/>\s*\{online \?\? <>\s*<p className="text-\[12px\] text-fel-white-50">Offline match/);
  });
});
