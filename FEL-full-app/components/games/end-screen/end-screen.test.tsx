// END SCREEN — the card itself, rendered by React (to markup: this repo's vitest runs in node with no DOM, as
// endCardRefusal.test.tsx does). Reduced motion is the instant reveal, so the markup is the finished card: every beat the
// run earned, in order, and the honest states where nothing was earned. The live pieces (the timers, the pad) are pure
// and tested in reveal / nav; this file pins what the card SAYS.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

import { EndScreen, scoreFigures, exitHrefFor } from './end-screen';
import { memoryStore, applyRun, EMPTY_RECORDS } from './records';
import { SILENT_FX } from './fx';
import type { EndScreenProps } from './types';
import { getNodeById } from '@/lib/story-data';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { END_ACTIONS_MORE, endActionsMoreOn } from '@/lib/ui/inGameKit';
import { HUD_TAP_MIN_PX, hudButtonClass } from '../tv-hud';

const T = new Date(2026, 9, 6, 20, 0).getTime();
const noop = () => {};

function props(o: Partial<EndScreenProps> = {}): EndScreenProps {
  return {
    mode: 'threePoint', title: 'Downtown',
    run: { score: 21, won: true, duration: 60, opponentScore: 0, stats: {} },
    headline: 'BUCKETS', won: true, proofLine: '21 PTS DOWNTOWN · WON',
    arenaRefused: false, arenaVerdict: null,
    recap: { xp: 120, shards: 2, credits: 20, prqDelta: 0.6, prqAfter: 62, grade: { label: 'Elite', color: '#0ff' }, streakDays: 3, streakBonus: 15,
      season: { name: 'Season 1', gained: 300, tier: 1, into: 150, need: 518, hasPro: false, tierUps: [{ tier: 1, rewards: { free: [], pro: [] } }] },
      mastery: { mode: 'threePoint', tier: 'Silver', tierIndex: 2, ups: [{ tier: 'Silver' }] } },
    coins: { coins: 40, capped: false },
    storyNodeId: null, storyReward: null, storyRefused: null, mpResult: null, challengeResult: null, arenaResult: null, carnivalRun: null,
    share: { state: 'idle', url: null, onChallenge: noop, onProof: noop },
    onReplay: noop, onNavigate: noop,
    now: () => T, reducedMotion: true, fx: SILENT_FX, store: memoryStore(),
    ...o,
  };
}
const html = (o: Partial<EndScreenProps> = {}) => renderToStaticMarkup(createElement(EndScreen, props(o)));

// ui.endActionsMore (quality plan phase 3, Q18): the feel panel reads this device's storage, so a test that holds the switch needs a
// stand-in window (as tv-hud/kit.test.tsx and tests/fel-quality-phase1 use). `trayAt(0, …)` is the tray as it was.
const g = globalThis as unknown as { window?: unknown };
const savedWindow = g.window; const feelStore = new Map<string, string>();
afterEach(() => { resetFeelForTests(); feelStore.clear(); g.window = savedWindow; });
function trayAt<T>(value: 0 | 1, fn: () => T): T {
  if (!g.window) g.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, location: { search: '', pathname: '/play/threepoint', href: 'http://x/play/threepoint' }, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    localStorage: { getItem: (k: string) => feelStore.get(k) ?? null, setItem: (k: string, v: string) => { feelStore.set(k, v); }, removeItem: (k: string) => { feelStore.delete(k); } } };
  setFeelUser(true); setFeelSession(null);
  expect(setFeelOverride('ui.endActionsMore', value)).toBe(value);
  return fn();
}
/** The card's action tray (the footer), and every button tag in a piece of markup. */
const tray = (h: string) => h.slice(h.indexOf('<footer data-end-actions'), h.indexOf('</footer>'));
const buttons = (h: string) => [...h.matchAll(/<button\b[^>]*>/g)].map((b) => b[0]);
const order = (h: string, marks: string[]) => marks.map((m) => { const i = h.indexOf(m); expect(i, m).toBeGreaterThan(-1); return i; });

