// quality pass 30 (wave 8), loose ends of item #44. NO SCREEN WAS SEEN: these check rules, words and markup, not looks.
//   1. the capture guide's set-up trust is carried to the results in page memory, and a measure's shown trust is the lower of its
//      own and the set-up's; a measure the set-up makes Low reads "unsure" in the reveal and is not a win;
//   2. nothing is saved that was not saved before, and with mirrorLoop.captureGuide off (the default) the results are unchanged;
//   3. the level check's ask on an iPhone: a named button, the browser's own request made inside the tap, a "no" changes nothing.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ResultsView } from '@/app/play/mirror/assess/_components/results-view';
import { CaptureGuideView } from '@/components/mirror-loop/capture-guide';
import { LevelAsk } from '@/components/mirror-loop/level-ask';
import { ResultsLoop, WinsFocusView } from '@/components/mirror-loop/results-loop';
import type { ScreenSummary } from '@/lib/screen/checks';
import type { TrustRow } from '@/lib/screen/trust-rows';
import { guideState, guideTrust, matchOutline } from './captureGuide';
import { LEVEL_ASK_COPY, askMotion, motionAskNeeded } from './levelPermission';
import { REVEAL_COPY, buildReveal, revealRows, winsOf } from './rescreenReveal';
import { SETUP_TRUST_LINE, capTrustRows, carrySetup, forgetSetup, heldSetupTrust, holdSetup, loweredBySetup, lowerTrust } from './setupTrust';

const ROOT = join(__dirname, '../..');
const code = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const framing = (issues: string[] = []) => ({ ok: !issues.length, issues, worst: issues[0] ?? null, instruction: '', bodyFill: 0.7, visibility: 0.9 }) as never;
const UPRIGHT = { beta: 90, gamma: 0 };
const turnOn = (...ids: string[]) => { resetFeelForTests(); setFeelUser(true); setFeelSession(null); for (const id of ids) setFeelOverride(id, 1); };

afterEach(() => { resetFeelForTests(); forgetSetup(); });

