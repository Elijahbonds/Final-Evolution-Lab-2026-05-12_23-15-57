// Quality pass 16: the skill screen as a server render (no DOM in this runner), and its wiring read from source. It proves each state
// is in the markup, in words; how it looks on a screen is not claimed here.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ELEMENTS } from '@/lib/babylon/adventure/contracts';
import type { SkillBook } from '@/lib/babylon/adventure/skills/progress';
import { SKILL_TREES } from '@/lib/babylon/adventure/skills/trees';
import { SkillTreeEntry, SkillTreeScreen, skillEntryView, type SkillTreeScreenProps } from './skill-tree';

const noop = { onBuy: (_id: string) => undefined, onRefundAll: () => undefined, onClose: () => undefined };
const screen = (book: SkillBook, extra: Partial<SkillTreeScreenProps> = {}) =>
  renderToStaticMarkup(createElement(SkillTreeScreen, { book, partnerElement: 'fire', ...noop, ...extra }));
const statusOf = (html: string, id: string): string => new RegExp(`data-testid="skill-node-${id.replace('.', '\\.')}" data-status="(\\w+)"`).exec(html)?.[1] ?? '';
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const BOOK: SkillBook = { earned: 5, owned: ['fire.core1', 'fire.reach1'], open: ['fire', 'ice'] };