describe('a win, revealed (reduced motion: instant)', () => {
  const h = html();
  it('the headline is the shell\'s, the trophy gold, the score the run\'s', () => {
    expect(h).toContain('data-end-headline');
    expect(h).toContain('>BUCKETS</h2>');
    expect(h).toContain('data-end-trophy="gold"');
    expect(h).toContain('data-end-score="21"');
    expect(h).toContain('data-reveal="done"');
    expect(h).not.toContain('data-beat="waiting"');
  });
  it('every reward the run earned, in reveal order', () => {
    const at = order(h, ['data-recap="xp"', 'data-recap="coins"', 'data-recap="shards"', 'data-recap="credits"', 'data-recap="prq"', 'data-recap="season"', 'data-recap="mastery"', 'data-end-progress']);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(h).toContain('+120');
    expect(h).toContain('incl. +15 streak');
    expect(h).toContain('TIER UP! Tier 1');
    expect(h).toContain('MASTERY UP — Silver');
  });
  it('the callouts: a first run on this device, the server\'s streak', () => {
    expect(h).toContain('data-callout="first"');
    expect(h).toContain('DAY 3 STREAK');
    expect(h).toContain('368 season XP to Tier 2');
  });
  // HELD AT ui.endActionsMore 0 (2026-12-29): this pins the tray as it was, the share buttons on the card itself. The same
  // run on the shipped tray is 'the action tray: one main action…' below.
  it('What\'s next (the tray as it was, ui.endActionsMore 0): Play again focused, a teaser, All modes, the share buttons, the A / B hints', () => {
    const h = trayAt(0, () => html());
    expect(h).toMatch(/data-end-focus="primary" data-p7-primary-next="1" data-focused="true"[^>]*>.*Play again/);
    expect(h).toContain('data-end-focus="next"');
    expect(h).toContain('data-end-focus="modes"');
    expect(h).toContain('Challenge a friend');
    expect(h).toContain('Share proof · 21 PTS DOWNTOWN · WON');
    expect(h).toContain('Select');
  });
  it('no confetti under reduced motion', () => {
    expect(h).not.toContain('data-end-confetti');
  });
  it('keeps the non-reduced beat timing without Tailwind ambiguous arbitrary easing', () => {
    const animated = html({ reducedMotion: false });
    expect(animated).toContain('transition-timing-function:cubic-bezier(0.2,1.4,0.4,1)');
    expect(animated).not.toContain('ease-[cubic-bezier');
  });
  it('keeps the beat reveal curve out of Tailwind arbitrary classes', () => {
    const src = readFileSync('components/games/end-screen/end-screen.tsx', 'utf8');
    const forbiddenClass = 'ease-' + '[cubic-bezier(0.2,1.4,0.4,1)]';
    expect(src).not.toContain(forbiddenClass);
    expect(src).toContain("transitionTimingFunction: 'cubic-bezier(0.2,1.4,0.4,1)'");
  });
});

describe('a beaten personal best', () => {
  it('gold, with the old best — computed from this device\'s records before the run', () => {
    const store = memoryStore(applyRun(EMPTY_RECORDS, { mode: 'threePoint', score: 18, won: false, accepted: true, nowMs: T - 86_400_000 }).next);
    const h = html({ store });
    expect(h).toContain('data-callout="best"');
    expect(h).toContain('NEW PERSONAL BEST');
    expect(h).toContain('was 18');
  });
  it('a refused score never claims one (unpaid / NO PLAY / Arena refusal)', () => {
    const prev = applyRun(EMPTY_RECORDS, { mode: 'threePoint', score: 18, won: false, accepted: true, nowMs: T - 86_400_000 }).next;
    for (const o of [
      { recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, unpaid: 'SCORE_INVALID' } },
      { recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, noPlay: true } },
      { arenaRefused: true, staked: true, arenaResult: { settled: false, status: 'REFUSED', refused: { error: 'SCORE_ABOVE_CEILING', line: 'Too high.' } } },
    ] as Partial<EndScreenProps>[]) {
      expect(html({ ...o, store: memoryStore(prev) })).not.toContain('NEW PERSONAL BEST');
    }
  });
  it('a staked run waits for the Arena before it is judged a record', () => {
    const prev = applyRun(EMPTY_RECORDS, { mode: 'threePoint', score: 18, won: false, accepted: true, nowMs: T - 86_400_000 }).next;
    expect(html({ staked: true, arenaResult: null, store: memoryStore(prev) })).not.toContain('data-callout="best"');
  });
});

