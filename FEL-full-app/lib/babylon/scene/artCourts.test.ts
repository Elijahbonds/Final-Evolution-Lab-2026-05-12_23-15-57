// lane/art-courts (art plan phase 5, 2026-12-04): the courts' light, varnish, glass and crowd life — the pure parts, the knobs' shipped
// values, and the wiring a source scan can hold.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ART_COURT_MODES, COURT_LIGHT, COURT_VARNISH, GLASS_BACKBOARD, VARNISH, COURT_RIM_GAIN, artCourtProbeSize, courtRimColor, isCourtActorMesh, isHoopScan, tierReaches } from './artCourts';
import { PROBE_SIZE, PHONE_PROBE_SIZE } from './VenueReflection';
import { KICKER } from './KickerLight';
import { BOARD_SLAB, BOARD_LINES, DITHER_KEEP, FRAME, PANE_GLASS, RIM_PLATE, bayer4, boardPart, glassCutGlsl, isHoopScanMesh } from '../visual/glassBackboard';
import { GLASS } from '../arena/arenaCourt';
import { HOOP_SCAN } from '../visual/meshyProps';
import { CrowdDirector, COURT_REACTIONS, FAST_START, PRIORITY, delayFor, planFor, shareFor } from '../visual/crowd/crowdReact';
import { CROWD_CLIPS } from '../visual/crowd/crowdVat';
import { CROWD_REACTIONS_ON, RAIL_CHEER, crowdMoment, crowdReact, crowdLifeState, reactionForEvent, reactionForMoment, registerStands, registerWatchers } from '../visual/crowd/crowdLife';
import { EVENT_WEIGHT, reactionFor } from '../visual/crowd/modeCrowd';
import type { Scene } from '@babylonjs/core';

const CLIP = new Map(CROWD_CLIPS.map((c) => [c.name, c]));
afterEach(() => resetFeelForTests());

describe('art-courts: the knobs', () => {
  it('ship as measured: light, varnish and glass on desktop and TV (1), the crowd reactions on; each 0 is the court as before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)?.def;
    expect(def('art.courtLight')).toBe(COURT_LIGHT);
    expect(def('art.courtVarnish')).toBe(COURT_VARNISH);
    expect(def('art.glassBackboard')).toBe(GLASS_BACKBOARD);
    expect(def('art.crowdReactions')).toBe(CROWD_REACTIONS_ON);
    expect([COURT_LIGHT, COURT_VARNISH, GLASS_BACKBOARD, CROWD_REACTIONS_ON]).toEqual([1, 1, 1, 1]);
    for (const id of ['art.courtLight', 'art.courtVarnish', 'art.glassBackboard']) expect(FEEL_KNOB_BY_ID.get(id)?.max, id).toBe(2);
  });

  it('1 reaches desktop and TV only; 2 reaches phones; 0 reaches nothing', () => {
    expect(['mobile', 'desktop', 'high'].map((t) => tierReaches(0, t as never))).toEqual([false, false, false]);
    expect(['mobile', 'desktop', 'high'].map((t) => tierReaches(1, t as never))).toEqual([false, true, true]);
    expect(['mobile', 'desktop', 'high'].map((t) => tierReaches(2, t as never))).toEqual([true, true, true]);
  });

  it('the venue capture is asked for on the four hoops courts only, 256 px on desktop, 128 on a phone at 2', () => {
    expect([...ART_COURT_MODES].sort()).toEqual(['dunk', 'dunkduel', 'onevone', 'threepoint', 'threevthree']);
    expect(artCourtProbeSize('onevone', 'desktop', 1)).toBe(PROBE_SIZE);
    expect(artCourtProbeSize('onevone', 'mobile', 1)).toBe(0);
    expect(artCourtProbeSize('threevthree', 'mobile', 2)).toBe(PHONE_PROBE_SIZE);
    expect(artCourtProbeSize('tennis', 'desktop', 2)).toBe(0);
    expect(artCourtProbeSize(null, 'desktop', 2)).toBe(0);
    expect(artCourtProbeSize('dunk', 'desktop', 0)).toBe(0);
  });

  it('the rim light takes the place\'s own key colour, the mood\'s kicker at Venice; it lights the ball only', () => {
    expect(courtRimColor('#FFD9A0', 'goldenHour')).toBe('#FFD9A0');
    expect(courtRimColor(undefined, 'goldenHour')).toBe(KICKER.goldenHour.color);
    expect(isCourtActorMesh('meshy_hoop_0_Mesh_0')).toBe(false);   // measured: the rim light took orange out of the rim
    expect(isCourtActorMesh('meshy_ball-basketball_Sphere')).toBe(true);
    expect(isCourtActorMesh('meshy_ball-soccer_x')).toBe(false);
    expect(isCourtActorMesh('rim')).toBe(false);
    expect(isHoopScan('meshy_hoop_1_Mesh_0')).toBe(true); expect(isHoopScan('meshy_ball-basketball_x')).toBe(false);
    expect(COURT_RIM_GAIN).toBeGreaterThan(0); expect(COURT_RIM_GAIN).toBeLessThanOrEqual(1);
    expect(VARNISH.intensity).toBeGreaterThan(0); expect(VARNISH.roughness).toBeLessThan(0.2);
  });
});

