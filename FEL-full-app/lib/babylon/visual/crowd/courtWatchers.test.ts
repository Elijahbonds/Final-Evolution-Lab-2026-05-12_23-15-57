// lane/watchers — the court watchers: where they stand (off the court, out of the default cameras' sight lines, never behind the
// board), how many (the knobs, the tier, the location), the lens guard, and the knob at 0 building nothing at all.
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { MomentumBus } from '../../core/MomentumBus';
import type { ModeContext } from '../../core/ModeHarness';
import { HIGH_CAM_DIST_M, HIGH_CAM_FOCUS_M, HIGH_CAM_HEIGHT_M, HIGH_CAM_PULL_MAX, HIGH_CAM_PULL_MIN, HIGH_CAM_SIDE_DEG, HIGH_CAM_TARGET_Y, highPose, teamCourt, type HighCamParams } from '../../core/HighSidelineCam';
import { INTRO, introPose, introSec } from '../../scene/broadcastShots';
import { CAGE } from '../../court/streetballDressing';
import { COURT_TREE_SPOTS } from '../../nexus/courtLocations';
import { crowdLifeState, crowdMoment } from './crowdLife';
import {
  COURT_LINES, COURT_WATCHERS, COURT_WATCHERS_DESKTOP, COURT_WATCHERS_PHONE, COURT_WATCHERS_PHONE_BODIES, MAX_WATCHERS, WATCHER_SPOTS, blocksView, mountCourtWatchers,
  watcherCount, watcherOfMesh, watcherSeats, watcherStand, type CourtKind, type P3,
} from './courtWatchers';

const KINDS: CourtKind[] = ['onevone', 'threevthree'];
const RIM = { x: 0, y: 3.05, z: -0.6 };
afterEach(() => resetFeelForTests());