describe('honest states', () => {
  it('waiting on the server: the moment is up, the rewards say they are being tallied', () => {
    const h = html({ recap: null, coins: null });
    expect(h).toContain('data-recap="pending"');
    expect(h).toContain('Tallying rewards');
    expect(h).toContain('data-end-focus="primary"');   // Play again never waits on the server
  });
  it('NO PLAY: said, and no reward tile', () => {
    const h = html({ recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, noPlay: true } });
    expect(h).toContain('NO PLAY RECORDED');
    expect(h).not.toMatch(/data-recap="(xp|coins|shards|credits|prq)"/);
  });
  it('unpaid: the server\'s reason in plain words, and no tile even if numbers came back', () => {
    const h = html({ recap: { xp: 99, shards: 9, credits: 9, prqDelta: 1, prqAfter: 0, unpaid: 'AGENT' }, coins: { coins: 40, capped: false } });
    expect(h).toContain('data-recap="unpaid"');
    expect(h).not.toMatch(/data-recap="(xp|coins|shards|credits|prq)"/);
  });
  it('capped: the cap message, and the wallet coins marked as at the limit', () => {
    const h = html({ recap: { xp: 10, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, capMessage: 'Daily reward cap reached for this mode.' }, coins: { coins: 12, capped: true } });
    expect(h).toContain('data-recap="cap"');
    expect(h).toContain('Daily reward cap reached for this mode.');
    expect(h).toMatch(/data-recap="coins" data-capped="1"/);
    expect(h).toContain('limit reached');
    expect(h).not.toContain('data-recap="coins-limit"');   // coins were paid: the coins tile says the limit, no second tile
  });
  // test changed (IMPROVE 2026-10-06): the owner chose to show the limit — a cap that cut the coins to nothing was no tile
  // at all (ECONOMY-CAPS F-P1); it is now a "Coin limit reached today" tile. Still never a "+0".
  it('coins capped to nothing: a "Coin limit reached today" tile, never a "+0" (owner decision 2026-10-06)', () => {
    const h = html({ recap: { xp: 10, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0 }, coins: { coins: 0, capped: true } });
    expect(h).not.toContain('data-recap="coins"');
    expect(h).toMatch(/data-recap="coins-limit" data-capped="1"/);
    expect(h).toContain('Coin limit reached today');
    expect(h).not.toContain('+0');
  });
  it('no coins and no cap: no coin tile of either kind', () => {
    const h = html({ recap: { xp: 10, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0 }, coins: { coins: 0, capped: false } });
    expect(h).not.toMatch(/data-recap="coins(-limit)?"/);
  });
  it('an unpaid run shows no coin limit either (the cap is not why it paid nothing)', () => {
    const h = html({ recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, unpaid: 'PLAYTEST' }, coins: { coins: 0, capped: true } });
    expect(h).not.toContain('Coin limit reached today');
  });
  it('a refused Arena score claims nothing: dim trophy, no challenge mint, no proof share, the refusal in the server\'s words', () => {
    const h = html({
      headline: 'SCORE NOT ACCEPTED', won: false, proofLine: null, arenaRefused: true, staked: true,
      arenaResult: { settled: false, status: 'REFUSED', myScore: 21, refused: { error: 'SCORE_ABOVE_CEILING', line: 'Too high.' } },
    });
    expect(h).toContain('data-end-trophy="dim"');
    expect(h).toContain('SCORE NOT ACCEPTED');
    expect(h).not.toContain('Challenge a friend');
    expect(h).not.toContain('Share proof');
    expect(h).toContain('data-arena="refused"');
    expect(h).toContain('Score not accepted — Too high.');
  });
  // 2026-12-29: on the shipped tray the share buttons live under More, so "not on the card" must be asked with More OPEN and at 0.
  it('a refused Arena score offers no challenge and no proof share on either tray: at 0 none on the card, at 1 none under More (and no More at all)', () => {
    const refused: Partial<EndScreenProps> = {
      headline: 'SCORE NOT ACCEPTED', won: false, proofLine: null, arenaRefused: true, staked: true,
      arenaResult: { settled: false, status: 'REFUSED', myScore: 21, refused: { error: 'SCORE_ABOVE_CEILING', line: 'Too high.' } },
    };
    // the shipped tray first (no override yet). The control: an accepted run has both under More
    const accepted = html({ initialMoreOpen: true });
    expect(accepted).toContain('Challenge a friend'); expect(accepted).toContain('Share proof');
    const now = html({ ...refused, initialMoreOpen: true });
    expect(now).not.toContain('Challenge a friend'); expect(now).not.toContain('Share proof');
    expect(now).not.toContain('data-end-focus="more"');   // nothing to put under it: no More button, no sheet
    expect(now).not.toContain('data-end-more');
    // the tray as it was. The control: an accepted run has both on the card
    expect(trayAt(0, () => tray(html()))).toContain('Challenge a friend');
    const old = html(refused);
    expect(old).not.toContain('Challenge a friend'); expect(old).not.toContain('Share proof');
  });
  it('a refused story node says why where STORY NODE COMPLETE would be', () => {
    const h = html({ storyNodeId: 'golfGreen.r1', storyRefused: { error: 'Score below target', line: 'Score below target: you needed 4, you got 2.' } });
    expect(h).toContain('data-story="refused"');
    expect(h).toContain('STORY NODE NOT COMPLETE');
    expect(h).not.toContain('STORY NODE COMPLETE<');
  });
  it('a completed story node: its LC and badge, and Next is the next node on the rail', () => {
    const node = getNodeById('golfGreen.r1')!;
    const h = html({ storyNodeId: node.id, storyReward: { rewardLC: 75, badge: { name: 'Green Keeper' } } });
    expect(h).toContain('STORY NODE COMPLETE');
    expect(h).toContain('+75 LC');
    expect(h).toContain('Green Keeper');
    expect(h).toContain('data-next-kind="story-node"');
    expect(h).toContain('Archive map');   // LANG-PASS L3: the /story button names the archive it opens (was "Story map")
  });
});