describe('art-courts: the glass board', () => {
  it('the pane is the Physics Arena\'s glass, value for value', () => {
    expect({ ...PANE_GLASS }).toEqual({ ...GLASS });
  });

  it('the cut: the frame, the rim\'s plate and everything outside the slab stay; the paint is drawn; the rest is glass', () => {
    const S = BOARD_SLAB, z = 0.1;
    expect(boardPart(0, 1.5, z)).toBe('outside');                       // the pole
    expect(boardPart(0, HOOP_SCAN.rimY, 0.5)).toBe('outside');           // the ring (in front of the slab)
    expect(boardPart(S.x0 + FRAME / 2, 3.3, z)).toBe('frame');
    expect(boardPart(0, RIM_PLATE.yTop - 0.05, z)).toBe('plate');
    expect(boardPart(0, BOARD_LINES.squareY0 + BOARD_LINES.line / 2, z)).toBe('paint');   // the square's bottom line, behind the rim
    expect(boardPart(BOARD_LINES.squareW / 2 - 0.01, 3.2, z)).toBe('paint');
    expect(boardPart(S.x1 - FRAME - 0.01, 3.3, z)).toBe('paint');          // the border inside the frame
    expect(boardPart(0, 3.15, z)).toBe('glass');                          // inside the square
    expect(boardPart(0.7, 3.3, z)).toBe('glass');
    expect(boardPart(0.7, 3.3, S.z1 + 0.01)).toBe('outside');             // the ring's back (z 0.15) is never cut
    expect(S.z1).toBeLessThan(0.15);
    // the square's bottom line sits on the ring's height: the rim keeps a painted line behind its back half
    expect(BOARD_LINES.squareY0).toBeCloseTo(HOOP_SCAN.rimY, 6);
  });

  it('the GLSL carries the same numbers', () => {
    const g = glassCutGlsl();
    for (const v of [BOARD_SLAB.x0 + FRAME, BOARD_SLAB.y1 - FRAME, BOARD_SLAB.z1, RIM_PLATE.halfW, BOARD_LINES.squareY0, DITHER_KEEP]) expect(g).toContain(String(v));
    expect(g).toContain('discard');
    expect(g).toMatch(/#ifdef ART_GLASS_DITHER[\s\S]*#else[\s\S]*discard/);
  });

  it('the phone screen-door keeps 3 pixels in every 4×4 block, spread (an ordered dither)', () => {
    for (const [ox, oy] of [[0, 0], [4, 8], [13, 3]]) {
      let kept = 0; const vals = new Set<number>();
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = bayer4(ox + x, oy + y); vals.add(+v.toFixed(4)); if (v < DITHER_KEEP) kept++; }
      expect(vals.size, `${ox},${oy}`).toBe(16);
      expect(kept).toBe(3);
    }
  });

  it('only the hoop scan\'s copies are glazed', () => {
    expect(isHoopScanMesh({ name: 'meshy_hoop_0_Mesh_0', material: {} })).toBe(true);
    expect(isHoopScanMesh({ name: 'meshy_hoop_0_Mesh_0' })).toBe(false);
    expect(isHoopScanMesh({ name: 'hoops_glass_0', material: {} })).toBe(false);
  });
});

