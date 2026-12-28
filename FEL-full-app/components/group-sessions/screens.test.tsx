// GROUP-SESSIONS (2026-12-26): the two screens, server-rendered from a real simulated session. What they must say and
// what they must never draw: a coach line that is still a placeholder, a picture of anyone, a typed message.
import { describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { simSession } from '@/lib/group-sessions/sim';
import { PLACEHOLDER } from '@/lib/group-sessions/template';
import { STATION_CIRCUIT as T } from '@/lib/group-sessions/templates/stationCircuit';
import { buildTimeline } from '@/lib/group-sessions/timeline';
import { AthleteScreen } from './athlete-view';
import { CoachBoard } from './coach-board';

const NAMES = { a1: 'Ari', a2: 'Bo', a3: 'Cam', a4: 'Dee', a5: 'Eli', a6: 'Fay', a7: 'Gus', a8: 'Hana' };
function at(sec: number) {
  const sim = simSession({ template: T, seed: 3, coachScores: true, coach: { mode: 'graded', bests: {}, invited: NAMES } });
  for (const id of Object.keys(NAMES)) sim.add(id);
  sim.run(500); sim.coach.start(); sim.run(500 + sec * 1000, 100);
  return sim;
}
const coach = (sim: ReturnType<typeof at>, showSlots = false) => renderToStaticMarkup(h(CoachBoard, { template: T, view: sim.coach.view(), session: sim.coach, showSlots }));
const athlete = (sim: ReturnType<typeof at>, who: string, showSlots = false) => renderToStaticMarkup(h(AthleteScreen, { template: T, view: sim.athletes.get(who)!.session.view(), readPose: () => null, onShout: () => {}, showSlots }));

describe('the group session screens', () => {
  const mid = at(95);   // block 1, the second visit, 25 s into the work

  it('the coach board: eight tiles, the clock, where the session is, and hold / skip / end', () => {
    const html = coach(mid);
    expect(html.match(/data-gs-tile=/g)).toHaveLength(8);
    for (const n of Object.values(NAMES)) expect(html).toContain(n);
    expect(html).toContain('data-gs-clock');
    expect(html).toContain('Block 1 of 2: Strength and conditioning');
    expect(html).toContain('Round 1 of 5');
    for (const w of ['Hold', 'Skip', 'End']) expect(html).toContain(`>${w}</button>`);
    expect(html).toContain('Not scored');          // whoever is at mountain climbers
    expect(html).toContain('Band Good Morning');
  });

  it('the athlete screen: the station, the count the camera graded, the next station, the round\'s board and the five shout-outs', () => {
    const html = athlete(mid, 'a2');               // slot 1, step 1: the hip hinge
    expect(html).toContain('Band Good Morning');
    expect(html).toContain('clean reps');
    expect(html).toContain('data-gs-count');
    expect(html).toContain('Next: <span class="text-white">Bodyweight Walking Lunge</span>');
    expect(html).toContain('(You)');
    expect(html.match(/aria-label="(Fire|Clap|Strong|Hundred|GOAT)"/g)).toHaveLength(5);
    // someone at the station that is not scored is told so, and shown no number
    const none = athlete(mid, 'a4');               // slot 3, step 1: mountain climbers
    expect(none).toContain('Mountain Climbers');
    expect(none).toContain('Not scored');
    expect(none).not.toContain('data-gs-count');
  });

  it('NO coach line is drawn while it is a placeholder; the dev harness alone marks where each will go', () => {
    for (const html of [coach(mid), athlete(mid, 'a2')]) { expect(html).not.toContain(PLACEHOLDER); expect(html).not.toContain('coach line'); }
    expect(coach(mid, true)).toContain('[PLACEHOLDER] coach line: work');
    expect(athlete(mid, 'a2', true)).toContain('[PLACEHOLDER] coach line: station-hinge');
  });

  // OWNER, 2026-12-28: "Yes, I see each athlete's video on my board". This test used to be 'nothing on either screen
  // can show a picture of anyone or take typed words', and its source scan refused MediaStream and <video in every
  // file of this folder. OLD -> NEW: the coach's board may now hold one picture element per athlete, in video-tile.tsx
  // only, drawn only while that athlete agreed. Everything else it pinned still holds and is pinned here: a session
  // nobody agreed video in draws no picture at all; the ATHLETE's screen can never show one; no file opens a camera
  // (getUserMedia), draws an image or takes typed words.
  it('with no video agreed neither screen shows a picture of anyone; the athlete\'s screen never can; nothing takes typed words', () => {
    for (const html of [coach(mid), athlete(mid, 'a2')]) expect(html).not.toMatch(/<video|<img|<input|<textarea|contenteditable/);
    const dir = join(process.cwd(), 'components/group-sessions');
    const withPicture: string[] = [];
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.test.tsx')) continue;
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/getUserMedia|<img|<input|<textarea/);
      if (/<video/.test(src)) withPicture.push(f);
    }
    expect(withPicture).toEqual(['video-tile.tsx']);
    // the athlete's screen, and everything it draws with, has no picture element and never touches a stream
    for (const f of ['athlete-view.tsx', 'recap-panel.tsx', 'skeleton-tile.tsx', 'words.ts']) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/MediaStream|<video|video-tile|VideoTile|srcObject/);
    }
    expect(readFileSync(join(dir, 'video-tile.tsx'), 'utf8')).toContain(' muted ');
  });

  describe('video (owner, 2026-12-28): the coach sees an athlete only while that athlete agreed', () => {
    const stream = {} as MediaStream;
    const board = (video: Record<string, { video: boolean; videoOffered: boolean }>, streamOf: (id: string) => MediaStream | null = () => stream) => {
      const view = mid.coach.view();
      return renderToStaticMarkup(h(CoachBoard, { template: T, session: mid.coach, streamOf, view: { ...view, tiles: view.tiles.map((t) => ({ ...t, ...(video[t.athleteId] ?? {}) })) } }));
    };
    const tile = (html: string, id: string) => html.split('data-gs-tile=').find((part) => part.startsWith(`"${id}"`)) ?? '';

    it('a tile is the camera picture for the athlete who agreed, and the stick figure for everyone else', () => {
      const html = board({ a2: { video: true, videoOffered: true } });
      expect(html.match(/<video/g)).toHaveLength(1);
      expect(tile(html, 'a2')).toContain('<video');
      expect(tile(html, 'a2')).toContain('muted');
      expect(tile(html, 'a2')).not.toContain('<canvas');
      for (const id of ['a1', 'a3', 'a4']) { expect(tile(html, id)).not.toContain('<video'); expect(tile(html, id)).toContain('<canvas'); }
    });

    it('a stream that is there WITHOUT the agreement is never drawn; an agreement with no stream yet is the stick figure', () => {
      expect(board({})).not.toContain('<video');                                              // streams for all eight, nobody agreed
      expect(board({ a2: { video: false, videoOffered: true } })).not.toContain('<video');    // asked, not agreed
      expect(board({ a2: { video: true, videoOffered: true } }, () => null)).not.toContain('<video');
    });

    it('an athlete the door did not allow (under 18, age unknown) is never drawn, whatever else the tile says', () => {
      expect(board({ a2: { video: true, videoOffered: false } })).not.toContain('<video');
    });

    const phone = (video: Partial<ReturnType<typeof mid.athletes.get>> | object, withHandlers = true) => renderToStaticMarkup(h(AthleteScreen, {
      template: T, view: { ...mid.athletes.get('a2')!.session.view(), video: { offered: false, coachAsks: false, mine: false, on: false, ask: false, ...video } },
      readPose: () => null, onShout: () => {}, ...(withHandlers ? { onVideo: () => {}, onVideoNotNow: () => {} } : {}),
    }));

    it('the athlete is asked once, with two answers; no picture of anyone is on their screen at any point', () => {
      const html = phone({ offered: true, coachAsks: true, ask: true });
      expect(html).toContain('data-gs-video-ask');
      expect(html).toContain('Your coach would like to see you on camera.');
      expect(html).toContain('>Turn on video</button>');
      expect(html).toContain('>Not now</button>');
      expect(html).not.toMatch(/<video|<img/);
    });

    it('while their camera is going to the coach the screen says so and "Stop video" is one tap away', () => {
      const html = phone({ offered: true, coachAsks: true, mine: true, on: true });
      expect(html).toContain('data-gs-video-state="on"');
      expect(html).toContain('Camera on: your coach can see you');
      expect(html).toContain('>Stop video</button>');
      expect(html).not.toContain('data-gs-video-ask');
      expect(html).not.toMatch(/<video|<img/);
    });

    it('after "Not now" the question is gone and they can still turn it on', () => {
      const html = phone({ offered: true, coachAsks: true });
      expect(html).not.toContain('data-gs-video-ask');
      expect(html).toContain('data-gs-video-state="off"');
      expect(html).toContain('>Turn on video</button>');
    });

    it('an athlete who may not be asked, or whose coach did not ask, sees nothing about video', () => {
      for (const html of [phone({}), phone({ offered: true }), phone({ offered: true, coachAsks: true, ask: true }, false)]) expect(html).not.toMatch(/data-gs-video|video/i);
    });
  });

  it('every button is at least 44 px on both sides', () => {
    for (const html of [coach(mid), athlete(mid, 'a2')]) {
      const buttons = html.match(/<button[^>]*>/g) ?? [];
      expect(buttons.length).toBeGreaterThan(4);
      for (const b of buttons) expect(b, b).toMatch(/min-h-(11|24)\b/);
    }
  });

  it('the recap: standings in clean reps, the best at each measured station, attendance; a first mark is never called a best', () => {
    const sim = at(buildTimeline(T).totalMs / 1000 + 3);
    const c = coach(sim);
    expect(c).toContain('data-gs-recap');
    expect(c).toContain('Session recap');
    expect(c).toContain('Rocket Jump');
    expect(c).toContain('55 of 55 stations');
    const a = athlete(sim, 'a2');
    expect(a).toContain('Bo (You)');
    expect(a).toContain('First mark');
    expect(a).not.toContain('was ');               // nothing was on record, so nothing was "beaten"
    expect(a).toContain('Whole session');
  });
});