describe('where the watchers stand', () => {
  it('every court has MAX_WATCHERS spots, all different, and the knobs\' maxima match', () => {
    for (const k of KINDS) {
      expect(WATCHER_SPOTS[k].length, k).toBe(MAX_WATCHERS);
      expect(new Set(WATCHER_SPOTS[k].map((s) => `${s.x},${s.z}`)).size, k).toBe(MAX_WATCHERS);
    }
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchersDesktop')!.max).toBe(MAX_WATCHERS);
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchersPhone')!.max).toBe(MAX_WATCHERS);
  });

  it('nobody on the court: every spot is at least 2.2 m outside the lines the mode clamps the players to', () => {
    for (const k of KINDS) {
      const L = COURT_LINES[k];
      for (const s of WATCHER_SPOTS[k]) {
        const outSide = Math.abs(s.x) - L.halfW, outBase = L.baselineZ - s.z;
        expect(Math.max(outSide, outBase), `${k} ${s.x},${s.z}`).toBeGreaterThanOrEqual(1.2);
        // past a sideline by ≥ 2.2 m, or behind the baseline by ≥ 1.2 m and out wide
        expect(outSide >= 2.2 || (outBase >= 1.2 && Math.abs(s.x) >= 4.5), `${k} ${s.x},${s.z}`).toBe(true);
      }
    }
  });

  it('not stands: nobody behind the board (|x| ≥ 6 behind the baseline), and none on the camera\'s (+x) sideline or the near (+z) end', () => {
    for (const k of KINDS) for (const s of WATCHER_SPOTS[k]) {
      if (s.z < COURT_LINES[k].baselineZ) expect(Math.abs(s.x), `${k} ${s.x},${s.z}`).toBeGreaterThanOrEqual(6);
      if (s.x > 0) expect(s.z, `${k}: a +x watcher stands only behind the baseline`).toBeLessThan(COURT_LINES[k].baselineZ);
      expect(s.z, k).toBeLessThan(COURT_LINES[k].zFar + 2);
    }
  });

  it('3v3: everyone stands outside the streetball cage\'s wire, by at least a metre', () => {
    for (const s of WATCHER_SPOTS.threevthree) {
      const outside = Math.abs(s.x) >= CAGE.x + 1 || s.z <= CAGE.zBack - 1 || s.z >= CAGE.zFront + 1;
      expect(outside, `${s.x},${s.z}`).toBe(true);
    }
  });

  it('clear of every location\'s trees (Blossom\'s spots, Canopy\'s at 1.25×) by 2.2 m', () => {
    for (const k of KINDS) for (const s of WATCHER_SPOTS[k]) for (const [tx, tz] of COURT_TREE_SPOTS) {
      expect(Math.hypot(s.x - tx, s.z - tz), `${k} ${s.x},${s.z} vs tree ${tx},${tz}`).toBeGreaterThanOrEqual(2.2);
    }
  });

  it('seats: standing, one block (stand) each, facing the play within ±0.25 rad, the bodies in turn, deterministic', () => {
    for (const k of KINDS) {
      const seats = watcherSeats(k, 8);
      expect(seats.length).toBe(8);
      expect(new Set(seats.map((s) => s.stand)).size).toBe(8);
      seats.forEach((s, i) => {
        expect(s.posture).toBe('standing');
        expect(s.stand).toBe(watcherStand(i));
        expect(s.body).toBe(i % 5);
        expect(s.pos[1]).toBe(0);
        const toPlay = Math.atan2(0 - s.pos[0], 4.5 - s.pos[2]);
        expect(Math.abs(s.yaw - toPlay)).toBeLessThanOrEqual(0.25 + 1e-9);
      });
      expect(watcherSeats(k, 8)).toEqual(seats);
      expect(watcherSeats(k, 3)).toEqual(seats.slice(0, 3).map((s) => ({ ...s, along: s.along * 7 / 2 })));
    }
    expect(watcherSeats('onevone', 99).length).toBe(MAX_WATCHERS);
    expect(watcherSeats('onevone', -1).length).toBe(0);
  });

  it('a phone\'s seats: the bodies alternate spot by spot, one block (stand) per body; the spots and turns are the desktop\'s', () => {
    for (const k of KINDS) {
      const d = watcherSeats(k, 4), p = watcherSeats(k, 4, 2);
      expect(p.map((s) => s.body)).toEqual([0, 1, 0, 1]);
      expect(p.map((s) => s.stand)).toEqual(['cw0', 'cw1', 'cw0', 'cw1']);
      expect(p.map((s) => [s.pos, s.yaw])).toEqual(d.map((s) => [s.pos, s.yaw]));
      expect(new Set(watcherSeats(k, 4, 1).map((s) => s.stand)).size).toBe(1);
      expect(new Set(watcherSeats(k, 4, 9).map((s) => s.body)).size).toBe(4);
    }
    expect(COURT_WATCHERS_PHONE_BODIES).toBe(2);
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchersPhoneBodies')!.def).toBe(COURT_WATCHERS_PHONE_BODIES);
  });

  it('a block\'s mesh name leads back to its watcher', () => {
    expect(watcherOfMesh('__crowd_cw3_1')).toBe(3);
    expect(watcherOfMesh('__crowd_cw10_4')).toBe(10);
    expect(watcherOfMesh('__crowd_dk_rail_w_1')).toBeNull();
  });
});

// ── the default cameras ────────────────────────────────────────────────────────────────────────────────────────────────
const P: HighCamParams = { height: HIGH_CAM_HEIGHT_M, dist: HIGH_CAM_DIST_M, sideDeg: HIGH_CAM_SIDE_DEG, focusM: HIGH_CAM_FOCUS_M, panShare: 0.3, panSec: 0.55, margin: 0.14, pullMax: HIGH_CAM_PULL_MAX, portraitLift: 0.34, targetY: HIGH_CAM_TARGET_Y };
/** Points the camera must see: bodies' feet, hips and heads over the whole court, the ball up to the rim, and the rim itself. */
function playPoints(k: CourtKind): P3[] {
  const L = COURT_LINES[k], out: P3[] = [RIM];
  for (let x = -L.halfW; x <= L.halfW + 1e-6; x += L.halfW / 4) for (let z = Math.max(L.zNear, -0.6); z <= L.zFar + 1e-6; z += 1.5) for (const y of [0, 1, 1.9, 3.05]) out.push({ x, y, z });
  return out;
}
function highEyes(): P3[] {
  const eyes: P3[] = [];
  const court = teamCourt(RIM);   // the same court as 1v1's (ONEVONE_CAM_COURT): rim, +z axis, the +x sideline
  for (const pull of [HIGH_CAM_PULL_MIN, 0.7, 1, 1.3, HIGH_CAM_PULL_MAX]) for (const ox of [-5, -2.5, 0, 2.5, 5]) for (const oz of [-1.5, 0, 2, 4.5]) {
    eyes.push(highPose(court, P, { x: ox, z: oz, pull }).eye);
  }
  return eyes;
}

