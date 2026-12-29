// ONE BACK CONTROL, ONE RULE (docs/QUALITY-PLAN.md Q20; switch ui.backOne, ships 0).
//   0  every page draws the way back it drew before: the old link is still in each file, word for word, and is what is drawn;
//   1  the 17 pages that drew their own draw the kit's control (BackLink / PageHeader `back`): an arrow and the name of the
//      room one level up, top-left above the title.
// The list is the migration list. A page-level "← Room" link written by hand in a file that is not on it fails the scan.
import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BackLink, PageHeader } from '@/components/ui/fel/title';
import { TabPage } from '@/components/shell/tab-page';
import { BACK_ONE, backOneOn, backSlot } from '@/lib/ui/pageFrame';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const ROOT = join(__dirname, '..', '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');

/** file → [the room it goes back to, the old link's words, kept for the switch at 0] */
const PAGES: Record<string, [string, string]> = {
  'app/train/readiness/page.tsx': ['Train', '← Train</Link>'],
  'app/train/progress/page.tsx': ['Train', '← Train</Link>'],
  'app/train/jumps/page.tsx': ['Train', '← Train</Link>'],
  'app/train/velocity/page.tsx': ['Train', '← Train</Link>'],
  'app/train/speed/page.tsx': ['Train', '← Train</Link>'],
  'app/train/combine/page.tsx': ['Train', '← Train</Link>'],
  'app/train/today-drill/page.tsx': ['Train', '<ArrowLeft aria-hidden className="h-4 w-4" /> Train'],
  'app/train/programs/[id]/page.tsx': ['All programs', '← All programs</Link>'],
  'app/play/drills/page.tsx': ['Train', '<ArrowLeft aria-hidden className="h-4 w-4" /> Train'],
  'app/play/drills/_components/drills-app.tsx': ['All drills', '<ArrowLeft aria-hidden className="h-4 w-4" /> All drills'],
  'app/profile/edit/page.tsx': ['Profile', '← Back to profile</Link>'],
  'app/profile/week/page.tsx': ['Profile', '← Back to profile</Link>'],
  'app/education/playbook/[chapter]/page.tsx': ['All chapters', '<ArrowLeft aria-hidden className="h-4 w-4" />}>All chapters</Chip>'],
  'app/venues/page.tsx': ['All modes', '<ArrowLeft className="h-4 w-4" /> All modes'],
  'app/coach/combine/page.tsx': ['Coach', '← Coach</Link>'],
  'components/create/guided-flow.tsx': ['Create', '← Create</Link>'],
  'components/coach-business/coach-profile-view.tsx': ['Find a coach', '← Find a coach</Link>'],
};

