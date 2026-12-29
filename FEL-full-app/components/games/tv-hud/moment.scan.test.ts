// THE MOMENT-TEXT GUARD (owner, decision card 2026-12-28: "One rule: cyan call, green success, yellow points", always on a plate).
// No game host draws moment text outside the rule (./moment.ts):
//   1. a HudBanner in a host takes no colour and no plate switch of its own: no `tone=`, no `plate=`; `kind=` is one of the three;
//   2. the mode's line (hud.banner) is drawn by HudBanner, or by a piece coloured with the rule's reader (hudMomentTone), and
//      every place a host draws it is on the list below, so a new one is a change to this file;
//   3. the pieces that are NOT under the rule are named, each with its reason, and each is checked to still be there.
// Each reader is first run against a known-bad and a known-good sample (CLAUDE.md: verify a probe against a control).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const GAMES = path.resolve(__dirname, '..');
const APP = path.resolve(GAMES, '../..');
const read = (f: string) => readFileSync(path.join(GAMES, f), 'utf8');
/** Comments out: a rule reads the code, not the notes about what the code used to be. */
const code = (src: string) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s+\/\/ .*$/gm, '');

// ── the readers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Every <HudBanner …/> tag in a source, whole. */
const banners = (src: string): string[] => [...src.matchAll(/<HudBanner\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].map((m) => m[0]);
/** A HudBanner that picks its own colour or switches its plate. */
const offRule = (tag: string): boolean => /\s(?:tone|plate)=/.test(tag) || (/\skind=/.test(tag) && !/\skind="(?:call|success|points)"/.test(tag));
/** The mode's line drawn as an element's text ({hud.banner}, {banner}, {readout.banner}, {bannerText}) by a piece other than
 *  HudBanner: the opening tag it sits in. */
const drawnByHand = (src: string): string[] => [...src.matchAll(/<(\w+)\b((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>\{(?:hud\.banner|banner|readout\.banner|bannerText)\}<\/\1>/g)].map((m) => m[0]);
/** …and whether that piece is coloured by the rule's reader. */
const byRule = (tag: string): boolean => /hudMomentTone\(/.test(tag);
/** …and whether it sits on a plate: a HudChip with its plate on, or the app's glass panel. */
const onPlate = (tag: string): boolean => (/^<HudChip\b/.test(tag) && !/plate=\{false\}/.test(tag)) || /\bfel-panel\b/.test(tag);

describe('the readers, against a control', () => {
  it('a HudBanner with its own tone, its plate off, or a made-up kind is found; one that leaves it to the rule is not', () => {
    expect(banners('x <HudBanner text={typeof hud.banner === \'string\' ? hud.banner : \'\'} tone="you" plate={false} className="top-1/3" /> y')).toHaveLength(1);
    expect(offRule('<HudBanner flow text={hud.banner} tone="you" />')).toBe(true);
    expect(offRule('<HudBanner flow text={hud.banner} tone={hud.banner.startsWith(\'MISS\') ? \'text\' : \'you\'} />')).toBe(true);
    expect(offRule('<HudBanner text={t} plate={false} />')).toBe(true);
    expect(offRule('<HudBanner text={t} kind={mine} />')).toBe(true);
    expect(offRule('<HudBanner text={t} kind="win" />')).toBe(true);
    expect(offRule('<HudBanner flow text={hud.banner} size="hero" />')).toBe(false);
    expect(offRule('<HudBanner flow text={d} kind="points" />')).toBe(false);
  });
  it('the mode\'s line drawn by hand is found, and told apart by whether the rule colours it', () => {
    const bad = drawnByHand('{b && <HudChip tone="score" size="value">{hud.banner}</HudChip>}');
    expect(bad).toHaveLength(1); expect(byRule(bad[0])).toBe(false);
    const good = drawnByHand('{b && <HudChip tone={hudMomentTone(hud.banner)} size="value">{hud.banner}</HudChip>}');
    expect(good).toHaveLength(1); expect(byRule(good[0])).toBe(true);
    expect(drawnByHand('<div data-bb="banner" className="x text-white">{banner}</div>')).toHaveLength(1);
    expect(onPlate(good[0])).toBe(true);
    expect(onPlate('<HudText as="div" size="value" tone={hudMomentTone(readout.banner)} className="mt-2">{readout.banner}</HudText>')).toBe(false);   // Big Air, until 2026-12-28
    expect(onPlate('<HudChip plate={false} tone={hudMomentTone(b)}>{banner}</HudChip>')).toBe(false);
    expect(onPlate('<span className="fel-heading fel-panel px-5" style={{ color: hudTextColor(hudMomentTone(banner)) }}>{banner}</span>')).toBe(true);
    expect(drawnByHand('<HudBanner flow text={hud.banner} />')).toHaveLength(0);
    expect(drawnByHand('<HudText size="label">{hud.note}</HudText>')).toHaveLength(0);
  });
});

/** Every file that draws a mode's line: the 21 hosts, and the band the three fighters share. */
const HOSTS = readdirSync(GAMES).filter((f) => /-babylon\.tsx$/.test(f)).sort();
const FILES = [...HOSTS, 'combat-hud-band.tsx'];

/** Where each file draws the mode's line: HudBanners, and pieces coloured by the rule's reader. A file not here draws none.
 *  (The three fighters hand their line to the band; the count is the band's.) */
const SITES: Record<string, { banners: number; byReader?: number }> = {
  'aero-aces-babylon.tsx': { banners: 1 },
  'air-session-babylon.tsx': { banners: 0, byReader: 2 },     // the trick's name, a chip: under the bar (ui.scoreBarsOne 1) and in the old score column (0). Was 1 until 2026-12-29: the same chip, written once per arrangement
  'basketball-babylon.tsx': { banners: 2 },                   // one over the court on a wide screen, one in the phone's stack
  'board-babylon.tsx': { banners: 1 },
  'brainbrawl-babylon.tsx': { banners: 0, byReader: 2 },      // the show's own panel and face; the colour is the rule's
  'carnival-babylon.tsx': { banners: 1 },
  'combat-hud-band.tsx': { banners: 1 },
  'duel-babylon.tsx': { banners: 1 },
  'dunk-babylon.tsx': { banners: 3 },
  'dunkduel-babylon.tsx': { banners: 1 },
  'football-babylon.tsx': { banners: 1 },
  'freerun-babylon.tsx': { banners: 1 },
  'karate-babylon.tsx': { banners: 1 },
  'sprint-babylon.tsx': { banners: 1 },
  'three-point-babylon.tsx': { banners: 1 },
  'three-v-three-babylon.tsx': { banners: 2 },
  'timing-babylon.tsx': { banners: 3 },                       // the mode's line, the distance (points), the keeper's dive prompt (a call)
  'velocity-kart-babylon.tsx': { banners: 1 },
  'who-scene-it-babylon.tsx': { banners: 1, byReader: 1 },    // the big line, and the same line as a chip between the two OUT chips
};

describe('no host draws moment text outside the rule', () => {
  it('there are 21 hosts, and the three fighters draw their line through the band', () => {
    expect(HOSTS).toHaveLength(21);
    for (const f of ['karate-vs-babylon.tsx', 'mixedcombat-babylon.tsx', 'showdown-babylon.tsx']) {
      const src = code(read(f));
      expect(src, f).toMatch(/<CombatHudBand banner=\{typeof hud\.banner === 'string' \? hud\.banner : ''\}/);
      expect(banners(src), f).toEqual([]);
    }
  });
  it.each(FILES)('%s: every HudBanner leaves its colour and its plate to the rule', (f) => {
    const tags = banners(code(read(f)));
    expect(tags.length, 'the count of HudBanners (a new one is listed in SITES)').toBe(SITES[f]?.banners ?? 0);
    expect(tags.filter(offRule)).toEqual([]);
  });
  it.each(FILES)('%s: the mode\'s line is never drawn by hand in a colour of the host\'s own', (f) => {
    const hand = drawnByHand(code(read(f)));
    expect(hand.filter((t) => !byRule(t))).toEqual([]);
    expect(hand.filter((t) => !onPlate(t)), 'always on a plate').toEqual([]);
    expect(hand.length, 'the count of pieces coloured by the reader (a new one is listed in SITES)').toBe(SITES[f]?.byReader ?? 0);
  });
  it('a file that reads hud.banner draws it, or hands it to the band: none reads it for a piece this guard cannot see', () => {
    for (const f of FILES) {
      const src = code(read(f));
      if (!/hud\.banner\b/.test(src) && !/\bbanner\b/.test(src)) { expect(SITES[f], f).toBeUndefined(); continue; }
      const drawn = banners(src).length + drawnByHand(src).length + (/<CombatHudBand banner=/.test(src) ? 1 : 0);
      expect(drawn, f).toBeGreaterThan(0);
    }
  });
  it('the three stated kinds are the ones with one fixed meaning: the distance pays, the dive prompt is a call', () => {
    const stated = FILES.flatMap((f) => banners(code(read(f))).filter((t) => /\skind=/.test(t)).map((t) => `${f}: ${/text=\{[^}]*hud\.(\w+)/.exec(t)?.[1]} ${/kind="(\w+)"/.exec(t)?.[1]}`));
    expect(stated).toEqual(['timing-babylon.tsx: distance points', 'timing-babylon.tsx: dive call']);
  });
  it('a host names itself to HudBanner only where MOMENT_THEIRS_IN lists it, and every listed line is still one the mode says', async () => {
    const { MOMENT_THEIRS_IN } = await import('./moment');
    const named = FILES.flatMap((f) => banners(code(read(f))).filter((t) => /\shost=/.test(t)).map((t) => `${f}: ${/\shost="(\w+)"/.exec(t)?.[1]}`));
    expect(named).toEqual(['carnival-babylon.tsx: carnival', 'timing-babylon.tsx: timing']);
    expect(Object.keys(MOMENT_THEIRS_IN).sort()).toEqual(['carnival', 'timing']);
    /** where each listed line is said: the file, and the code around it that makes it the OTHER side's */
    const SAID: Record<string, [string, RegExp][]> = {
      carnival: [
        ['../../lib/babylon/modes/carnivalEvents.ts', /else if \(saved\) \{[^\n]*banner\.flash\(ctx, 'SAVED!', 500\)/],
        ['../../lib/babylon/modes/carnivalEvents.ts', /body\.beat\(SPORT_CLIP\.karateHitReact[^\n]*\n\s*banner\.flash\(ctx, 'HIT!', 400\)/],
      ],
      timing: [['../../lib/babylon/modes/precisionModes.ts', /resolveKick\(ctx, 'saved', 'PARRIED CLEAR — SAVED'\)/]],
    };
    for (const [host, lines] of Object.entries(MOMENT_THEIRS_IN)) {
      expect(SAID[host]?.length, host).toBe(lines.length);
      for (const [file, still] of SAID[host]) expect(read(file), `${host}: ${still}`).toMatch(still);
    }
    // the shoot-out's own SAVED! is the player's save (as the keeper): it must stay off the table
    expect(read('../../lib/babylon/modes/precisionModes.ts')).toMatch(/if \(r\.saved\) \{ lastSaveBy = 'you';[^\n]*'SAVED!'/);
  });
  it('HudBanner itself has no plate switch, and reads the kind from the words when none is stated', () => {
    const src = code(read('tv-hud/banner.tsx'));
    const fn = src.slice(src.indexOf('export function HudBanner('), src.indexOf('export function HudLine('));
    expect(fn).not.toMatch(/\bplate\b/);
    expect(fn).toContain('const as: HudMomentKind = kind ?? momentKind(call, host);');   // 2026-12-29: was `momentKind(call)`; the host's name is the one addition
    expect(fn).toContain('const tone: HudTone = offRule ?? HUD_MOMENT_TONE[as];');
    expect(fn).toContain('background: HUD_PLATE.background,');
  });
});

describe('the named exceptions: big text that is not under the rule, and why', () => {
  /** file → [what it is, why it is left, the code that must still be there]. Remove a row when its piece moves under the rule. */
  const EXCEPTIONS: [string, string, string, RegExp][] = [
    ['fight-presentation.tsx', 'the fighters\' slam text (ROUND 1, FIGHT!, K.O.)',
      'a full-screen title of the fight\'s own presentation, drawn once per round and never over the HUD\'s line; the band does not repeat it',
      /export function FightSlam\(/],
    ['brainbrawl-babylon.tsx', 'Brain Brawl\'s line while the wheel spins',
      'it is drawn in the landed category\'s colour, which is the information; at every other time the rule colours it',
      /hud\.phase === 'spin' && typeof hud\.categoryColor === 'string' && hud\.categoryColor \? hud\.categoryColor : hudTextColor\(hudMomentTone\(banner\)\)/],
    ['dunk-babylon.tsx', 'Flight Night\'s night card headline (YOU TOOK THE CARD)',
      'a result card that stays up until dismissed, not a passing line; gold for a win, white otherwise',
      /<HudText as="div" size="banner" tone=\{card === 'WON' \? 'score' : 'text'\}/],
    ['../../app/dev/mode/[key]/loader.tsx', 'the Studio dev runner\'s scripted banner',
      'a script\'s author picks its tone in the Studio; a dev page, not a game host; HudBanner marks it data-hud-call="off-rule"',
      /<HudBanner text=\{hud\.studioBanner\} tone=\{/],
  ];
  it.each(EXCEPTIONS)('%s: %s', (f, _what, why, still) => {
    expect(why.length).toBeGreaterThan(20);
    expect(code(read(f))).toMatch(still);
  });
  it('the Studio runner is the only place outside the kit that hands HudBanner a tone', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []);
    const toned = ['app', 'components'].flatMap((d) => walk(path.join(APP, d))).filter((p) => banners(code(readFileSync(p, 'utf8'))).some(offRule)).map((p) => path.relative(APP, p));
    expect(toned).toEqual(['app/dev/mode/[key]/loader.tsx']);
  });
});