describe('the playlist and the slots', () => {
  it('a carnival stop: the primary is the next stop (no replay of a relay stop)', () => {
    const h = html({ carnivalRun: { lineup: ['carnival', 'soccer'], index: 1, results: [] } as never });
    expect(h).toMatch(/data-end-focus="primary"[^>]*>.*Next: /);
    expect(h).not.toContain('Play again');
    expect(h).toContain('CARNIVAL NIGHT — STOP 1 OF 2');
  });
  // HELD AT ui.endActionsMore 0 (2026-12-29): the action ROW is the old tray's. On the shipped tray a lane's button is under More:
  // 'extraActions are under More…' below.
  it('extraActions join the action row as focusable buttons (the tray as it was, ui.endActionsMore 0); sideCards render under the rewards', () => {
    const h = trayAt(0, () => html({
      extraActions: [{ id: 'rematch', label: 'Rematch a friend', onSelect: noop }],
      sideCards: createElement('div', { 'data-end-focus': 'learn' }, 'Learn while you wait'),
    }));
    expect(tray(h)).toContain('data-end-focus="x-rematch"');
    expect(h).toContain('Rematch a friend');
    expect(h).toContain('data-end-slot="side-cards"');
    expect(h).toContain('Learn while you wait');
  });
  it('extraActions are under More on the shipped tray, focusable there; sideCards still render under the rewards', () => {
    const extra: Partial<EndScreenProps> = {
      extraActions: [{ id: 'rematch', label: 'Rematch a friend', onSelect: noop }],
      sideCards: createElement('div', { 'data-end-focus': 'learn' }, 'Learn while you wait'),
    };
    const shut = html(extra);
    expect(shut).not.toContain('Rematch a friend');
    expect(shut).toContain('data-end-focus="more"');
    expect(shut).toContain('data-end-slot="side-cards"');
    expect(shut).toContain('Learn while you wait');
    const open = html({ ...extra, initialMoreOpen: true });
    const sheet = open.slice(open.indexOf('data-end-more-layer'));
    expect(sheet).toMatch(/<button[^>]*data-end-focus="x-rematch"[^>]*>Rematch a friend<\/button>/);
    expect(tray(open)).not.toContain('x-rematch');
  });
});

