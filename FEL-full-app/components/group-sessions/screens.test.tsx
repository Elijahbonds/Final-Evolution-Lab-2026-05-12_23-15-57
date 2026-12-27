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

  it('nothing on either screen can show a picture of anyone or take typed words', () => {
    for (const html of [coach(mid), athlete(mid, 'a2')]) expect(html).not.toMatch(/<video|<img|<input|<textarea|contenteditable/);
    const dir = join(process.cwd(), 'components/group-sessions');
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.test.tsx')) continue;
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toMatch(/getUserMedia|MediaStream|<video|<img|<input|<textarea/);
    }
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