describe('the skill screen (advSkills.trees)', () => {
  it('has a tab for each of the 8 elements, one selected, and the partner tree opens first', () => {
    const html = screen(BOOK);
    for (const e of ELEMENTS) expect(html).toContain(`id="skill-el-${e}"`);
    expect((html.match(/role="tab"/g) ?? []).length).toBe(8);
    expect((html.match(/aria-selected="true"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/id="skill-el-fire"[^>]*aria-selected="true"/);
    expect(html).toContain('data-testid="skill-panel-fire"');
    expect(html).toContain('role="dialog"');
  });

  it('every node of the tree is a real button with its name, its cost and its state in words: owned, ready and locked', () => {
    const html = screen(BOOK);
    for (const n of SKILL_TREES.fire.nodes) {
      expect(html).toContain(`data-testid="skill-node-${n.id}"`);
      expect(html).toContain(n.name);
      // the accessible label carries the name, the cost, the state and what it does
      expect(html).toContain(`aria-label="${n.name}. `);
    }
    expect((html.match(/<button[^>]*data-testid="skill-node-/g) ?? []).length).toBe(SKILL_TREES.fire.nodes.length);
    expect(statusOf(html, 'fire.core1')).toBe('owned');
    expect(statusOf(html, 'fire.core2')).toBe('available');
    expect(statusOf(html, 'fire.guard1')).toBe('available');
    expect(statusOf(html, 'fire.crown')).toBe('locked');
    const t = text(html);
    for (const w of ['OWNED', 'READY', 'LOCKED', 'Step 1', 'Step 2', 'Step 3']) expect(t).toContain(w);
    expect(html).toMatch(/aria-label="Warm Up\. Cast skill\. Costs 1 point\. owned\. Your fire casts are 4% stronger\."/);
  });

  it('says the points left and where points come from', () => {
    const html = screen(BOOK);
    expect(html).toMatch(/data-testid="skill-points-left"[^>]*>3 points left</);
    expect(text(html)).toContain('You have earned 5 points from levels, chapters, restored bosses and your partner bond. 2 points spent.');
    expect(screen({ ...BOOK, earned: 3 })).toMatch(/data-testid="skill-points-left"[^>]*>1 point left</);
    expect(text(screen({ earned: 0, owned: [], open: ['fire'] }))).toContain('None spent yet.');
  });

  it('a ready node shows its description and the button that gets it; an owned one says so; a locked one says what it waits for', () => {
    const ready = screen(BOOK, { initialNodeId: 'fire.core2' });
    expect(ready).toContain('Your fire casts take 6% less time to charge.');
    expect(ready).toMatch(/data-testid="skill-buy"[^>]*>Get it for 2 points</);
    expect(ready).toMatch(/data-testid="skill-node-fire\.core2"[^>]*aria-pressed="true"/);
    const owned = screen(BOOK, { initialNodeId: 'fire.core1' });
    expect(owned).toContain('You have this skill.');
    expect(owned).not.toContain('data-testid="skill-buy"');
    const locked = screen(BOOK, { initialNodeId: 'fire.crown' });
    expect(locked).toContain('Get Heat Check and Easy Breath first.');
    expect(locked).not.toContain('data-testid="skill-buy"');
    const poor = screen({ ...BOOK, earned: 2 }, { initialNodeId: 'fire.guard1' });
    expect(text(poor)).toContain('You need 1 more point.');
    expect(screen(BOOK)).toContain('Tap a skill to read what it does.');
  });

  it('a closed tree can be read but not bought, and says how to open it', () => {
    const html = screen(BOOK, { initialElement: 'water', initialNodeId: 'water.core1' });
    expect(html).toMatch(/id="skill-el-water"[^>]*aria-selected="true"/);
    expect(text(html)).toContain('The Water tree is closed for now. Learn a water cast in the story, or travel with a water partner, to open it. You can still read it.');
    for (const n of SKILL_TREES.water.nodes) expect(statusOf(html, n.id)).toBe('locked');
    expect(html).toContain('Your water casts use 5% less energy.');
    expect(html).not.toContain('data-testid="skill-buy"');
    // an open tree that is not the partner element does not claim its guard skills work for you
    expect(text(screen(BOOK, { initialElement: 'ice' }))).toContain('Ice tree: 0 points spent here.');
    expect(text(screen(BOOK, { initialElement: 'ice' }))).not.toContain('partner element');
    expect(text(screen(BOOK))).toContain('This is your partner element');
  });

  it('give all points back: offered only when something is owned, and it asks first', () => {
    expect(screen({ earned: 5, owned: [], open: ['fire'] })).not.toContain('data-testid="skill-refund"');
    const html = screen(BOOK);
    expect(html).toMatch(/data-testid="skill-refund"[^>]*>Give all points back</);
    expect(html).not.toContain('skill-refund-confirm');
    const asking = screen(BOOK, { initialConfirm: true });
    expect(asking).toContain('role="alertdialog"');
    expect(text(asking)).toContain('Give back all 2 points? Every skill is put back and every point is yours to spend again. It costs nothing.');
    expect(asking).toMatch(/data-testid="skill-refund-yes"[^>]*>Yes, give them back</);
    expect(asking).toMatch(/data-testid="skill-refund-no"[^>]*>Keep my skills</);
    expect(html).toMatch(/data-testid="skill-close"[^>]*>Back to pause</);
  });

  it('the draft-names tag is on the screen: the node names are not the owner\'s yet', () => {
    expect(screen(BOOK)).toMatch(/data-testid="skill-draft"[^>]*>Draft names</);
  });

  it('kid-safe and plain: no violent word anywhere on the screen, in any tree', () => {
    const banned = /\b(kill\w*|blood\w*|gore|dead|death|die[sd]?|murder\w*|slay\w*|destroy\w*|weapon\w*|gun\w*|shoot\w*|stab\w*|wound\w*|hurt\w*|damage\w*|attack\w*|enem\w+)\b/i;
    for (const e of ELEMENTS) for (const n of SKILL_TREES[e].nodes) {
      const t = text(screen({ earned: 80, owned: [], open: [...ELEMENTS] }, { initialElement: e, initialNodeId: n.id }));
      expect(banned.test(t), `${n.id}: ${t}`).toBe(false);
    }
  });
});

describe('the pause screen entry', () => {
  it('shows nothing while the switch is off or no story is bound; the button, then the screen, when it is on', () => {
    expect(skillEntryView(false, { bound: true }, false)).toBe('none');
    expect(skillEntryView(false, { bound: true }, true)).toBe('none');
    expect(skillEntryView(true, { bound: false }, true)).toBe('none');
    expect(skillEntryView(true, { bound: true }, false)).toBe('button');
    expect(skillEntryView(true, { bound: true }, true)).toBe('screen');
    // as shipped (switch 0), and with it forced on but no story mounted, the entry renders no markup at all
    expect(renderToStaticMarkup(createElement(SkillTreeEntry))).toBe('');
    expect(renderToStaticMarkup(createElement(SkillTreeEntry, { forceOn: true, initialOpen: true }))).toBe('');
  });

  it('is mounted on the story pause screen, and the story mode binds and unbinds its save', () => {
    const stage = readFileSync('app/play/adventure/stage.tsx', 'utf8');
    const paused = stage.slice(stage.indexOf("phase === 'paused' && ("));
    expect(paused.slice(0, paused.indexOf('RESUME'))).toContain('<SkillTreeEntry />');
    expect((stage.match(/<SkillTreeEntry/g) ?? []).length).toBe(1);
    const mode = readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8');
    expect(mode).toMatch(/bindSkillStory\(\{ save: session\.save, progress: \(\) => session\.progressSave\(\), store: \(\) => storeStory\(S\), playerId: host\.playerId \}\)/);
    expect(mode).toMatch(/storyUi\.bind\(null\);\s*\n\s*bindSkillStory\(null\);/);
    // only the story binds: the Battle Royale and the yard never call it
    expect((mode.match(/bindSkillStory\(/g) ?? []).length).toBe(2);
    expect(readFileSync('lib/babylon/adventure/br/match.ts', 'utf8')).not.toContain('bindSkillStory');
  });

  it('every button on the screen has a handler (no dead buttons)', () => {
    const src = readFileSync('components/adventure/skill-tree.tsx', 'utf8');
    const buttons = src.match(/<button[\s\S]*?>/g) ?? [];
    expect(buttons.length).toBeGreaterThanOrEqual(6);
    for (const b of buttons) { expect(b).toContain('type="button"'); expect(b).toContain('onClick='); }
  });
});