describe('the helpers the card reads', () => {
  it('score figures: the Arena\'s settled pair when staked, the mode\'s own otherwise, no "vs 0"', () => {
    expect(scoreFigures({ run: { score: 21, won: true, duration: 1, opponentScore: 18 }, arenaVerdict: null, arenaResult: null })).toEqual({ mine: 21, vs: 18, vsLabel: null });
    expect(scoreFigures({ run: { score: 21, won: true, duration: 1, opponentScore: 0 }, arenaVerdict: null, arenaResult: null }).vs).toBeNull();
    expect(scoreFigures({ run: { score: 21.4, won: true, duration: 1 }, arenaVerdict: 'WON', arenaResult: { settled: true, status: 'SETTLED', myScore: 21, oppScore: 19 } })).toEqual({ mine: 21, vs: 19, vsLabel: 'house rival' });
  });
  it('B goes to the shelf, or the story map from a story run', () => {
    expect(exitHrefFor(null)).toBe('/play');
    expect(exitHrefFor('golfGreen.r1')).toBe('/story');
    // coast-d (2026-11-18): a game opened from a coast sports spot goes back to it; Venice's return wins if both were set
    expect(exitHrefFor(null, null, '/play/coast?spot=volley.net')).toBe('/play/coast?spot=volley.net');
    expect(exitHrefFor(null, '/play/venice?spot=court.ones', '/play/coast?spot=volley.net')).toBe('/play/venice?spot=court.ones');
  });
});

// ── IMPROVE (2026-10-06, owner decisions): the player level, today's goals, the account's best ──

const goalsFixture = {
  day: '2026-10-06', resetsAt: '2026-10-07T00:00:00.000Z', completedNow: ['runs-3'],
  items: [
    { id: 'winRow-2', kind: 'winRow' as const, target: 2, text: 'Win 2 in a row', progress: 1, done: false },
    { id: 'wins-2', kind: 'wins' as const, target: 2, text: 'Win 2 games', progress: 0, done: false },
    { id: 'runs-3', kind: 'runs' as const, target: 3, text: 'Finish 3 runs', progress: 3, done: true },
  ],
};
const paidRecap = props().recap!;