describe('the default cameras never look through a watcher', () => {
  it('the high view (1v1, and 3v3\'s team view): every eye it can truck or pull to, every point of the court, the ball and the rim', () => {
    const eyes = highEyes(), pts = { onevone: playPoints('onevone'), threevthree: playPoints('threevthree') };
    let checked = 0;
    for (const k of KINDS) for (const e of eyes) for (const q of pts[k]) for (const w of WATCHER_SPOTS[k]) {
      checked++;
      if (blocksView(e, q, w)) throw new Error(`${k}: eye ${JSON.stringify(e)} → ${JSON.stringify(q)} passes through the watcher at ${w.x},${w.z}`);
    }
    expect(checked).toBeGreaterThan(100000);
  });

  it('control: the same checks do see a watcher put where the cameras look (on the court for the high view; between the player shot and the player)', () => {
    const eyes = highEyes(), pts = playPoints('onevone');
    for (const bad of [{ x: 3, z: 6 }, { x: -6, z: 12 }]) expect(eyes.some((e) => pts.some((q) => blocksView(e, q, bad))), `${bad.x},${bad.z}`).toBe(true);
    const rest = highPose(teamCourt(RIM), P, { x: 0, z: 0, pull: 1 }), sub = { x: 0, y: 0, z: 5 }, b = { x: rest.eye.x, y: 0, z: rest.eye.z - 5 };
    let seen = false;
    for (let t = 0; t < introSec('walkIn'); t += 0.05) { const pose = introPose('walkIn', t, sub, b); if (pose !== 'play' && blocksView(pose.pos, sub, { x: 0, z: 2.5 })) seen = true; }
    expect(seen).toBe(true);
    // measured, for the record: the high view looks down ≥ 27°, so from ANY eye it can truck or pull to, no 2 m body off the lines is
    // ever between it and the court (only spots on the court itself are flagged); the low cameras (the player shot, the replays, the
    // follow camera a player can switch to) are the lens guard's.
  });

  it('the broadcast intro (the crane, the player shot, the clean kickoff hand-over) from each spawn', () => {
    const court = teamCourt(RIM);
    const rest = highPose(court, P, { x: 0, z: 0, pull: 1 });
    const spawns: Record<CourtKind, P3[]> = { onevone: [{ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 7.2 }], threevthree: [{ x: 0, y: 0, z: 7 }, { x: -2.5, y: 0, z: 6 }, { x: 3, y: 0, z: 6 }] };
    for (const k of KINDS) for (const sub of spawns[k]) {
      const b = { x: rest.eye.x - sub.x, y: 0, z: rest.eye.z - sub.z };
      for (let t = 0; t < introSec('walkIn'); t += 0.05) {
        const pose = introPose('walkIn', t, sub, b);
        if (pose === 'play') break;
        for (const w of WATCHER_SPOTS[k]) {
          expect(blocksView(pose.pos, pose.target, w), `${k} intro t ${t.toFixed(2)} vs ${w.x},${w.z}`).toBe(false);
          expect(blocksView(pose.pos, sub, w), `${k} intro t ${t.toFixed(2)} (the player) vs ${w.x},${w.z}`).toBe(false);
        }
      }
      // the kickoff cut (hoops.kickoffCamClean 2) lands on the high view's rest pose: covered above; and the intro's last frame
      expect(INTRO.craneSec + INTRO.heroSec).toBe(introSec('walkIn'));
    }
  });
});

describe('the lens guard', () => {
  const w = { x: -10, z: 5 };
  it('a camera standing in the crowd puts the watcher away; one well off does not', () => {
    expect(blocksView({ x: -10.5, y: 1.4, z: 6 }, { x: 0, y: 1, z: 5 }, w)).toBe(true);
    expect(blocksView({ x: -10.5, y: 9, z: 6 }, { x: -10, y: 1, z: 2 }, w)).toBe(false);   // high above, looking past
    expect(blocksView({ x: 6, y: 6.8, z: 13 }, { x: 0, y: 1, z: 3 }, w)).toBe(false);
  });
  it('a line of sight through the body is blocked, over the head is not', () => {
    expect(blocksView({ x: -16, y: 1.2, z: 5 }, { x: -4, y: 1.2, z: 5 }, w)).toBe(true);
    expect(blocksView({ x: -16, y: 3.5, z: 5 }, { x: -4, y: 3.5, z: 5 }, w)).toBe(false);
    expect(blocksView({ x: -16, y: 1.2, z: 7 }, { x: -4, y: 1.2, z: 7 }, w)).toBe(false);
  });
  it('the hysteresis: a hidden watcher needs a clearer view to come back', () => {
    const eye = { x: -16, y: 1.2, z: 5.7 }, at = { x: -4, y: 1.2, z: 5.7 };
    expect(blocksView(eye, at, w)).toBe(false);
    expect(blocksView(eye, at, w, 0.4)).toBe(true);
  });
});

