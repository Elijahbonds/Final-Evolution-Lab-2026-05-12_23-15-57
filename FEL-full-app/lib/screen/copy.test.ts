// The words (SCREEN-SHIP safety copy, Red wording, A3-1): the draft's safety lines verbatim; Red is "priority to work
// on" and never "injured", "failed", "fail" or "injury", in the screen's strings, the PROPOSED file's labels and cues,
// and every screen component; and no coach link or booking anywhere, with one exception Elijah made on Dec 12 2026:
// the private-session offer card on the adult results only (A3-1, below).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as COPY from './copy';
import { BAND_WORDS, DRAFT_CUES, SCREEN_CHECKS, THRESHOLDS, THRESHOLD_IDS, bands3Of } from './PROPOSED-thresholds';
import { LANES, LANE_TABLE } from './PROPOSED-program-lanes';
import { CAMERA_HELP } from '@/app/play/mirror/assess/_components/camera-help';

const ROOT = join(__dirname, '../..');
const BANNED = /\b(injur\w*|fail\w*)\b/i;
const SCREEN_FILES = [
  ...readdirSync(join(ROOT, 'app/play/mirror/assess/_components')).filter((f) => /\.tsx?$/.test(f)).map((f) => `app/play/mirror/assess/_components/${f}`),
  'app/play/mirror/assess/page.tsx', 'app/play/mirror/assess/results/page.tsx', 'app/screen/page.tsx',
  'app/screen/program/[lane]/page.tsx', 'app/screen/program/[lane]/program-lane.tsx',
  'app/screen/privacy/page.tsx', 'app/screen/privacy/clear-results.tsx',
  ...readdirSync(join(ROOT, 'lib/screen')).filter((f) => /\.ts$/.test(f) && !f.endsWith('.test.ts')).map((f) => `lib/screen/${f}`),
];
/** The string literals a file can show (quotes and template text, comments dropped). */
function literals(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

describe('the safety copy (the research draft, verbatim)', () => {
  it('the disclaimer, the pain question and the pain stop', () => {
    expect(COPY.DISCLAIMER).toBe('This is a free movement check, not a medical exam.');
    expect(COPY.PAIN_QUESTION).toBe('Does anything hurt right now?');
    expect(COPY.PAIN_STOP).toBe('Talk to a coach or a medical pro before training through pain.');
  });
  it('the end of the results', () => {
    expect(COPY.SCREENSHOT_LINE).toBe('Screenshot this to keep your results.');
    expect(COPY.DONE_CLEAR).toBe('Done, clear my results');
    // CHANGED (SCREEN-FIX-2, retest 1 L5): BUILD_PROGRAM and FREE_GAME are gone; the adults' one next step is the book
    expect(COPY).not.toHaveProperty('BUILD_PROGRAM');
    expect(COPY).not.toHaveProperty('FREE_GAME');
    expect(COPY.KINDLE_BOOK_URL).toBe('https://www.amazon.com/dp/B0H5J1M18H');
    // CHANGED (SCREEN-FIX-2, retest 1 S-13): was 'Not a medical exam. If anything hurts, stop.'
    expect(COPY.STOP_LINE).toBe('If anything hurts, stop.');
    expect(COPY.WIN_LINE).toBe('Clean screen. You\'re ready for Dunking & Plyometrics.');
    expect(COPY.NOT_SAVED_TITLE).toBe('Your results aren\'t saved. Run the screen again');
    expect(COPY.TRACKING_LOSS_PROMPT).toBe('Step back into the light');
  });

  it('SCREEN A: the take-off tap, the pain check, the per-cause fixes, the beep line and the capped-restart line', () => {
    expect(COPY.TAKEOFF_QUESTION).toBe('Which foot do you take off from when you jump?');
    expect(COPY.TAKEOFF_OPTIONS.map((o) => [o.side, o.label])).toEqual([['left', 'Left'], ['right', 'Right'], [null, 'Not sure']]);
    // SCREEN-EASY (2026-10-28; test changed): both hands up is the "no", from where the athlete stands; "yes" a tap
    expect(COPY.PAIN_CHECK_LINE).toBe('Any pain? If not, put both hands up. If it hurts, tap Yes.');
    expect(COPY.BEEP_MEANS_COUNTED).toBe('Beep means it counted.');
    expect(COPY.RESTART_WAIT_LINE).toBe("Take your time. Walk back into the shot when you're ready.");
    expect(COPY.CALIBRATE_FRONT_LINE).toBe('Stand still, arms down, while I measure you. Three, two, one.');
    expect(COPY.CALIBRATE_SIDE_LINE).toBe('Stay still, side-on, while I measure you. Two, one.');
    // one short fix per framing cause but 'turned' (the runner's facing cue covers it, side-aware)
    expect(Object.keys(COPY.FRAMING_FIX_LINES).sort()).toEqual(['cutOffBottom', 'cutOffTop', 'dim', 'noBody', 'offCentre', 'tooClose', 'tooFar']);
  });
});

describe('Red says "priority to work on", never anything harsher', () => {
  it('the band words', () => {
    expect(BAND_WORDS.red).toBe('Priority to work on');
  });

  it('no banned word in the screen\'s copy, the PROPOSED labels, words and cues, the lanes, or the camera card', () => {
    const strings: string[] = [
      ...Object.values(COPY).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.map((x) => JSON.stringify(x)) : [])),
      ...Object.values(BAND_WORDS), ...Object.values(DRAFT_CUES),
      ...THRESHOLD_IDS.map((id) => THRESHOLDS[id].label),
      ...THRESHOLD_IDS.flatMap((id) => { const b = (THRESHOLDS[id] as { bands3?: unknown }).bands3 ? bands3Of(id) : null; return b ? [...Object.values(b.words), b.cue] : []; }),
      ...SCREEN_CHECKS.flatMap((c) => [c.name, c.draftRow, ...(c.draftOnly ? [...Object.values(c.draftOnly.words), c.draftOnly.cue] : [])]),
      ...Object.values(LANES).flatMap((l) => [l.name, l.defaultSample.cue]), ...LANE_TABLE.map((r) => r.why),
      ...Object.values(CAMERA_HELP).flatMap((k) => [k.title, k.reason, k.next, ...k.steps]),
    ];
    for (const s of strings) expect(s, s).not.toMatch(BANNED);
  });

  it.each(SCREEN_FILES)('%s: no banned word in any string it can show', (f) => {
    for (const s of literals(readFileSync(join(ROOT, f), 'utf8'))) expect(s, `${f}: ${s}`).not.toMatch(BANNED);
  });
});