describe('art-courts: the crowd\'s eight reactions', () => {
  it('the four new plans chain postures from the ten baked clips and end where they started', () => {
    for (const kind of COURT_REACTIONS) for (const posture of ['seated', 'standing'] as const) for (const reduced of [false, true]) {
      let p = posture;
      const plan = planFor(kind, posture, reduced, 1);
      expect(plan.length, kind).toBeGreaterThan(0);
      for (const s of plan) { const c = CLIP.get(s.clip)!; expect(c, s.clip).toBeTruthy(); expect(c.from, `${kind}/${posture}/${reduced}: ${s.clip}`).toBe(p); p = c.to; expect(Number.isFinite(s.seconds)).toBe(true); }
      expect(p, `${kind}/${posture}/${reduced}`).toBe(posture);
      if (reduced) { const clips = plan.map((s) => s.clip); expect(clips).not.toContain('rise'); expect(clips).not.toContain('stand_cheer'); expect(shareFor(kind, 1, true)).toBeCloseTo(shareFor(kind, 1, false) / 3, 9); }
    }
  });

  it('each reads as its play: a make claps in place, a dunk gets up, a block is the "ohh", a buzzer brings everyone up', () => {
    expect(planFor('make', 'seated', false, 1).map((s) => s.clip)).toEqual(['sit_clap']);
    expect(planFor('dunk', 'seated', false, 1).map((s) => s.clip)).toEqual(['rise', 'stand_cheer', 'sit_down']);
    expect(planFor('block', 'seated', false, 1).map((s) => s.clip)).toEqual(['rise', 'stand_groan', 'sit_down']);
    expect(planFor('buzzer', 'seated', false, 1).map((s) => s.clip)).toEqual(['rise', 'stand_cheer', 'sit_down']);
    expect(shareFor('buzzer', 0.2, false)).toBe(1);
    expect(shareFor('dunk', 1, false)).toBeGreaterThan(shareFor('make', 1, false));
    expect(PRIORITY.dunk).toBeGreaterThan(PRIORITY.make); expect(PRIORITY.finish).toBeGreaterThan(PRIORITY.buzzer);
  });

  it('they start fast: the first fans inside 0.25 s, a buzzer with no ripple; the first four kinds keep their timing', () => {
    for (const kind of COURT_REACTIONS) {
      const T = FAST_START[kind]!;
      expect(T.jitter0, kind).toBeLessThan(0.25);
      for (let fan = 0; fan < 50; fan++) expect(delayFor(fan, 3, 0, false, kind)).toBeLessThanOrEqual(T.jitter0 + T.jitter);
    }
    expect(delayFor(7, 2, 1, false, 'buzzer')).toBe(delayFor(7, 2, 0, false, 'buzzer'));
    expect(delayFor(7, 2, 1, false)).toBe(delayFor(7, 2, 1, false, undefined));
    expect(delayFor(7, 2, 0.5, false, 'cheer')).toBe(delayFor(7, 2, 0.5, false));   // cheer has no fast timing: as before
  });

  it('the director runs a new reaction to its end and back to idle', () => {
    const d = new CrowdDirector(Array.from({ length: 30 }, (_, i) => ({ home: 'seated' as const, along: i / 29 })));
    expect(d.react('buzzer', 1, 0, false)).toBe(30);
    let t = 0; const seen = new Set<string>();
    while (t < 12) { t += 1 / 30; for (const c of d.tick(t)) seen.add(c.clip); }
    expect([...seen]).toEqual(expect.arrayContaining(['rise', 'stand_cheer', 'sit_down', 'sit_idle']));
    for (let i = 0; i < d.size; i++) expect(d.clipOf(i)).toBe('sit_idle');
  });
});