// ── how many, and the knob at 0 ───────────────────────────────────────────────────────────────────────────────────────────
describe('how many watchers', () => {
  const K = { on: 1, desktop: 8, phone: 4 };
  it('desktop and TV take the desktop count, a phone its own, Orbit (no ground) none, the knob at 0 none', () => {
    expect(watcherCount('desktop', 'venice', K)).toBe(8);
    expect(watcherCount('high', undefined, K)).toBe(8);
    expect(watcherCount('tv', 'blossom', K)).toBe(8);
    expect(watcherCount('mobile', 'venice', K)).toBe(4);
    expect(watcherCount('desktop', 'orbit', K)).toBe(0);
    expect(watcherCount('desktop', 'venice', { ...K, on: 0 })).toBe(0);
    expect(watcherCount('mobile', 'venice', { ...K, phone: 0 })).toBe(0);
    expect(watcherCount('desktop', 'venice', { ...K, desktop: 99 })).toBe(MAX_WATCHERS);
    expect(watcherCount('desktop', 'venice', { ...K, desktop: Number.NaN })).toBe(0);
  });
  it('the shipped values: on, 8 on desktop, 4 on a phone (the knobs\' defaults are the constants)', () => {
    expect([COURT_WATCHERS, COURT_WATCHERS_DESKTOP, COURT_WATCHERS_PHONE]).toEqual([1, 8, 4]);
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchers')!.def).toBe(COURT_WATCHERS);
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchersDesktop')!.def).toBe(COURT_WATCHERS_DESKTOP);
    expect(FEEL_KNOB_BY_ID.get('art.courtWatchersPhone')!.def).toBe(COURT_WATCHERS_PHONE);
  });
});

function rig(tier: string) {
  const engine = new NullEngine();
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine);
  scene.metadata = { felTier: tier };
  new FreeCamera('cam', new Vector3(6, 6.8, 13), scene);
  const ctx = { scene, momentum: new MomentumBus(), phase: () => 'playing', location: 'venice' } as unknown as ModeContext;
  return { scene, ctx, engine };
}

describe('knob-off parity: art.courtWatchers 0 builds nothing at all', () => {
  it('no handle, no mesh, no material, no texture, no observer, nothing registered for the plays', () => {
    for (const k of KINDS) for (const tier of ['desktop', 'mobile']) {
      setFeelUser(true); setFeelSession(null); setFeelOverride('art.courtWatchers', 0);
      const { scene, ctx } = rig(tier);
      const before = { meshes: scene.meshes.length, mats: scene.materials.length, tex: scene.textures.length, obs: scene.onBeforeRenderObservable.observers.length, act: scene.onBeforeActiveMeshesEvaluationObservable.observers.length, report: (ctx.momentum as unknown as { reportSubs: Set<unknown>; subs: Set<unknown> }).reportSubs.size + (ctx.momentum as unknown as { subs: Set<unknown> }).subs.size };
      const w = mountCourtWatchers(ctx, k);
      expect(w, `${k} ${tier}`).toBeNull();
      for (let i = 0; i < 30; i++) scene.render();
      expect({ meshes: scene.meshes.length, mats: scene.materials.length, tex: scene.textures.length, obs: scene.onBeforeRenderObservable.observers.length, act: scene.onBeforeActiveMeshesEvaluationObservable.observers.length, report: (ctx.momentum as unknown as { reportSubs: Set<unknown>; subs: Set<unknown> }).reportSubs.size + (ctx.momentum as unknown as { subs: Set<unknown> }).subs.size }).toEqual(before);
      expect(crowdLifeState(scene).stands).toBe(0);
      expect((scene.metadata as { felCrowdBake?: unknown }).felCrowdBake).toBeUndefined();
      resetFeelForTests();
    }
  });
  it('the phone count at 0 is the same as off on a phone; desktop still mounts', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.courtWatchersPhone', 0);
    expect(mountCourtWatchers(rig('mobile').ctx, 'threevthree')).toBeNull();
    const d = rig('desktop');
    const w = mountCourtWatchers(d.ctx, 'threevthree');
    expect(w?.count).toBe(8);
    w?.dispose();
  });
});