describe('A3-1: no coach link, no booking, anywhere in the screen', () => {
  it.each(SCREEN_FILES)('%s', (f) => {
    const src = readFileSync(join(ROOT, f), 'utf8');
    expect(src).not.toMatch(/NEXT_PUBLIC_COACH_BOOKING_URL|sms:|book a session|Coach Elijah|booking/i);
  });
});

// CHANGED (SCREEN-OFFER-1, Elijah's own answer 2026-12-12 11:03 AM PT: "Yes, change A3-1 for adult results only"): the ONE
// exception to the rule above. Only the private-session offer card, only on the adult results, only with
// SCREEN_OFFER_ENABLED on, and its only links are /sessions and /wallet. The ban above is unchanged and still covers every
// screen file; the card's words live outside them (components/screen, lib/sessions) and are held to the checks below.
describe('A3-1 exception: the private-session offer on the adult results only', () => {
  // SCREEN-OFFER-1b (Cyber N2): every non-test file in components/screen, not just the card, plus the offer's own module.
  // Recursive (Cyber 1b LOW): a file in a subfolder is scanned too.
  const SCREEN_COMPONENTS = (readdirSync(join(ROOT, 'components/screen'), { recursive: true }) as string[])
    .map((f) => String(f).split('\\').join('/'))
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => `components/screen/${f}`);
  const OFFER_FILES = [...SCREEN_COMPONENTS, 'lib/sessions/screenOffer.ts'];
  const OFFER_REF = /ScreenOfferCard|screen-offer-card|sessions\/screenOffer/;
  afterEach(() => { vi.unstubAllEnvs(); });

  it('no screen file but the results view (and the page that hands it the offer) refers to the offer', () => {
    const allowed = ['app/play/mirror/assess/_components/results-view.tsx', 'app/play/mirror/assess/_components/results-page.tsx'];
    for (const f of SCREEN_FILES.filter((x) => !allowed.includes(x))) expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(OFFER_REF);
  });
  it('kid answers never reach the card: KidResults returns first, the card needs !isKid, and KidResults has no offer', () => {
    const view = readFileSync(join(ROOT, 'app/play/mirror/assess/_components/results-view.tsx'), 'utf8');
    const kidReturn = view.indexOf('if (isKid(age)) return <KidResults');
    expect(kidReturn).toBeGreaterThan(-1);
    expect(view.match(/<ScreenOfferCard\b/g)).toHaveLength(1);
    expect(view).toMatch(/\{offer && !isKid\(age\) \? <ScreenOfferCard offer=\{offer\} \/> : null\}/);
    expect(view.indexOf('<ScreenOfferCard')).toBeGreaterThan(kidReturn);
    const kid = readFileSync(join(ROOT, 'app/play/mirror/assess/_components/kid-results.tsx'), 'utf8');
    expect(kid).not.toMatch(/offer|\/sessions|\/wallet|shards?\b/i);
  });
  it.each(OFFER_FILES)('%s: no other coach or booking words, and its only links are /sessions and /wallet', (f) => {
    const lits = literals(readFileSync(join(ROOT, f), 'utf8'));
    for (const l of lits) expect(l, f).not.toMatch(/NEXT_PUBLIC_COACH_BOOKING_URL|sms:|book a session|Coach Elijah|booking|https?:|mailto:|tel:/i);
    const paths = lits.filter((l) => l.startsWith('/'));
    for (const l of paths) expect(['/sessions', '/wallet'], f).toContain(l);
  });
  // SCREEN-OFFER-1b (Cyber N1): a string scan misses a link built by joining strings, so pin every link in the screen's
  // components to the two the offer carries, and pin those two to the existing pages.
  it('the scan finds the card in components/screen', () => {
    expect(SCREEN_COMPONENTS).toContain('components/screen/screen-offer-card.tsx');
  });
  it.each(SCREEN_COMPONENTS)('%s: every link is offer.href or offer.topUpHref, with no other way to navigate', (f) => {
    const src = readFileSync(join(ROOT, f), 'utf8');
    const hrefs = [...src.matchAll(/\bhref\s*=\s*(\{[^}]*\}|"[^"]*"|'[^']*')/g)].map((m) => m[1].replace(/\s+/g, ''));
    for (const h of hrefs) expect(['{offer.href}', '{offer.topUpHref}'], f).toContain(h);
    expect(src, f).not.toMatch(/\b(src|action|formAction)\s*=|<form\b|<Link\b|next\/link|router\.|useRouter|window\.(open|location)|location\.(href|assign|replace)|\bfetch\s*\(/);
  });
  it('the offer the server builds links only to the existing /sessions and /wallet pages', async () => {
    const o = await import('@/lib/sessions/screenOffer');
    expect(o.SCREEN_OFFER_HREF).toBe('/sessions');
    expect(o.SCREEN_OFFER_TOP_UP_HREF).toBe('/wallet');
    vi.stubEnv('SCREEN_OFFER_ENABLED', 'true');
    vi.stubEnv('COACH_STORE_ENABLED', '');
    for (const shards of [0, 1, null, 1e9]) {
      const offer = o.screenOfferFor({ adult: true, privateOpen: true, shards })!;
      expect(offer.href).toBe('/sessions');
      expect([null, '/wallet']).toContain(offer.topUpHref);
    }
  });
  it('off by default: with SCREEN_OFFER_ENABLED off there is no offer, even for a verified adult', async () => {
    const { screenOfferFor } = await import('@/lib/sessions/screenOffer');
    vi.stubEnv('SCREEN_OFFER_ENABLED', '');
    vi.stubEnv('COACH_STORE_ENABLED', '');
    expect(screenOfferFor({ adult: true, privateOpen: true, shards: 0 })).toBeNull();
    vi.stubEnv('SCREEN_OFFER_ENABLED', 'true');
    expect(screenOfferFor({ adult: false, privateOpen: true, shards: 0 })).toBeNull();
    expect(screenOfferFor({ adult: true, privateOpen: true, shards: 0 })).not.toBeNull();
  });
});
