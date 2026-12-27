// VISUAL-PASS-3 (2026-12-26): the layout fixes from the third visual pass, held in place. Each was measured in a browser first
// (scripts/probes/visual-pass); what is pinned here is the rule that fixed it, so a later edit cannot quietly put the fault back.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { FirstCourt, SHORT_SIDEWAYS_QUERY } from '@/components/nexus-studio/first-court';
import { starterProject } from '@/components/nexus-studio/use-studio';
import { FIRST_COURT_TITLE, GUIDE_LIGHTS } from '@/lib/nexus-studio/firstCourt';
import { toolRail, walkthroughPlaces } from '@/components/closet/sideways';
import * as SAFE from '@/lib/ui/hudSafeZones';

const ROOT = join(__dirname, '../..');
const src = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const noop = (): void => {};
const g = globalThis as unknown as { window?: unknown };
const SHORT = '[@media(orientation:landscape)_and_(max-height:520px)]';

/** A window whose only fact is which media queries match. */
function fakeScreen(matching: (q: string) => boolean): void {
  g.window = { matchMedia: (q: string) => ({ matches: matching(q), addEventListener: noop, removeEventListener: noop }) };
}
afterEach(() => { g.window = undefined; });

describe('Nexus Studio on a phone held sideways: the first-court guide does not cover the 3D view', () => {
  const venue = starterProject().venues[0];
  const card = (): string => renderToStaticMarkup(createElement(FirstCourt, { venue, run: noop, onWatch: () => true, onFinish: noop, onSkip: noop }));

  it('the query is the repo\'s short sideways screen (a phone, never a tablet or a desktop)', () => {
    expect(SHORT_SIDEWAYS_QUERY).toBe('(orientation: landscape) and (max-height: 520px)');
  });

  it('on that screen the guide opens folded: a one-line chip that says the step, opens the card, and can be closed', () => {
    fakeScreen((q) => q === SHORT_SIDEWAYS_QUERY);
    const html = card();
    expect(html).toContain('data-guide-folded');
    expect(html).toContain('First court · 1 of 3');
    expect(html).toContain('data-testid="first-court-open"');
    expect(html).toContain('data-testid="first-court-skip"');
    expect(html).toContain(`aria-label="${FIRST_COURT_TITLE}"`);
    // folded, none of the card's choices are drawn over the view
    expect(html).not.toContain('Make it for me');
    for (const l of GUIDE_LIGHTS) expect(html).not.toContain(`guide-light-${l.mood}`);
    // both buttons are thumb-sized
    expect((html.match(/min-h-11|h-11 w-11/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('on every other screen it is the card exactly as before: no chip, no fold button, the same box', () => {
    for (const screen of [undefined, () => false] as const) {
      if (screen) fakeScreen(screen); else g.window = undefined;
      const html = card();
      expect(html).not.toContain('data-guide-folded');
      expect(html).not.toContain('first-court-fold');
      expect(html).toContain('Make it for me');
      expect(html).toContain('class="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border p-4 shadow-[0_12px_40px_rgba(0,0,0,0.55)] backdrop-blur-md md:mx-0 md:w-[24rem]"');
    }
  });

  it('opened on a sideways phone the card is a sheet inside the screen, and Watch folds it so the intro can be seen', () => {
    const f = src('components/nexus-studio/first-court.tsx');
    expect(f).toContain('max-h-[calc(100svh-1rem)] w-[min(24rem,calc(100vw-1rem))]');
    expect(f).toContain('data-testid="first-court-fold"');
    expect(f).toContain('if (short) setOpen(false);');
  });
});

describe('the Closet on a phone held sideways: the stage\'s buttons keep off the athlete', () => {
  it('off adds nothing (the stage exactly as before)', () => {
    expect(toolRail(false)).toEqual({ btn: '', label: '', tools: '' });
  });

  it('on: icon-only tools in a three-column grid with 6 px side padding, on a short sideways screen only', () => {
    const on = toolRail(true);
    expect(on.btn).toBe(`${SHORT}:[&>button]:px-1.5`);
    expect(on.label).toBe(`${SHORT}:hidden`);
    expect(on.tools).toBe(`${SHORT}:grid ${SHORT}:grid-cols-3`);
    // every class is behind the short-sideways query: nothing here can reach a desktop, a tablet or an upright phone
    for (const c of Object.values(on).flatMap((v) => v.split(' '))) expect(c.startsWith(`${SHORT}:`), c).toBe(true);
    // Tailwind only emits what it finds spelled whole in the source
    const s = src('components/closet/sideways.ts');
    for (const c of Object.values(on)) expect(s).toContain(`'${c}'`);
  });

  it('the rail is 146 px at most: three 44 px buttons and two 4 px gaps, plus the 6 px padding either side of a label', () => {
    // FULL / BUST / FACE at 12 px with 6 px side padding draw 46 px wide (measured); the icon tools are the 44 px minimum
    const widest = 3 * 46 + 2 * 4;
    expect(widest).toBeLessThanOrEqual(146);
    // the stage is 424 px wide at 844 x 390 (the editor takes 420), its 12 px padding, and the athlete ends 255 px in (measured)
    expect(424 - 12 - widest).toBeGreaterThan(255);
  });

  it('the Closet wires it on the same switch as the walkthrough card, to both button groups and all five tool names', () => {
    const c = src('components/closet-view.tsx');
    expect(c).toContain('const rail = toolRail(sideways);');
    expect(c).toContain('role="group" aria-label="Camera"');
    expect(c).toContain('`flex flex-wrap justify-end gap-1 ${rail.btn}`} role="group" aria-label="Camera">');   // the new builder's bar has its own places
    expect(c).toContain('max-md:grid max-md:grid-cols-2 ${rail.tools} ${rail.btn}');
    for (const name of ['Spin', 'Before', 'Pose', 'Photo', 'Code']) expect(c, name).toContain(`<span className={\`max-md:hidden \${rail.label}\`}>${name}</span>`);
    // the walkthrough's own places are untouched
    expect(walkthroughPlaces(true).stage).toBe(`${SHORT}:hidden`);
  });

  it('the history strip scrolls itself, never the page (it opened the Closet scrolled 83 px on a sideways phone)', () => {
    const h = src('components/closet/studio/history-strip.tsx');
    expect(h).not.toMatch(/\.scrollIntoView\??\.?\(/);
    expect(h).toContain('strip.scrollTo({ left:');
  });
});

describe('phone pages at 390 px: nothing in a header breaks in two', () => {
  it('/ladder: the title and the PRQ badge each keep to one line, and the badge drops under the title when both do not fit', () => {
    const l = src('components/ladder-view.tsx');
    expect(l).toContain('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1');
    expect(l).toContain('<h1 className="fel-heading whitespace-nowrap text-3xl font-bold">MASTERY LADDER</h1>');
    expect(l).toContain('flex items-center gap-2 whitespace-nowrap font-mono text-sm');
  });

  it('/learn: the chapter row\'s snap line is its own padding, so the first ring starts on the page margin and stays there', () => {
    const l = src('components/learn/learn-home.tsx');
    // 12 px of row padding + each ring's own 8 px = the page's 20 px margin (px-5); the snap line matches the padding
    expect(l).toContain('-mx-5 mt-3 flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 pb-2');
    expect(l).toContain('className="fel-press flex flex-col items-center rounded-[16px] p-2 text-center');
    expect(l).toContain('<li key={c.number} className="shrink-0 snap-start">');
  });

  it('/try: the bar is one row — the short mark on a phone, the full name from 640 px, and a pill that never wraps', () => {
    const t = src('components/games/guest-dunk-shell.tsx');
    expect((t.match(/<span className="text-\[#00E5FF\] fel-glow-cyan sm:hidden">FEL<\/span>/g) ?? []).length).toBe(2);
    expect((t.match(/<span className="hidden sm:inline"><span className="text-\[#00E5FF\] fel-glow-cyan">FINAL EVOLUTION<\/span> LAB<\/span>/g) ?? []).length).toBe(2);
    expect((t.match(/aria-label="Final Evolution Lab"/g) ?? []).length).toBe(2);   // the name is still said in full
    expect(t).toContain('ml-auto whitespace-nowrap rounded-md border border-[#00FF9D]/40');
    expect(t).toContain(' · NO ACCOUNT NEEDED</span>');
    // with RESULT or CLAIM also in the row, a phone's pill keeps to GUEST
    expect(t).toContain("!result && (!!resultHref || (gate === 'adult' && cards > 0)) ? 'hidden sm:inline' : undefined");
  });
});

// ── the upright touch deck's safe zone (ui.hudSafeZones) ────────────────────────────────────────────────────────────────────────
// The switch itself, its two selectors and its shipped value are held by tests/fel-quality-phase1 (unchanged). This holds the part
// the third visual pass added: the rows the selectors could not reach, and a scan so a NEW bottom row cannot slip under the deck.
describe('the upright deck\'s safe zone reaches the rows a host draws itself', () => {
  const HOSTS = readdirSync(join(ROOT, 'components/games')).filter((f) => f.endsWith('-babylon.tsx'));
  /** A full-width row anchored to the stage's bottom: where the upright deck stands. */
  const BOTTOM_ROW = /<(div|HudText)\b([^>]*?)className="(?:pointer-events-none )?absolute inset-x-0 bottom-[^"]*"/g;

  it('one marker, one rule: the same shift, by `translate`, only while an upright deck has published it', () => {
    expect(SAFE.HUD_SAFE_MARK).toBe('data-hud-deck-safe');
    expect(SAFE.HUD_SAFE_ROW).toEqual({ 'data-hud-deck-safe': '' });
    expect(SAFE.HUD_SAFE_MARKED_CSS).toBe('html[data-fel-deck-safe] [data-hud-deck-safe]{translate:0 calc(-1 * var(--fel-deck-shift, 0px))}');
    expect(SAFE.HUD_SAFE_MARKED_CSS).not.toContain('transform');
    // the deck draws both rules in the one style element the switch already gates
    expect(src('lib/babylon/ui/TouchOverlay.tsx')).toContain('{safeOn && <style data-hud-safe-css>{HUD_SAFE_CSS}{HUD_SAFE_MARKED_CSS}</style>}');
  });

  it('the rows measured under the thumbs carry it: the swing meters, football\'s chips, the three-point release column', () => {
    const timing = src('components/games/timing-babylon.tsx');
    expect((timing.match(/<div \{\.\.\.HUD_SAFE_ROW\} className="absolute inset-x-0 bottom-28 flex flex-col items-center gap-1">/g) ?? []).length).toBe(3);
    const football = src('components/games/football-babylon.tsx');
    expect(football).toContain('<div {...HUD_SAFE_ROW} className="absolute inset-x-0 bottom-36 flex justify-center gap-2">');
    expect(football).toContain('<div {...HUD_SAFE_ROW} className="absolute inset-x-0 bottom-28 flex justify-center">');
    expect(src('components/games/three-point-babylon.tsx')).toContain('<div {...HUD_SAFE_ROW} className="absolute inset-x-0 bottom-24 z-20 flex flex-col items-center gap-2');
  });

  // Rows of the same shape that this pass did NOT see under a control in play (each needs its own look before it is marked or
  // cleared). A row that is not here and not marked fails the scan below: sort a new one when it is written.
  const NOT_YET_SEEN: Record<string, string[]> = {
    'air-session-babylon.tsx': ['bottom-2 z-10 px-3 text-center'],          // the hint, at the stage's foot
    'board-babylon.tsx': ['bottom-[32%] flex justify-center'],               // the balance needle (a third of the way up)
    'carnival-babylon.tsx': ['bottom-36 flex justify-center'],               // the charge meter
    'karate-babylon.tsx': ['bottom-10 flex flex-col items-center gap-1 px-4'],   // the perk chips
    'three-point-babylon.tsx': ['bottom-[11rem] z-20 flex justify-center', 'bottom-10 z-[31] flex justify-center px-4'],   // the couch wait chip; the pause's options
    'timing-babylon.tsx': ['bottom-8 flex justify-center px-4'],             // dance's pause mixer (no deck while paused)
    'brainbrawl-babylon.tsx': ['bottom-1.5 flex flex-col items-center px-2 font-display sm:bottom-2 sm:px-3', 'bottom-3 flex justify-center px-3 font-display'],   // the quiz card and its how-to (the quiz draws its own pad)
  };

  it('every host that mounts the touch deck: each bottom row is marked, or named above as not yet seen', () => {
    const unsorted: string[] = [];
    let marked = 0;
    for (const f of HOSTS) {
      const text = src(`components/games/${f}`);
      if (!text.includes('<TouchOverlay')) continue;
      for (const m of text.matchAll(BOTTOM_ROW)) {
        const row = m[0];
        if (row.includes('{...HUD_SAFE_ROW}')) { marked++; continue; }
        if ((NOT_YET_SEEN[f] ?? []).some((k) => row.includes(`inset-x-0 ${k}`))) continue;
        unsorted.push(`${f}: ${row.slice(0, 120)}`);
      }
    }
    expect(unsorted).toEqual([]);
    expect(marked).toBe(6);   // tennis's three meters, football's two rows, the three-point column
  });

  it('the not-yet-seen list names only rows that exist (a stale name is deleted, not kept)', () => {
    for (const [f, keys] of Object.entries(NOT_YET_SEEN)) for (const k of keys) expect(src(`components/games/${f}`), `${f}: ${k}`).toContain(`inset-x-0 ${k}`);
  });
});

describe('3-Point on a phone held sideways: the release bar keeps out from under the controls', () => {
  it('the column stands on top of the shell\'s bottom row and the bar fits between the thumb clusters; every other screen keeps 6 rem and 520 px', () => {
    const t = src('components/games/three-point-babylon.tsx');
    expect(t).toContain(`absolute inset-x-0 bottom-24 z-20 flex flex-col items-center gap-2 ${SHORT}:bottom-10 ${SHORT}:[&_[data-hud-meter-bar]]:!w-[min(38vw,calc(100vw-530px))]`);
    expect(t).toContain('height="strip" width="min(520px, 70vw)" framed');   // the bar itself is not edited
    expect(src('components/games/tv-hud/meter.tsx')).toContain('data-hud-meter-bar');
    // 844 x 390: the d-pad ends 258 px in, the LOOK stick starts at 593 (measured); the bar is centred
    const w = Math.min(0.38 * 844, 844 - 530), left = (844 - w) / 2;
    expect(left).toBeGreaterThan(258); expect(left + w).toBeLessThan(593);
    // its foot: the frame's 12 px + 2.5 rem up, above the shell row's top at 342 (measured)
    expect(390 - 12 - 40).toBeLessThanOrEqual(342);
  });
});