describe('the player level bar', () => {
  it('a run that crosses a level: LEVEL UP with the new level, after the XP tile and before the season', () => {
    // level 10 starts at 13,500 XP: 13,460 + 120 crosses it
    const h = html({ recap: { ...paidRecap, profileXp: 13_580 } });
    expect(h).toContain('data-recap="level" data-level="10" data-level-ups="1"');
    expect(h).toContain('LEVEL UP! Level 10');
    const at = order(h, ['data-recap="xp"', 'data-recap="level"', 'data-recap="season"']);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('a run inside a level: the bar and the XP to the next level, no LEVEL UP', () => {
    const h = html({ recap: { ...paidRecap, profileXp: 13_700 } });
    expect(h).toContain('data-recap="level" data-level="10" data-level-ups="0"');
    expect(h).not.toContain('LEVEL UP');
    expect(h).toContain('XP to level 11');
  });
  it('no account XP in the answer, or an unpaid run: no level bar', () => {
    expect(html()).not.toContain('data-recap="level"');
    expect(html({ recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, unpaid: 'AGENT', profileXp: 900 } })).not.toContain('data-recap="level"');
  });
  it('the season keeps its TIER UP beside the LEVEL UP', () => {
    const h = html({ recap: { ...paidRecap, profileXp: 13_580 } });
    expect(h).toContain('TIER UP! Tier 1');
    expect(h).toContain('LEVEL UP! Level 10');
  });
});

describe('today\'s goals', () => {
  it('the three goals with their progress; the one this run completed is called out with its season XP', () => {
    const h = html({ recap: { ...paidRecap, goals: goalsFixture } });
    expect(h).toContain('data-end-goals');
    expect(h).toContain('1/3 done');
    expect(h).toContain('data-goal="runs-3" data-goal-state="just-done"');
    expect(h).toContain('GOAL COMPLETE · +100 season XP');
    expect(h).toContain('data-goal="wins-2" data-goal-state="open"');
    expect(h).toContain('2 more wins to go');
    expect(h).toContain('1 more win in a row to go');
    const at = order(h, ['data-recap="season"', 'data-end-goals', 'data-end-progress']);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('no goals in the answer (no active season, an unpaid run): no goals card', () => {
    expect(html()).not.toContain('data-end-goals');
    expect(html({ recap: { xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, unpaid: 'AGENT', goals: goalsFixture } })).not.toContain('data-end-goals');
  });
});

describe('the account\'s best (verified adults)', () => {
  it('a paid run with a session id waits for the account\'s best before it judges a record (no callouts on a guess)', () => {
    const fetchAccountBest = vi.fn(() => new Promise<never>(() => {}));
    const h = html({ recap: { ...paidRecap, sessionId: 'sess1' }, fetchAccountBest });
    expect(h).toContain('data-recap="pending"');
    expect(h).not.toContain('data-callout="first"');
  });
  it('no session id (a refused, unpaid or old answer): the device records at once, as before', () => {
    const fetchAccountBest = vi.fn(() => new Promise<never>(() => {}));
    const h = html({ fetchAccountBest });
    expect(h).toContain('data-callout="first"');
    expect(fetchAccountBest).not.toHaveBeenCalled();
  });
});

// ── Q18, the action tray (owner, decision card 2026-12-29: "One main action, two others, rest under "More"") ──

describe('ui.endActionsMore: the switch', () => {
  it('a 0/1 switch at the end of the catalogue, shipped 1, its constant in lib/ui/inGameKit.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('ui.endActionsMore')!;
    expect(k).toBeDefined();
    expect(END_ACTIONS_MORE).toBe(1);
    expect(endActionsMoreOn()).toBe(true);
    expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]);
    expect(k.source).toBe('lib/ui/inGameKit.ts END_ACTIONS_MORE');
    expect(k.group).toBe('In-game screens');
    // added at the END of the file: after the last row that was there (perf.ladderHoldBackoff)
    const ids = FEEL_KNOBS.map((x) => x.id);
    expect(ids.indexOf('ui.endActionsMore')).toBeGreaterThan(ids.indexOf('perf.ladderHoldBackoff'));
    expect(trayAt(0, () => endActionsMoreOn())).toBe(false);
  });
});