const on = (v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.backOne', v); };
afterEach(() => { setFeelOverride('ui.backOne', 0); setFeelUser(false); });

describe('ui.backOne ships 0, and 0 is every page as it was', () => {
  it('the switch is registered at 0 and reads 0', () => {
    expect(BACK_ONE).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.backOne')?.def).toBe(BACK_ONE);
    expect(backOneOn()).toBe(false);
  });

  it('off: backSlot hands the frame the old link, untouched, and no `back`', () => {
    const old = { the: 'old link' };
    const slot = backSlot({ href: '/train', label: 'Train' }, old);
    expect(slot).toEqual({ aside: old });
    expect((slot as { aside: unknown }).aside).toBe(old);
  });

  it('off: a frame given the old link draws it in the aside and no kit back control', () => {
    const oldLink = createElement('a', { href: '/train', className: 'old-pill' }, '← Train');
    const h = renderToStaticMarkup(createElement(TabPage, { eyebrow: 'Train', title: 'My progress', ...backSlot({ href: '/train', label: 'Train' }, oldLink), children: null }));
    expect(h).toContain('<a href="/train" class="old-pill">← Train</a>');
    expect(h).not.toContain('fel-press -ml-1');
  });

  it('every page on the list still holds its old link word for word, and chooses by the switch', () => {
    for (const [f, [, oldWords]] of Object.entries(PAGES)) {
      const s = read(f);
      expect(s, f).toContain(oldWords);
      expect(s, f).toMatch(/backSlot\(|backOneOn\(\)/);
      expect(s, f).toContain("from '@/lib/ui/pageFrame'");
    }
    expect(Object.keys(PAGES).length).toBe(17);
  });
});

describe('ui.backOne 1: one control, one rule', () => {
  it('on: backSlot hands the frame `back` and no aside', () => {
    on(1);
    expect(backSlot({ href: '/train', label: 'Train' }, 'old')).toEqual({ back: { href: '/train', label: 'Train' } });
  });

  it('on: the frame draws the kit control before the eyebrow and the title, and the old link is gone', () => {
    on(1);
    const oldLink = createElement('a', { href: '/train', className: 'old-pill' }, '← Train');
    const h = renderToStaticMarkup(createElement(TabPage, { eyebrow: 'Train', title: 'My progress', ...backSlot({ href: '/train', label: 'Train' }, oldLink), children: null }));
    expect(h).not.toContain('old-pill');
    const kit = renderToStaticMarkup(createElement(BackLink, { href: '/train', label: 'Train' }));
    expect(h).toContain(kit);
    expect(h.indexOf(kit)).toBeLessThan(h.indexOf('data-fel-title'));
  });

  it('the control is one thing: PageHeader`s back is BackLink, 44 px tall, and names the room after an arrow', () => {
    const kit = renderToStaticMarkup(createElement(BackLink, { href: '/profile', label: 'Profile' }));
    expect(renderToStaticMarkup(createElement(PageHeader, { title: 'Your week', back: { href: '/profile', label: 'Profile' } }))).toContain(kit);
    expect(kit).toContain('min-h-11');
    expect(kit).toContain('href="/profile"');
    expect(kit).toMatch(/<span aria-hidden="true" class="mr-1">←<\/span>Profile<\/a>$/);
  });

  it('the rule: the room named is one level up, and its name has no "Back to"', () => {
    for (const [f, [room]] of Object.entries(PAGES)) {
      expect(room, f).not.toMatch(/^back\b/i);
      expect(read(f), f).toMatch(new RegExp(`label[:=] ?["']${room}["']`));
    }
  });
});

describe('no new hand-made way back on a page', () => {
  /** a page-level back link written by hand: "← Room" as a link's words, or an arrow icon followed by a room's name */
  const handMade = (src: string): boolean => />← [A-Z]|<ArrowLeft[^>]*\/> [A-Z]/.test(src);
  function walk(dir: string, out: string[] = []): string[] {
    for (const e of readdirSync(dir)) {
      if (e === 'node_modules' || e === 'api' || e === 'dev') continue;
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p, out); else if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(relative(ROOT, p));
    }
    return out;
  }
  /** not pages' ways back: a step back inside a reader, and the older game hosts (in-game screens, phase 3 of the plan) */
  const NOT_A_PAGE_BACK = (f: string) => f === 'components/education/chapter-reader.tsx' || f.startsWith('components/games/');

  it('the scan sees one and passes the kit (controls)', () => {
    expect(handMade('<Link href="/train" className="x">← Train</Link>')).toBe(true);
    expect(handMade('<ArrowLeft aria-hidden className="h-4 w-4" /> Train')).toBe(true);
    expect(handMade('<BackLink href="/train" label="Train" />')).toBe(false);
  });

  it('every file with a hand-made way back is on the list (where the switch replaces it)', () => {
    const files = ['app', 'components'].flatMap((d) => walk(join(ROOT, d)));
    const raw = files.filter((f) => !NOT_A_PAGE_BACK(f) && handMade(read(f)));
    expect(raw.filter((f) => !(f in PAGES))).toEqual([]);
  });
});