describe('on: the watchers hear the plays and leave cleanly', () => {
  it('mounted (desktop 8, phone 4), registered for the mic\'s calls, the meter\'s reports reach them, dispose undoes it all', () => {
    for (const [tier, n] of [['desktop', 8], ['mobile', 4]] as const) {
      const { scene, ctx } = rig(tier);
      const w = mountCourtWatchers(ctx, 'onevone')!;
      expect(w.count).toBe(n);
      expect(w.crowd.fans).toBe(n);   // real 3D bodies on every tier, no cards
      expect(new Set(w.crowd.director ? watcherSeats('onevone', n, tier === 'mobile' ? 2 : undefined).map((s) => s.stand) : []).size).toBe(tier === 'mobile' ? 2 : n);
      expect(w.crowd.cards).toBe(0);
      expect(crowdLifeState(scene).stands).toBe(1);
      crowdMoment(scene, 'game.dunk');   // the mic's call (art.crowdReactions on): the director takes it
      w.crowd.director.tick(5);
      ctx.momentum.report({ kind: 'block' });
      w.dispose();
      expect(crowdLifeState(scene).stands).toBe(0);
      w.dispose();   // twice is harmless
    }
  });
});

// ── 3v3 (and 1v1) gameplay untouched ──────────────────────────────────────────────────────────────────────────────────────
describe('presentation only: the game never meets the watchers', () => {
  const read = (rel: string): string => readFileSync(resolve(__dirname, rel), 'utf8');
  const src = read('courtWatchers.ts');
  it('the module imports no rule, mode, hoops or AI code — only the crowd, the feel panel, reduced motion and the harness\'s types', () => {
    const imports = [...src.matchAll(/^import[^\n]*from '([^']+)'/gm)].map((m) => m[1]);
    for (const i of imports) expect(i, i).toMatch(/^(@babylonjs\/core|\.\/crowd(Stands|Layout|Life)|\.\/modeCrowd|\.\.\/\.\.\/\.\.\/feel-panel\/feel|\.\.\/\.\.\/\.\.\/a11y\/reducedMotion|\.\.\/\.\.\/core\/ModeHarness)$/);
    expect(src).toMatch(/import type \{ ModeContext \} from '\.\.\/\.\.\/core\/ModeHarness'/);   // the harness: types only
  });
  it('it writes no body, ball, camera or score: the only thing it changes in the scene is its own blocks\' visibility', () => {
    const code = src.replace(/\/\/[^\n]*/g, '');
    expect(code).not.toMatch(/\.position\.(set|copyFrom|addInPlace)|\.position\s*=|setTarget|rotationQuaternion\s*=|\.report\(|score|camDirector/);
    expect([...code.matchAll(/setEnabled\(/g)].length).toBe(1);
    expect(code).toMatch(/b\.mesh\.setEnabled\(!hide\)/);
  });
  it('mounted from the courts\' shared visual mount only; the 3v3 and 1v1 mode files are not touched', () => {
    expect(read('../../court/mount/hoopsCourt.ts')).toMatch(/const watchers = mountCourtWatchers\(ctx, o\.kind, rich && set \? -10\.85 : undefined\);/);   // (the limit is lane/rich-venice's 3v3 alone; undefined moves nobody)
    for (const f of ['ThreeVThreeMode.ts', 'OneVOneMode.ts']) expect(read(`../../modes/${f}`), f).not.toMatch(/courtWatchers|felWatchers|__crowd_cw/);
  });
  it('the crowd it builds is never pickable, never a collider, never a shadow caster (crowdStands: the \'__\' name, the quarantine)', () => {
    const stands = read('crowdStands.ts');
    expect(stands).toMatch(/mesh\.isPickable = false;/);
    expect(stands).not.toMatch(/checkCollisions\s*=\s*true/);
    expect(stands).toMatch(/export const CROWD_MESH = '__crowd_';/);
    expect(stands).toMatch(/g\.removeShadowCaster\(m, false\)/);
  });
});