describe('the action tray: one main action, two others, the rest under More (shipped)', () => {
  const h = html();
  const t = tray(h);
  it('one main action: Play again, the kit\'s primary button, focused, with the A badge', () => {
    expect(t).toContain('data-end-tray="more"');
    const main = buttons(t)[0];
    expect(main).toContain('data-hud-button="primary"');
    expect(main).toContain('data-end-focus="primary" data-p7-primary-next="1" data-focused="true"');
    expect(t).toMatch(/data-end-focus="primary" data-p7-primary-next="1" data-focused="true"[^>]*>.*Play again/);
    expect((t.match(/data-hud-button="(?:primary|gold)"/g) ?? []).length).toBe(1);   // ONE main action
  });
  it('then the Next teaser, then exactly All modes, Home and More, in that order, and the A / B hints', () => {
    const ids = [...t.matchAll(/data-end-focus="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(['primary', 'next', 'modes', 'home', 'more']);
    expect(t).toMatch(/data-hud-button="secondary"[^>]*data-end-focus="modes"[^>]*>.*All modes/);
    expect(t).toMatch(/data-hud-button="secondary"[^>]*data-end-focus="home"[^>]*>.*Home/);
    expect(t).toMatch(/data-hud-button="quiet"[^>]*data-end-focus="more"[^>]*aria-haspopup="dialog" aria-expanded="false"[^>]*>.*More/);
    expect(t).toContain('Select');
    expect(t).toContain('Back');
  });
  it('the rest is not on the card until More is opened', () => {
    expect(h).not.toContain('Challenge a friend');
    expect(h).not.toContain('Share proof');
    expect(h).not.toContain('data-end-more');
    expect(h).not.toContain('data-hud-sheet');
  });
  it('More open: the kit\'s sheet, titled More under the game\'s name, holding Challenge a friend, Share proof and Close, in order', () => {
    const o = html({ initialMoreOpen: true });
    const sheet = o.slice(o.indexOf('data-end-more-layer'));
    expect(sheet).toContain('data-hud-sheet=""');
    expect(sheet).toContain('data-end-more="true"');
    expect(sheet).toMatch(/role="dialog" aria-modal="true" aria-label="More: Downtown"/);
    expect(sheet).toMatch(/data-hud-sheet-eyebrow[^>]*>Downtown</);
    expect(sheet).toMatch(/data-hud-sheet-title[^>]*>More</);
    expect([...sheet.matchAll(/data-end-focus="([^"]+)"/g)].map((m) => m[1])).toEqual(['challenge', 'proof', 'more-close']);
    expect(sheet).toContain('Challenge a friend');
    expect(sheet).toContain('Share proof · 21 PTS DOWNTOWN · WON');
    expect(sheet).toMatch(/data-hud-button="quiet"[^>]*data-end-focus="more-close"[^>]*>.*Close/);
    expect(tray(o)).toContain('aria-expanded="true"');
    // the sheet is outside the card's own dialog, over the whole screen
    expect(o.indexOf('data-end-more-layer')).toBeGreaterThan(o.indexOf('</section>'));
  });
  it('a share in flight says so under More, and the minted link is its footer', () => {
    const minting = html({ initialMoreOpen: true, share: { state: 'minting', url: null, onChallenge: noop, onProof: noop } });
    expect(minting).toMatch(/<button[^>]*disabled=""[^>]*data-end-focus="challenge"|<button[^>]*data-end-focus="challenge"[^>]*disabled=""/);
    expect(minting).toContain('Saving…');
    const copied = html({ initialMoreOpen: true, share: { state: 'copied', url: 'https://fel.example/c/abc', onChallenge: noop, onProof: noop } });
    expect(copied).toContain('Challenge link copied');
    expect(copied.slice(copied.indexOf('data-end-more-layer'))).toMatch(/data-hud-sheet-footer[^>]*>.*https:\/\/fel\.example\/c\/abc/);
  });
  it('every button of the tray and of the sheet is a kit button at least 48 px tall, in the focus grid, with the pad\'s ring', () => {
    const o = html({ initialMoreOpen: true, extraActions: [{ id: 'rematch', label: 'Rematch a friend', onSelect: noop }] });
    const all = [...buttons(tray(o)).filter((b) => !b.includes('data-end-focus="next"')), ...buttons(o.slice(o.indexOf('data-end-more-layer')))];
    expect(all).toHaveLength(8);   // primary, modes, home, more + challenge, proof, rematch, close
    for (const b of all) {
      expect(b).toContain('data-hud-button=');
      expect(b).toMatch(/data-end-focus="[^"]+"/);
      expect(b).toMatch(/data-focused="(?:true|false)"/);
      const cls = /class="([^"]*)"/.exec(b)![1];
      const floor = /min-h-\[max\((\d+)px,/.exec(cls);
      expect(floor, cls).not.toBeNull();
      expect(Number(floor![1])).toBe(HUD_TAP_MIN_PX);
      expect(Number(floor![1])).toBeGreaterThanOrEqual(44);
      expect(cls).toContain('data-[focused=true]:ring-4');
      expect(cls).toContain('min-w-12');
    }
    // the control: the old tray's secondary pill has no height floor at all (0.55em of padding round 13.5 px words on a phone)
    const old = trayAt(0, () => tray(html()));
    expect(buttons(old).find((b) => b.includes('data-end-focus="modes"'))).not.toMatch(/min-h-/);
  });
  it('a Game Night stop: the one main action is the next stop, in gold; Play again is not offered', () => {
    const c = tray(html({ carnivalRun: { lineup: ['carnival', 'soccer'], index: 1, results: [] } as never }));
    expect(buttons(c)[0]).toContain('data-hud-button="gold"');
    expect(c).toMatch(/data-end-focus="primary"[^>]*>.*Next: /);
    expect(c).not.toContain('Play again');
    expect(hudButtonClass('gold')).toContain('bg-fel-gold');
  });
  it('a phone held sideways: the tray is one row (the main action, the teaser on one line, the three others)', () => {
    const short = '[@media(orientation:landscape)_and_(max-height:520px)]';
    expect(t).toContain(`data-end-tray="more" class="flex flex-col gap-2 ${short}:flex-row ${short}:items-stretch"`);
    expect(t).toMatch(new RegExp(`data-end-focus="next"[\\s\\S]*?${short.replace(/[[\]()]/g, '\\$&')}:truncate[^>]*>Next · `));
    // the tray as it was keeps the teaser's reason on as many lines as it needs
    expect(trayAt(0, () => tray(html()))).not.toContain(':truncate" style');
  });
  it('a story run: the second of the two others is Archive map', () => {
    const st = tray(html({ storyNodeId: 'golfGreen.r1' }));
    expect(st).toMatch(/data-end-focus="home"[^>]*>.*Archive map/);
    expect(st).not.toContain('>Home<');
  });
});

describe('ui.endActionsMore 0: the tray exactly as it was', () => {
  it('no kit button, no More, no sheet: the old pills, class for class', () => {
    // the clear result card (ui.p7ClearResultsEmpty, on since 2026-12-30) marks the main button: off here, for the pills class for class
    const h = trayAt(0, () => { setFeelOverride('ui.p7ClearResultsEmpty', 0); return html({ initialMoreOpen: true }); });
    const t = tray(h);
    expect(t).not.toContain('data-hud-button');
    expect(t).not.toContain('data-end-tray');
    expect(h).not.toContain('data-end-focus="more"');
    expect(h).not.toContain('data-end-more');
    expect(h).not.toContain('data-hud-sheet');
    const pill = 'fel-heading fel-press flex items-center justify-center gap-[0.4em] rounded-full font-bold outline-none transition-[transform,box-shadow,background-color] duration-150 data-[focused=true]:scale-[1.04] data-[focused=true]:ring-4 data-[focused=true]:ring-offset-2 data-[focused=true]:ring-offset-black disabled:opacity-60';
    expect(t).toContain(`<button type="button" data-end-focus="primary" data-focused="true" class="${pill} min-h-[2.6em] shrink-0 px-[1.4em] text-[1.15em] md:min-w-[11em] [@media(max-height:500px)]:min-h-[2.1em] bg-[#00E5FF] text-black shadow-[0_0_30px_rgba(0,229,255,0.45)] data-[focused=true]:ring-white">`);
    expect(t).toContain(`<button type="button" data-end-focus="modes" data-focused="false" class="${pill} border border-white/20 bg-white/[0.04] px-[0.9em] py-[0.55em] text-[0.9em] text-white/85 data-[focused=true]:ring-[#00E5FF]">`);
    expect(t).toContain(`<button type="button" data-end-focus="challenge" data-focused="false" class="${pill} border border-[#A855F7]/60 bg-[#A855F7]/10 px-[0.9em] py-[0.55em] text-[0.9em] text-[#C99BFF] data-[focused=true]:ring-[#A855F7]">`);
    expect([...t.matchAll(/data-end-focus="([^"]+)"/g)].map((m) => m[1])).toEqual(['primary', 'next', 'modes', 'home', 'challenge', 'proof']);
    expect(t).toContain('<div class="mt-[0.6em] flex flex-wrap items-center gap-[0.5em]">');
  });
});