describe('art-courts: the crowds hear the plays', () => {
  it('the mic\'s calls name the play (a sub-kind falls back to its family)', () => {
    expect(reactionForMoment('game.make')?.kind).toBe('make');
    expect(reactionForMoment('three.make.money')).toEqual({ kind: 'make', strength: 0.9 });
    expect(reactionForMoment('game.three.corner')?.kind).toBe('make');
    expect(reactionForMoment('game.poster')).toEqual({ kind: 'dunk', strength: 1 });
    expect(reactionForMoment('dunk.make', 2)?.strength).toBe(1);
    expect(reactionForMoment('game.block')?.kind).toBe('block');
    expect(reactionForMoment('three.buzzer')?.kind).toBe('buzzer');
    for (const m of ['game.miss', 'game.rival.make', 'crowd.erupt', 'filler.crowd', 'coach.praise', 'game']) expect(reactionForMoment(m), m).toBeNull();
  });

  it('the meter\'s reports with the knob on: the same sizes, the kind of play named', () => {
    for (const kind of Object.keys(EVENT_WEIGHT) as (keyof typeof EVENT_WEIGHT)[]) {
      const old = reactionFor({ kind }), now = reactionForEvent({ kind }, EVENT_WEIGHT[kind]);
      expect(!!now, kind).toBe(!!old);
    }
    expect(reactionForEvent({ kind: 'posterize' }, 22)?.kind).toBe('dunk');
    expect(reactionForEvent({ kind: 'block' }, 15)?.kind).toBe('block');
    expect(reactionForEvent({ kind: 'big_make' }, 8)?.kind).toBe('make');
    expect(reactionForEvent({ kind: 'miss' }, -6)?.kind).toBe('groan');
  });

  it('the registry: the stands and the rail hear a play with the knob on, nothing with it off', () => {
    const scene = {} as Scene;
    const got: string[] = []; let cheers = 0;
    const off1 = registerStands(scene, { react: (k) => { got.push(k); } });
    const off2 = registerWatchers(scene, { cheer: () => { cheers++; } });
    crowdMoment(scene, 'game.dunk');
    expect(got).toEqual(['dunk']); expect(cheers).toBe(1);
    crowdMoment(scene, 'game.miss');
    expect(got).toEqual(['dunk']);
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.crowdReactions', 0);
    crowdMoment(scene, 'game.block');
    expect(got).toEqual(['dunk']); expect(cheers).toBe(1);
    expect(crowdReact(scene, { kind: 'groan', strength: 1 })).toBe(1);   // the rail does not groan
    off1(); off2();
    expect(crowdLifeState(scene)).toMatchObject({ stands: 0, watchers: 0 });
    expect(RAIL_CHEER.groan).toBeUndefined();
  });

  it('wired where the plays are: the mic says the moment, the meter feeds the stands, the Venice rail registers', () => {
    const mic = readFileSync('lib/babylon/audio/mic/ModeMic.ts', 'utf8');
    expect(mic).toMatch(/say\(ev: MicEvent\): void \{\s*if \(this\.disposed\) return;\s*crowdMoment\(this\.ctx\?\.scene, ev\.moment, ev\.tier\)/);
    expect(readFileSync('lib/babylon/visual/crowd/modeCrowd.ts', 'utf8')).toMatch(/registerStands\(ctx\.scene, crowd\)/);
    expect(readFileSync('lib/babylon/nexus/veniceBoardwalk.ts', 'utf8')).toMatch(/registerWatchers\(scene, rail\)/);
    expect(readFileSync('lib/babylon/scene/LightRig.ts', 'utf8')).toMatch(/mountArtCourts\(scene, tier, mood/);
  });
});

describe('art-courts: the other sports\' stands are untouched', () => {
  it('only the hoops stands get the named reactions', async () => {
    const { HOOPS_CROWDS } = await import('../visual/crowd/modeCrowd');
    expect([...HOOPS_CROWDS].sort()).toEqual(['dunk', 'dunkduel', 'threepoint']);
    expect(readFileSync('lib/babylon/visual/crowd/modeCrowd.ts', 'utf8')).toMatch(/hoops && crowdReactionsOn\(\) \? reactionForEvent/);
  });
});
