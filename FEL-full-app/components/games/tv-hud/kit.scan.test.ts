// THE IN-GAME KIT GUARD (docs/QUALITY-PLAN.md phase 3, 2026-12-26). A host that is ON the kit draws its score bar with HudTopBar and
// leaves the pause, the countdown and the end card to the shared screens: it hand-rolls none of them again. A host that is not on it yet
// is on a list that ONLY SHRINKS: a host leaves the list by moving onto the kit, never by being forgotten, and a new host cannot join it.
//
// Each rule's reader is first run against a known-bad and a known-good sample (CLAUDE.md: verify a probe against a control).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { IN_GAME_KIT_MODES } from '@/lib/ui/inGameKit';

const GAMES = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(GAMES, f), 'utf8');
/** Comments out: a rule reads the code, not the notes about what the code used to be. */
const code = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** The hosts on the kit, and the mode each binds its splash with. */
export const ON_KIT: Record<string, string | string[]> = {
  'basketball-babylon.tsx': 'onevone',
  'three-v-three-babylon.tsx': 'threevthree',
  'three-point-babylon.tsx': 'threepoint',
  'dunk-babylon.tsx': 'dunk',
  // 2026-12-27: each moved up from BAR_ON_KIT after its kit pause was pictured in real play (quality-p3/sheets/more-*.jpg)
  'dunkduel-babylon.tsx': 'dunkduel',
  'football-babylon.tsx': 'football',
  'velocity-kart-babylon.tsx': 'velocitykart',
  'aero-aces-babylon.tsx': 'aeroaces',
  'board-babylon.tsx': ['skateboard', 'snowboard_slalom', 'surf'],   // one host, three modes (makeBoardHost's modeKey)
  'carnival-babylon.tsx': 'carnival',
  // 2026-12-29: two more, each after the reason it was held back was fixed and its kit pause pictured in real play
  // (quality-p4/sheets/1-pause-*.jpg)
  'freerun-babylon.tsx': 'freerun',
  'who-scene-it-babylon.tsx': 'who_scene_it',
};
/** Hosts that hand BootSplash a mode id that is not a string in the file (the board host's modeKey). */
const SPLASH_BY_PROP: Record<string, RegExp> = {
  'board-babylon.tsx': /<BootSplash\s+modeId=\{modeKey\}/,
  // Spot the Scene has no BootSplash (it draws its own READY card): it hands the shared pause sheet its mode itself
  'who-scene-it-babylon.tsx': /<PauseSheet onResume=\{tapStart\} kit=\{\{ modeId: 'who_scene_it', title: 'SPOT THE SCENE'/,
};
/** THE ONE HOST WITH NO BootSplash (Spot the Scene, 2026-12-29). Nothing draws the shared pause for it, so it draws the SHARED pieces
 *  itself: the kit's PauseSheet with the switch on, the tap-to-resume PausedLayer with it off (pausedLayer.scan.test.ts holds that
 *  line). Exactly these, and nothing hand-made: no headline, countdown or end frame of its own. A new host cannot join this list
 *  (the test below holds it to this one file). */
const SHARED_SCREENS_BY_HOST: Record<string, string[]> = { 'who-scene-it-babylon.tsx': ['<PauseSheet', '<PausedLayer'] };

/** BAR ONLY: the score bar is the kit's HudTopBar (the same row, class for class); the pause and countdown are still the older shared
 *  layer. Spot the Scene and the free run were here until 2026-12-29 and are on the kit now. Below: the karate run, which stays (its pause is
 *  the owner's "exactly as it is", 2026-12-29), the timing games, the sprint, Big Air, Brain Brawl and the Duel. A host moves UP to ON_KIT with pictures. */
export const BAR_ON_KIT = [
  // (the free run and Spot the Scene moved up to ON_KIT on 2026-12-29)
  'karate-babylon.tsx',   // stays: "Leave Karate Endless exactly as it is; don't touch it" (owner, 2026-12-29)
  // 2026-12-29 (owner: "Same arrangement as the other 13 modes"): the last five hand-written bars, behind ui.scoreBarsOne. Each keeps
  // its old row for the switch at 0: Big Air's and the sprint's column in the host (a column is not a bar), the other three's row
  // in components/games/score-bars-before.tsx (held class for class by tests/quality/score-bars-one.test.tsx)
  'air-session-babylon.tsx', 'brainbrawl-babylon.tsx', 'duel-babylon.tsx', 'sprint-babylon.tsx', 'timing-babylon.tsx',
];

/** NOT YET on the kit (17 on the morning of 2026-12-26, 8 that evening). This list only shrinks: a host leaves it when its score bar
 *  is a HudTopBar. Why each is still here: air-session and sprint anchor a column at the top-left, brainbrawl's row changes padding at
 *  the sm breakpoint, timing's is in px for the console zoom, duel's is a bare box, and the three fighters draw the combat band. */
export const NOT_YET = ['karate-vs-babylon.tsx', 'mixedcombat-babylon.tsx', 'showdown-babylon.tsx'];   // 8 until 2026-12-29: the three fighters draw the combat band
const NOT_YET_MAX = 3;

/** Hand-made <button>s left inside an on-kit host (the Dunk's SKIP / RUN IT BACK / CHALLENGE chips and its night card). Only shrinks. */
// Spot the Scene (on the kit since 2026-12-29): its four answer cards, CONTINUE, the player-count ◀ PLAY ▶, its own READY card and RETRY.
// They were there before it joined; they are slice 9's (the hand-written buttons), not this guard's to hide.
const HAND_BUTTONS_MAX: Record<string, number> = { 'dunk-babylon.tsx': 4, 'who-scene-it-babylon.tsx': 7 };
/** Blocks an on-kit host still draws by itself while paused (3-Point's shot-input picker, over the tap-to-resume layer while the
 *  switch is 0; with the kit on it is handed to the sheet instead). Only shrinks. */
const PAUSED_BLOCKS_MAX: Record<string, number> = { 'three-point-babylon.tsx': 1 };

// ── the readers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** A score bar written by hand: a top-anchored full-width row (the bezel) or the centred stack's own box. */
const handBar = (src: string): string[] => [
  ...src.matchAll(/["'`][^"'`\n]*\babsolute inset-x-0 top-0\b[^"'`\n]*\bjustify-between\b[^"'`\n]*["'`]/g),
  ...src.matchAll(/["'`]relative flex\b[^"'`\n]*\bjustify-between\b[^"'`\n]*\bpx-4 py-3\b[^"'`\n]*["'`]/g),
  ...src.matchAll(/\{\.\.\.HUD_CLEAR_CORNER\}\s*className=["'`]absolute inset-x-0 top-3\b[^"'`]*["'`]/g),
].map((m) => m[0]);
/** A pause, a countdown or an end frame drawn by the host itself. */
const ownScreens = (src: string): string[] => [
  ...src.matchAll(/<(?:PausedLayer|PauseSheet|HudSheet|HudCountdown|EndScreen)\b/g),
  ...src.matchAll(/PAUSED\b[^'"`\n]*TAP TO RESUME/g),
  ...src.matchAll(/data-end-screen/g),
  ...src.matchAll(/\bfel-count\b/g),
].map((m) => m[0]);
/** A block the host draws only while paused (an extra over the shared pause; the kit's sheet takes it as `pauseExtra`). */
const pausedBlocks = (src: string): number => (src.match(/phase === 'paused' && [(<]/g) ?? []).length;
const handButtons = (src: string): number => (src.match(/<button\b/g) ?? []).length;

describe('the readers, against a control', () => {
  it('a hand-made score bar is found; a HudTopBar and a centred call are not', () => {
    expect(handBar('<div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3">')).toHaveLength(1);
    expect(handBar("<div className={zones ? 'relative flex items-start justify-between gap-2 px-4 py-3' : 'x'}>")).toHaveLength(1);
    expect(handBar('<div {...HUD_CLEAR_CORNER} className="absolute inset-x-0 top-3 z-20">')).toHaveLength(1);
    expect(handBar('<HudTopBar align="center">')).toHaveLength(0);
    expect(handBar('<div className="absolute inset-x-0 top-0 flex flex-col">')).toHaveLength(0);   // the Dunk's zones column: not a bar
    expect(handBar('<div className="absolute inset-x-0 top-[43%] text-center">')).toHaveLength(0);
  });
  it('a host-drawn pause, countdown or end frame is found; the shared splash is not', () => {
    expect(ownScreens("{phase === 'paused' && <button>PAUSED — TAP TO RESUME</button>}")).toHaveLength(1);
    expect(pausedBlocks("{phase === 'paused' && (<div />)}")).toBe(1);
    expect(pausedBlocks("const live = phase === 'playing' || phase === 'paused';")).toBe(0);
    expect(ownScreens('<PausedLayer onResume={tapStart} modeId="x" />')).toHaveLength(1);
    expect(ownScreens('<div className="fel-count text-8xl">3</div>')).toHaveLength(1);
    expect(ownScreens('<BootSplash modeId="onevone" title="ONES" phase={phase} onStart={tapStart} onRetry={retryBoot} />')).toHaveLength(0);
  });
});

describe('the list is the whole set of hosts', () => {
  const hosts = readdirSync(GAMES).filter((f) => /-babylon\.tsx$/.test(f)).sort();
  it('every game host is on the kit or on the not-yet list, and on one only', () => {
    expect([...Object.keys(ON_KIT), ...BAR_ON_KIT, ...NOT_YET].sort()).toEqual(hosts);
    expect(new Set([...Object.keys(ON_KIT), ...BAR_ON_KIT, ...NOT_YET]).size).toBe(hosts.length);
  });
  it('the not-yet list only shrinks', () => {
    expect(NOT_YET.length).toBeLessThanOrEqual(NOT_YET_MAX);
  });
  it('a host on the not-yet list is really not on it yet (move it to ON_KIT the day it is)', () => {
    for (const f of NOT_YET) expect(/<HudTopBar\b/.test(code(read(f))), `${f} draws a HudTopBar: move it to BAR_ON_KIT`).toBe(false);
  });
  it.each(BAR_ON_KIT)('%s draws its one score bar with HudTopBar and writes none by hand', (f) => {
    const src = code(read(f));
    expect((src.match(/<HudTopBar\b/g) ?? []).length, 'one bar').toBe(1);
    expect((src.match(/<\/HudTopBar>/g) ?? []).length).toBe(1);
    expect(handBar(src)).toEqual([]);
  });
  it('the switch\'s modes are the on-kit hosts\' modes: no mode gets the kit\'s pause before its host is on the kit', () => {
    expect([...IN_GAME_KIT_MODES].sort()).toEqual(Object.values(ON_KIT).flat().sort());
  });
});

describe.each(Object.entries(ON_KIT))('%s is on the in-game kit', (file, modeId) => {
  const src = code(read(file));
  it('draws its score bar with HudTopBar, as the HudFrame\'s own row, and writes none by hand', () => {
    expect(src).toMatch(/<HudTopBar\b/);
    expect(handBar(src)).toEqual([]);
    const open = src.indexOf('<HudFrame>'), close = src.indexOf('</HudFrame>'), bar = src.indexOf('<HudTopBar');
    expect(bar > open && bar < close, 'the bar sits inside the HudFrame').toBe(true);
    expect((src.match(/<HudTopBar\b/g) ?? []).length, 'one bar').toBe(1);
    expect((src.match(/<\/HudTopBar>/g) ?? []).length).toBe(1);
  });
  it('leaves the pause, the countdown and the end frame to the shared screens', () => {
    expect(ownScreens(src).sort()).toEqual([...(SHARED_SCREENS_BY_HOST[file] ?? [])].sort());
    expect(pausedBlocks(src)).toBeLessThanOrEqual(PAUSED_BLOCKS_MAX[file] ?? 0);
    expect(src).toMatch(SPLASH_BY_PROP[file] ?? new RegExp(`<BootSplash\\s+modeId="${modeId}"`));
  });
  it('adds no hand-made button', () => {
    expect(handButtons(src)).toBeLessThanOrEqual(HAND_BUTTONS_MAX[file] ?? 0);
  });
});

describe('the last ones on the kit\'s pause (2026-12-29): what held each back', () => {
  it('the karate run keeps the pause it has (owner, 2026-12-29: "exactly as it is"): not on the list, and its host asks nothing of the kit\'s pause', () => {
    const src = code(read('karate-babylon.tsx'));
    expect(IN_GAME_KIT_MODES.has('karate')).toBe(false); expect(src).not.toContain('inGameKitFor'); expect(src).not.toContain('PauseSheet');
    expect(src).toContain('<HudTopBar gap={3} style={bars2 ? { zIndex: COMBAT_HUD_Z } : undefined}>');
  });
  it('the enemies\' overhead health bars (a page overlay at z 28, over the sheet\'s z 25) are not drawn under a sheet', () => {
    const bars = readFileSync(path.resolve(GAMES, '../../lib/babylon/combat/overheadBars.ts'), 'utf8');
    expect(bars).toContain("root.setAttribute('data-fel-overlay', 'overhead-bars');");
    expect(Number(/z-index:(\d+);/.exec(bars)![1])).toBeGreaterThan(25);   // why the rule is needed
    const css = readFileSync(path.resolve(GAMES, '../../app/game-surface.css'), 'utf8');
    expect(css).toMatch(/div:has\(> \[data-hud-sheet\]\) > \[data-fel-overlay="overhead-bars"\] \{\s*visibility: hidden;\s*\}/);
  });
  it('Spot the Scene: the shared sheet with the switch on, the shared layer with it off; over the screen where the stage is shorter than the sheet', () => {
    const src = code(read('who-scene-it-babylon.tsx'));
    expect(src).toContain("const kitPause = inGameKitFor('who_scene_it');");
    expect(src).toContain("{phase === 'paused' && kitPause && <PauseSheet onResume={tapStart} kit={{ modeId: 'who_scene_it', title: 'SPOT THE SCENE', accent: 'var(--fel-cyan)', screen: box.height < HUD_SHEET_MIN_STAGE_PX }} />}");
    expect(src).toContain("{phase === 'paused' && !kitPause && <PausedLayer onResume={tapStart} modeId=\"who_scene_it\" />}");
    // Restart over a finished match starts the new rounds on this stage (no remount): the pause is let go with the host's START
    expect(src).toContain("if (ok && phaseRef.current === 'paused') busRef.current?.emit({ t: 'button', btn: 'START', pressed: true });");
    expect(src).not.toMatch(/<BootSplash\b/);   // why it draws them itself; the day it has a splash, it leaves SHARED_SCREENS_BY_HOST
    expect(Object.keys(SHARED_SCREENS_BY_HOST)).toEqual(['who-scene-it-babylon.tsx']);
  });
});

describe('the controller line while paused (owner 2026-12-26: a better answer than hiding it)', () => {
  it.each(['dunk-babylon.tsx', 'three-point-babylon.tsx'])('%s folds the lobby under the kit\'s sheet and hands the sheet the lobby\'s own line', (f) => {
    const src = code(read(f));
    expect(src).toMatch(/collapsed=\{phase === 'playing' \|\| \(kitPause && phase === 'paused'\)\}/);
    expect(src).toMatch(/pauseExtra=\{kitPause[^\n]*<PauseLobbyLine bus=\{/);
  });
  it('the line is the lobby\'s own words (usbStatusLine), not a second copy', () => {
    const lobby = code(read('../controller-link/host-lobby.tsx'));
    const fn = lobby.slice(lobby.indexOf('export function PauseLobbyLine('), lobby.indexOf('function Stack('));
    expect(fn).toContain('{usbStatusLine(pads)}');
    expect(fn).toContain('bus.onPads(setPads)');
    expect(fn).not.toMatch(/'[A-Z][a-z]+ [a-z]+/);   // no sentence of its own
  });
});

describe('one score arrangement across the hoops modes (owner, in-game screens card 2026-12-26: "Yes, one layout, switch it on")', () => {
  /** The solo score: 3-Point has no rival's number beside its own, and keeps the large centred score (the named exception). */
  const SOLO = ['three-point-babylon.tsx'];
  const HOOPS = ['basketball-babylon.tsx', 'three-v-three-babylon.tsx', 'three-point-babylon.tsx', 'dunk-babylon.tsx'];
  it.each(HOOPS.filter((f) => !SOLO.includes(f)))('%s draws its two-sided score with the kit\'s HudScore, first in the bar, and writes no score plate by hand', (f) => {
    const src = code(read(f));
    expect((src.match(/<HudScore\b/g) ?? []).length).toBe(1);
    expect(src).not.toMatch(/<Scorebug\b/);
    expect(src).not.toMatch(/>vs</);
    const bar = src.slice(src.indexOf('<HudTopBar'), src.indexOf('</HudTopBar>'));
    const first = bar.search(/<(?:HudScore|HudChip|HudPlate|HudMeter|ScoreValue)\b/);
    expect(bar.slice(first, first + 9)).toBe('<HudScore');   // the score is the bar's first piece: the left end
    expect(bar).toMatch(/<HudScore you=\{hnode\(hud\.score, 0\)\} them=\{hnode\(hud\.(?:foeScore|rivalScore), 0\)\}/);   // yours first
  });
  it('the 1v1 and 3v3 end the bar with the target or the clock, in the score tone', () => {
    for (const f of ['basketball-babylon.tsx', 'three-v-three-babylon.tsx']) {
      const src = code(read(f));
      const bar = src.slice(src.indexOf('<HudTopBar'), src.indexOf('</HudTopBar>'));
      const chips = [...bar.matchAll(/<HudChip tone="score" size="body">\{[^\n]*(?:TO \$\{toN\}|gameClockText)/g)];
      expect(chips.length, f).toBe(1);
      expect(bar.indexOf(chips[0][0]), f).toBeGreaterThan(bar.indexOf('<HudScore'));
    }
  });
  it('the exception is 3-Point alone, and it is a solo score in the centred stack', () => {
    expect(SOLO).toEqual(['three-point-babylon.tsx']);
    const src = code(read('three-point-babylon.tsx'));
    expect(src).toMatch(/<HudTopBar layout="stack">/);
    expect(src).toMatch(/<ScoreValue value=\{hnum\(hud\.score\)\} size="hero" tone="score" \/>/);
    expect(src).not.toMatch(/<HudScore\b/);
  });
});

describe('the shared screens draw the kit for the listed modes', () => {
  const splash = read('boot-splash.tsx');
  const sheet = read('pause-sheet.tsx');
  it('the splash hands a listed mode\'s pause to the kit\'s sheet before the older two, and its countdown to the kit\'s', () => {
    const kitAt = splash.indexOf("if (props.phase === 'paused' && kit) return <PauseSheet onResume={props.onStart} kit={{ modeId: props.modeId, title: props.title, accent: v.tint, hint: props.controls, extra: props.pauseExtra }} />;");
    expect(kitAt).toBeGreaterThan(-1);
    expect(kitAt).toBeLessThan(splash.indexOf("if (props.phase === 'paused' && pauseSheetFor(props.modeId))"));
    expect(splash).toContain('const kit = inGameKitFor(props.modeId);');
    expect(splash).toContain("{props.phase === 'countdown' && kit && <HudCountdown key={String(props.detail)} value={props.detail} accent={v.tint} />}");
    expect(splash).toContain("{props.phase === 'countdown' && !kit && (");
  });
  it('the kit\'s pause is a HudSheet of HudButtons: no button, colour or face of its own', () => {
    const kit = sheet.slice(sheet.indexOf('if (kit) {'), sheet.indexOf('\n  return (', sheet.indexOf('if (kit) {')));
    expect(kit).toMatch(/<HudSheet\b/);
    expect((kit.match(/<HudButton\b/g) ?? []).length).toBe(3);
    expect(kit).not.toMatch(/<button\b/);
    expect(kit).not.toMatch(/#[0-9a-fA-F]{3,8}\b|(?:white|black)\/\d|font-mono|fel-heading/);
  });
  it('the kit file itself is on tokens: no hex, no hand-written see-through white or black, no typewriter or console face', () => {
    const k = code(read('tv-hud/kit.tsx'));
    expect(k).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(k).not.toMatch(/\b(?:text|bg|border)-(?:white|black)\/\d/);
    expect(k).not.toMatch(/font-mono|fel-heading/);
    expect((k.match(/\b(?:text|bg|border)-fel-[a-z0-9-]+/g) ?? []).length).toBeGreaterThanOrEqual(12);
  });
  it('app/game-surface.css lets the kit\'s sheet cover the whole screen in console view, as the READY card does', () => {
    const css = readFileSync(path.resolve(GAMES, '../../app/game-surface.css'), 'utf8');
    expect(css).toMatch(/\[data-fel-console\] > div:has\(> canvas\) > \[data-hud-sheet\],/);
  });
});
