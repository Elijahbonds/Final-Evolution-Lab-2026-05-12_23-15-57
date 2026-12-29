// GROUP-SESSIONS (2026-12-29): what this phase added to the two screens, server-rendered from a real simulated session:
// the station's demo (between sets only), the neutral fallback, the coach's start-screen choice that starts ticked, the
// live page pieces drawing nothing while switched off. screens.test.tsx is unchanged and still holds everything it held.
import { describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

// the library's stage is megabytes of Babylon: here it is a marked box that says what it was handed
vi.mock('next/dynamic', () => ({ default: () => (p: { clip: string | null; view: string; hold?: number | null }) => h('div', { 'data-stage-clip': p.clip, 'data-stage-view': p.view, 'data-stage-hold': String(p.hold) }) }));

import { GROUP_ASK_VIDEO_AT_START } from '@/lib/group-sessions/coachRoom';
import { simSession } from '@/lib/group-sessions/sim';
import { GROUP_SESSIONS_ON } from '@/lib/group-sessions/switches';
import { stationsOf } from '@/lib/group-sessions/template';
import { STATION_CIRCUIT as T } from '@/lib/group-sessions/templates/stationCircuit';
import { AthleteLive } from './athlete-live';
import { AthleteScreen } from './athlete-view';
import { CoachBoard } from './coach-board';
import { CoachLive } from './coach-live';
import { DEMO_W, StationDemo } from './station-demo';
import { LIVE_W } from './words';

const NAMES = { a1: 'Ari', a2: 'Bo', a3: 'Cam', a4: 'Dee', a5: 'Eli', a6: 'Fay', a7: 'Gus', a8: 'Hana' };
function at(sec: number, coach: object = {}) {
  const sim = simSession({ template: T, seed: 3, coachScores: true, coach: { mode: 'graded', bests: {}, invited: NAMES, ...coach } });
  for (const id of Object.keys(NAMES)) sim.add(id, undefined, { adult: ['a1', 'a2'].includes(id) });
  sim.run(500);
  if (sec > 0) { sim.coach.start(); sim.run(500 + sec * 1000, 100); }
  return sim;
}
const stations = stationsOf(T);
const demo = (s: { id: string }) => h('div', { 'data-test-demo': s.id });
const athlete = (sim: ReturnType<typeof at>, who: string, props: object = {}) => renderToStaticMarkup(h(AthleteScreen, { template: T, view: sim.athletes.get(who)!.session.view(), readPose: () => null, onShout: () => {}, ...props }));

describe('the station\'s demo on the athlete\'s screen (plan section 16)', () => {
  const working = at(95);   // block 1, the second visit, 25 s into the work
  const moving = at(55);    // the first move: 5 s into the 20 s to the next station
  const waiting = at(0);

  it('while the athlete is WORKING the card is their own figure alone, demo handed in or not', () => {
    const html = athlete(working, 'a2', { renderDemo: demo });
    expect(html).not.toContain('data-test-demo');
    expect(html).not.toContain('data-gs-demo-box');
    expect(html).toBe(athlete(working, 'a2'));                 // exactly the screen as it was
  });

  it('while the group MOVES the card shows the demo of the station they are going to, beside their own figure', () => {
    const view = moving.athletes.get('a2')!.session.view();
    expect(view.at.seg.kind).toBe('rotate');
    const html = athlete(moving, 'a2', { renderDemo: demo });
    expect(html).toContain('data-gs-demo-box');
    expect(html).toContain(`data-test-demo="${stations[view.stationIdx!].id}"`);
    expect(html).toContain(stations[view.stationIdx!].name);
    expect(html.match(/<canvas/g)).toHaveLength(1);            // their own stick figure is still there
  });

  it('get ready and waiting to start show it too; with no demo handed in nothing changes anywhere', () => {
    expect(athlete(at(4), 'a1', { renderDemo: demo })).toContain('data-test-demo="squat"');
    expect(athlete(waiting, 'a1', { renderDemo: demo })).toContain('data-test-demo="squat"');
    for (const sim of [working, moving, waiting]) expect(athlete(sim, 'a2')).not.toMatch(/data-gs-demo|data-test-demo/);
  });

  it('the page\'s own line goes under the clock when one is handed in, and only then', () => {
    expect(athlete(working, 'a2', { banner: h('p', { 'data-test-banner': '1' }, 'x') })).toContain('data-test-banner');
    expect(athlete(working, 'a2')).not.toContain('data-test-banner');
  });
});

describe('the demo itself: the library\'s stage, or a neutral fallback', () => {
  it('a station with a loop hands the library\'s stage that loop, on the Demo view', () => {
    const html = renderToStaticMarkup(h(StationDemo, { station: stations[0] }));
    expect(html).toContain('data-gs-demo="loading"');
    expect(html).toContain('data-stage-clip="ex_squat"');
    expect(html).toContain('data-stage-view="demo"');
    expect(html).toContain(`>${DEMO_W.tag}<`);
    expect(html).not.toContain(DEMO_W.none);
  });

  it('a station with no loop shows its name and one plain line, never an empty box and never another movement', () => {
    const none = { ...stations[0], id: 'x', libraryId: 'not-a-library-entry', name: 'Made-up Station' };
    const html = renderToStaticMarkup(h(StationDemo, { station: none }));
    expect(html).toContain('data-gs-demo="none"');
    expect(html).toContain('Made-up Station');
    expect(html).toContain(DEMO_W.none);
    expect(html).not.toContain('data-stage-clip');
  });

  it('its words are the exercise library\'s own, not new ones', () => {
    const lib = readFileSync('components/library/library-demo.tsx', 'utf8');
    expect(lib).toContain(`demo: '${DEMO_W.tag}'`);
    expect(lib).toContain(DEMO_W.none);
    expect(lib).toContain(DEMO_W.off);
  });
});

describe('the coach\'s start screen: "Ask to see athletes on camera" starts ticked (owner, 2026-12-28)', () => {
  const lobby = at(0, { videoEligible: { a1: true, a2: true }, askVideo: GROUP_ASK_VIDEO_AT_START });
  const board = (sim: ReturnType<typeof at>, props: object = {}) => renderToStaticMarkup(h(CoachBoard, { template: T, view: sim.coach.view(), session: sim.coach, ...props }));

  it('before Start the choice is a switch that says where it stands, in the 1-to-1 start screen\'s form; it is ticked', () => {
    const html = board(lobby, { askingVideo: true });
    expect(html).toContain('data-gs-ask-start="1"');
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Ask to see athletes on camera: yes');
    expect(html).not.toContain('data-gs-ask-video');           // the running session's button is not there yet
    const off = board(lobby, { askingVideo: false });
    expect(off).toContain('data-gs-ask-start="0"');
    expect(off).toContain('Ask to see athletes on camera: no');
    expect(html).not.toMatch(/<input|<textarea/);
  });

  it('the ticked choice has asked the adults and nobody else, before anyone pressed anything', () => {
    expect(lobby.athletes.get('a1')!.session.view().video).toMatchObject({ coachAsks: true, ask: true });
    expect(lobby.athletes.get('a3')!.session.view().video).toEqual({ offered: false, coachAsks: false, mine: false, on: false, ask: false });
  });

  it('nobody on the list may be asked: no choice is drawn; the page can say so before anyone has joined', () => {
    const none = at(0);
    expect(board(none, { askingVideo: false })).not.toMatch(/data-gs-ask/);
    expect(board(none, { askingVideo: false, canAskVideo: false })).not.toMatch(/data-gs-ask/);
    expect(board(none, { askingVideo: true, canAskVideo: true })).toContain('data-gs-ask-start="1"');
    expect(board(none)).not.toMatch(/data-gs-ask/);            // a caller that passes nothing (every caller before today)
  });

  it('once the session runs the choice is the board\'s button, as before', () => {
    const mid = at(95, { videoEligible: { a1: true }, askVideo: true });
    const html = board(mid, { askingVideo: true });
    expect(html).toContain('data-gs-ask-video');
    expect(html).toContain('>Stop asking for video</button>');
    expect(html).not.toContain('data-gs-ask-start');
  });

  it('the switch is at least 44 px', () => {
    const b = (board(lobby, { askingVideo: true }).match(/<button[^>]*data-gs-ask-start[^>]*>/) ?? [''])[0];
    expect(b).toMatch(/min-h-11\b/);
    expect(b).toMatch(/min-w-11\b/);
  });
});

describe('the live page pieces are switched off', () => {
  it('group sessions ship off', () => { expect(GROUP_SESSIONS_ON).toBe(0); });

  it('with the switch off they draw nothing and make nothing, whatever they are handed', () => {
    let opened = 0;
    const open = (() => { opened++; throw new Error('a link was opened while switched off'); }) as never;
    expect(renderToStaticMarkup(h(AthleteLive, { template: T, athleteId: 'a1', open, adult: true }))).toBe('');
    expect(renderToStaticMarkup(h(CoachLive, { template: T, invited: NAMES, adults: { a1: true }, open }))).toBe('');
    expect(renderToStaticMarkup(h(AthleteLive, { template: T, athleteId: 'a1', open: null }))).toBe('');
    expect(renderToStaticMarkup(h(CoachLive, { template: T, invited: NAMES, open: null }))).toBe('');
    expect(opened).toBe(0);
  });

  it('the athlete\'s page opens no camera of its own and draws no picture; the camera is the app\'s one owner', () => {
    const page = readFileSync('components/group-sessions/athlete-live.tsx', 'utf8');
    expect(page).not.toMatch(/getUserMedia|<video|<img|MediaStream|srcObject|VideoTile/);
    const cam = readFileSync('lib/group-sessions/poseCamera.ts', 'utf8').replace(/\/\/.*$/gm, '');
    expect(cam).not.toMatch(/getUserMedia|getDisplayMedia|MediaRecorder|captureStream/);
    expect(cam).toContain('poseService()');
    expect(cam).toContain('.clone()');                         // the link gets a copy; stopping it leaves the reader's own
    for (const f of ['athletePhone.ts', 'cameraLoop.ts', 'coachRoom.ts', 'fakeCamera.ts', 'stationDemo.ts']) {
      expect(readFileSync(`lib/group-sessions/${f}`, 'utf8'), f).not.toMatch(/getUserMedia|MediaRecorder|captureStream|localStorage|sessionStorage|indexedDB|fetch\(/);
    }
  });

  it('the three new lines on the live page are plain labels and say nothing about consent', () => {
    expect(Object.values(LIVE_W)).toEqual(['Camera off: reps are not counted', 'Start camera', 'The camera did not start']);
  });
});