describe('#44 the set-up trust is carried in page memory', () => {
  const good = guideState({ framing: framing(), tilt: UPRIGHT });
  const tilted = guideState({ framing: framing(), tilt: { beta: 90, gamma: 30 } });
  const atThePhone = guideState({ framing: framing(['tooClose']), tilt: { beta: 90, gamma: 30 } });

  it('the reading that counts is the newest one with the whole body in the frame', () => {
    expect([good.trust, tilted.trust, atThePhone.trust]).toEqual(['high', 'medium', 'low']);
    expect(carrySetup(null, tilted)).toEqual({ trust: 'medium', framed: true });
    // walking up to the phone to press Continue fails the full-body check: that tick does not replace the framed reading
    expect(carrySetup({ trust: 'medium', framed: true }, atThePhone)).toEqual({ trust: 'medium', framed: true });
    // a newer framed reading does
    expect(carrySetup({ trust: 'medium', framed: true }, good)).toEqual({ trust: 'high', framed: true });
    // never framed at all: the newest tick stands as it is
    expect(carrySetup(null, atThePhone)).toEqual({ trust: 'low', framed: false });
    expect(carrySetup({ trust: 'low', framed: false }, guideState({ framing: framing(['tooClose']), tilt: UPRIGHT }))).toEqual({ trust: 'medium', framed: false });
  });

  it('held, read and forgotten; nothing held until the guide runs', () => {
    expect(heldSetupTrust()).toBeNull();
    holdSetup(tilted); holdSetup(atThePhone);
    expect(heldSetupTrust()).toBe('medium');
    forgetSetup();
    expect(heldSetupTrust()).toBeNull();
  });

  it('NOTHING IS SAVED: the module, the guide and the level ask touch no storage and no network, and the summary gets no new field', () => {
    for (const f of ['lib/mirror-loop/setupTrust.ts', 'lib/mirror-loop/levelPermission.ts', 'components/mirror-loop/level-ask.tsx', 'components/mirror-loop/capture-guide.tsx']) {
      expect(code(f), f).not.toMatch(/localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|document\.cookie|toDataURL|toBlob/);
    }
    // the page that ends a run never reads the set-up trust: it cannot reach the summary it keeps or the save it sends
    expect(code('app/play/mirror/assess/_components/assess-app.tsx')).not.toMatch(/setupTrust|heldSetupTrust|holdSetup/);
    for (const f of ['lib/screen/checks.ts', 'lib/screen/store.ts', 'lib/privacy/screenHistoryClient.ts']) expect(code(f), f).not.toMatch(/setupTrust|SetupTrust/);
  });

  it('light: the results read it without the framing check or the graders', () => {
    const imports = [...readFileSync(join(ROOT, 'lib/mirror-loop/setupTrust.ts'), 'utf8').matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
    expect(imports).toEqual(['@/lib/screen/trust-rows']);
  });
});

describe('#44 a measure\'s shown trust is the lower of its own and the set-up\'s', () => {
  const rows: TrustRow[] = [{ id: 'ohs.kneeCave', level: 'high', reasons: [] }, { id: 'ohs.depth', level: 'medium', reasons: ['dim'] }, { id: 'sls.hipDrop', level: 'low', reasons: ['cutOff'] }];
  it('the rule, level by level', () => {
    expect(lowerTrust('high', 'medium')).toBe('medium');
    expect(lowerTrust('medium', 'high')).toBe('medium');
    expect(lowerTrust('low', 'high')).toBe('low');
    expect(capTrustRows(rows, 'medium').map((r) => r.level)).toEqual(['medium', 'medium', 'low']);
    expect(capTrustRows(rows, 'low').map((r) => r.level)).toEqual(['low', 'low', 'low']);
    expect(capTrustRows(rows, 'high')).toEqual(rows);
    expect(capTrustRows(rows, null)).toEqual(rows);
    expect(capTrustRows(rows, 'low')[1].reasons).toEqual(['dim']);          // the measure's own reasons are kept
    expect(rows.map((r) => r.level)).toEqual(['high', 'medium', 'low']);     // copies: what was kept is not touched
    expect([loweredBySetup('high', 'medium'), loweredBySetup('medium', 'medium'), loweredBySetup('low', 'high'), loweredBySetup('high', null)]).toEqual([true, false, false, false]);
    expect(guideTrust(2)).toBe('low');
  });

  const last = { checks: [{ id: 'ohs.kneeCave', band: 'yellow' as const }, { id: 'sls.hipDrop', band: 'green' as const }], jumpBestIn: 18 };
  const today = {
    checks: [{ id: 'ohs.kneeCave', band: 'green' as const }, { id: 'sls.hipDrop', band: 'red' as const }], jumpBestIn: 21,
    trust: [{ id: 'ohs.kneeCave', level: 'high', reasons: [] }, { id: 'sls.hipDrop', level: 'high', reasons: [] }, { id: 'jump.height', level: 'high', reasons: [] }] as TrustRow[],
  };
  it('THE REVEAL: a Low set-up makes every change "unsure", never a win, with the set-up as the reason', () => {
    const before = revealRows(last, today);
    expect(before.map((r) => r.verdict)).toEqual(['win', 'focus', 'win']);
    const low = revealRows(last, { ...today, setupTrust: 'low' });
    expect(low.map((r) => [r.verdict, r.trust])).toEqual([['unsure', 'low'], ['unsure', 'low'], ['unsure', 'low']]);
    for (const r of low) expect(r.reason).toBe(REVEAL_COPY.setUp);
    expect(winsOf(low)).toEqual([]);
    expect(buildReveal(last, { ...today, setupTrust: 'low' })!.wins).toEqual([]);
  });
  it('a Medium set-up lowers nothing to "unsure" (the saved run already reads Medium); High and none change nothing', () => {
    const before = revealRows(last, today);
    expect(revealRows(last, { ...today, setupTrust: 'medium' }).map((r) => [r.verdict, r.trust])).toEqual(before.map((r) => [r.verdict, r.trust]));
    expect(revealRows(last, { ...today, setupTrust: 'high' })).toEqual(before);
    expect(revealRows(last, { ...today, setupTrust: null })).toEqual(before);
    // against a rated last run, a Medium set-up is the lower one and is named as the reason
    const rated = revealRows({ ...last, trust: today.trust }, { ...today, setupTrust: 'medium' });
    expect(rated.map((r) => [r.trust, r.reason])).toEqual([['medium', REVEAL_COPY.setUp], ['medium', REVEAL_COPY.setUp], ['medium', REVEAL_COPY.setUp]]);
    expect(rated.map((r) => r.verdict)).toEqual(['win', 'focus', 'win']);
  });
  it('the wins card: a green check the set-up made Low is not listed as a win', () => {
    const summary = { checks: today.checks, priorities: ['sls.hipDrop'], trust: today.trust } as never as Pick<ScreenSummary, 'checks' | 'priorities' | 'trust'>;
    expect(html(h(WinsFocusView, { summary, rows: [] }))).toContain('data-win="ohs.kneeCave"');
    expect(html(h(WinsFocusView, { summary: { ...summary, trust: capTrustRows(today.trust, 'low') }, rows: [] }))).not.toContain('data-win=');
  });
});

describe('#44 on the result card (the adult results view)', () => {
  const SUMMARY: ScreenSummary = {
    checks: [{ id: 'ohs.kneeCave', band: 'green' }, { id: 'sls.hipDrop', band: 'red' }], priorities: ['sls.hipDrop'], jumpBestIn: 20, clean: false,
    trust: [{ id: 'ohs.kneeCave', level: 'high', reasons: [] }, { id: 'sls.hipDrop', level: 'medium', reasons: ['dim'] }, { id: 'jump.height', level: 'high', reasons: [] }],
  } as unknown as ScreenSummary;
  const view = () => html(h(ResultsView, { summary: SUMMARY, age: '18+', onClear: () => {}, onRunAgain: () => {} }));
  const cardTrust = (m: string, test: string) => new RegExp(`data-check-card="${test}"[\\s\\S]*?data-trust="(\\w+)"`).exec(m)?.[1];

  it('SWITCH OFF: a held set-up trust changes nothing, byte for byte', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('mirrorLoop.winsFocus', 0);   // it ships 1 since 2026-12-30; the guide ships 0
    const plain = view();
    holdSetup(guideState({ framing: framing(['cutOffBottom']), tilt: { beta: 90, gamma: 30 } }));
    expect(heldSetupTrust()).toBe('low');
    expect(view()).toBe(plain);
    expect(plain).not.toContain('data-setup-trust');
    expect([cardTrust(plain, 'T1'), cardTrust(plain, 'T3')]).toEqual(['high', 'medium']);
    expect(html(h(ResultsLoop, { summary: SUMMARY }))).toBe('');
  });
  it('switch on, nothing carried (a reload): unchanged too', () => {
    const plain = view();
    turnOn('mirrorLoop.captureGuide');
    expect(view()).toBe(plain);
  });
  it('switch on, a Medium set-up: the High card reads Medium and says why; the Medium card is as it was', () => {
    turnOn('mirrorLoop.captureGuide');
    holdSetup(guideState({ framing: framing(), tilt: { beta: 90, gamma: 30 } }));
    const m = view();
    expect([cardTrust(m, 'T1'), cardTrust(m, 'T3')]).toEqual(['medium', 'medium']);
    expect(m.split('data-setup-trust-line').length - 1).toBe(2);            // the squat card and the jump block; not the already-Medium card
    expect(m).toContain(SETUP_TRUST_LINE);
    expect(m).toContain('Your best jump');                                  // a Medium jump still shows its inches
  });
  it('switch on, a Low set-up: every card reads Low, and the jump hides its inches by the screen\'s own Low rule', () => {
    turnOn('mirrorLoop.captureGuide');
    holdSetup(guideState({ framing: framing(), tilt: { beta: 40, gamma: 30 }, grid: { width: 2, height: 2, luma: [0, 0, 0, 0] } }));
    expect(heldSetupTrust()).toBe('low');
    const m = view();
    expect([cardTrust(m, 'T1'), cardTrust(m, 'T3')]).toEqual(['low', 'low']);
    expect(m).toContain('data-jump-trust-hidden');
    expect(m).not.toContain('Your best jump');
  });
  it('the results loop reads the same carried trust (reveal and wins), only with the guide switch on', () => {
    turnOn('mirrorLoop.winsFocus');
    holdSetup(guideState({ framing: framing(), tilt: { beta: 40, gamma: 30 }, grid: { width: 2, height: 2, luma: [0, 0, 0, 0] } }));
    expect(html(h(ResultsLoop, { summary: SUMMARY }))).toContain('data-win="ohs.kneeCave"');       // guide off: not read
    turnOn('mirrorLoop.winsFocus', 'mirrorLoop.captureGuide');
    const m = html(h(ResultsLoop, { summary: SUMMARY }));
    expect(m).toContain('data-setup-trust="low"');
    expect(m).not.toContain('data-win=');
  });
  it('the wiring: the guide holds it each tick and forgets the last run\'s on mount; "Done, clear my results" forgets it', () => {
    const guide = code('components/mirror-loop/capture-guide.tsx');
    expect(guide).toMatch(/forgetSetup\(\);/);
    expect(guide).toMatch(/holdSetup\(next\);/);
    expect(code('app/play/mirror/assess/_components/results-page.tsx')).toMatch(/forgetSetup\(\);/);
  });
});

describe('the level check on an iPhone: a named button, asked from the tap, never a block', () => {
  const state = guideState({ framing: framing(), tilt: null });
  it('needed only where the browser has a request to make', () => {
    expect(motionAskNeeded({ DeviceOrientationEvent: { requestPermission: () => Promise.resolve('granted') } })).toBe(true);
    expect(motionAskNeeded({ DeviceOrientationEvent: {} })).toBe(false);       // Android, desktop: the tilt needs no asking
    expect(motionAskNeeded({})).toBe(false);
    expect(motionAskNeeded(null)).toBe(false);
  });
  it('the browser\'s request is made at once (inside the tap), and only a plain "granted" is a yes', async () => {
    const ask = vi.fn(() => Promise.resolve('granted'));
    const p = askMotion({ DeviceOrientationEvent: { requestPermission: ask } });
    expect(ask).toHaveBeenCalledTimes(1);                                       // before anything was awaited
    expect(await p).toBe('granted');
    expect(await askMotion({ DeviceOrientationEvent: { requestPermission: () => Promise.resolve('denied') } })).toBe('denied');
    expect(await askMotion({ DeviceOrientationEvent: { requestPermission: () => Promise.reject(new Error('no gesture')) } })).toBe('denied');
    expect(await askMotion({ DeviceOrientationEvent: { requestPermission: () => { throw new Error('x'); } } })).toBe('denied');
    expect(await askMotion({})).toBe('denied');
  });
  it('the button: named, a real 44 px control, with a line saying what the phone will ask; nothing where no asking is needed', () => {
    const m = html(h(LevelAsk, { win: { DeviceOrientationEvent: { requestPermission: () => Promise.resolve('granted') } } }));
    expect(m).toContain(`>${LEVEL_ASK_COPY.button}</button>`);
    expect(m).toContain(LEVEL_ASK_COPY.why);
    expect(m).toMatch(/<button type="button"[^>]*min-h-11/);
    expect(m).toContain('pointer-events-auto');
    expect(m).not.toMatch(/disabled/);
    expect(html(h(LevelAsk, { win: { DeviceOrientationEvent: {} } }))).toBe('');
    expect(html(h(LevelAsk, { win: null }))).toBe('');
  });
  it('it sits inside the guide\'s box, the guide itself still lets taps through, and a level check never read costs no trust', () => {
    const m = html(h(CaptureGuideView, { state, outline: matchOutline(null), matched: false, extra: h(LevelAsk, { win: { DeviceOrientationEvent: { requestPermission: () => Promise.resolve('denied') } } }) }));
    expect(m).toMatch(/data-guide-check="level" data-status="unknown"/);
    expect(m).toContain('data-level-ask="ask"');
    expect(m).toContain('pointer-events-none');
    expect([state.trust, state.failed, state.captureAllowed]).toEqual(['high', 0, true]);
    // without the ask (every browser that needs none) the guide has no control at all, as before
    expect(html(h(CaptureGuideView, { state, outline: matchOutline(null), matched: false }))).not.toMatch(/<button|<input/);
  });
  it('only the guide draws it, only while the level check has no reading; the guide file asks the browser for nothing itself', () => {
    const guide = code('components/mirror-loop/capture-guide.tsx');
    expect(guide).toMatch(/extra=\{levelUnread \? <LevelAsk \/> : null\}/);
    expect(guide).toMatch(/if \(!on \|\| !state\) return null;/);                // switch off: nothing drawn, the ask included
    expect(guide).not.toMatch(/requestPermission/);
    for (const f of ['app/play/mirror/assess/_components/assess-app.tsx', 'app/play/mirror/page.tsx', 'components/mirror-loop/results-loop.tsx']) expect(code(f), f).not.toMatch(/LevelAsk|askMotion|requestPermission/);
  });
});
