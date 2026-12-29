// SUPER DIRECTOR (lane/combat-hud) — the in-engine beat of a super, the same in every fighting mode. A mode mounts one at load
// (`mountSuperDirector`) and gives it what it already has: its presentation (the grade, the speed lines, the negative frame), the
// harness's juice (hit-stop, shake), its camera, and — where it has one — its cinema rig. Then, per super:
//
//   start(def, who)   the press: the camera swing begins (the DRAGON cut's wind-up on the attacker), and for an ULTIMATE the
//                     video stinger first when one is ready (clipStinger; the game holds while it plays — `hold(dt)`)
//   land(def, mine)   the blow: grade, speed lines, hit-stop, shake, one negative frame; the swing moves to its impact beat
//   step(dt)          the swing on the mode's clock
//   newRound()        the ultimates are spent per round
//
// Nothing here changes a number, a hitbox or a clock but the stinger's hold. The particles stay the mode's own hit effect: the beat
// is post-process values, a DOM overlay and the camera, so a phone row's particle and draw counts move only by what the mode already
// draws for a heavy (measured; docs/FEEL-PANEL.md "combat-hud"). Reduced motion: no swing (motionPolicy().travel), no flash (the
// presentation's own rule), no stinger.

import type { Scene, TargetCamera } from '@babylonjs/core';
import { motionPolicy } from '@/lib/a11y/reducedMotion';
import { mountCinemaRig, type CinemaRig } from './cinemaRig';
import { DragonCutter } from './dragonCutter';
import type { Ground } from './fightShots';
import type { Presentation } from './presentation';
import { clearSide, lift, type Sees } from './superCut';
import { ClipStinger, stingerPlan } from './clipStinger';
import {
  SUPER_BEAT, UltimateLedger, combatClipStingersOn, pickSuper, superCall, supersOf, type SuperAsk, type SuperDef, type SuperMode,
} from './supers';

export interface SuperJuice { hitStop(ms?: number): void; shake(amp?: number, ms?: number): void }

export interface SuperDirectorOptions {
  mode: SuperMode;
  scene: Scene;
  camera: TargetCamera;
  pres: Presentation | null;
  juice: SuperJuice | null;
  /** The mode's own cinema rig, when it has one (Karate VS, the horde); else the director mounts its own. */
  cin?: CinemaRig | null;
  /** false: never open with a clip stinger (a mode whose sim cannot hold for one: the story, the BR). Default true. */
  stingers?: boolean;
  /** lane/fight-b: the height of the floor under the fight (default 0) and what the lens can see (default: everything). combat/superCut. */
  floor?: () => number;
  sees?: Sees;
}

export interface SuperWho {
  mine: boolean;
  /** The attacker's and the defender's ground positions, read live while the swing plays. */
  atk: () => Ground;
  def: () => Ground;
  /** Seconds from the press to the blow (the swing's startup). */
  windupSec: number;
  /** Leave the camera alone (a mode whose ultimate keeps its own shipped cut: Showdown). */
  noSwing?: boolean;
}

export interface SuperDirector {
  readonly mode: SuperMode;
  readonly ledger: UltimateLedger;
  /** The super a HEAVY press throws (null = a plain heavy). The ledger is read for `ultimateUsed` under `key` (default 'me'). */
  pick(ask: Omit<SuperAsk, 'ultimateUsed'>, key?: string): SuperDef | null;
  /** The press. For an ULTIMATE with a ready clip, `go` runs when the clip ends (or is skipped); otherwise at once. */
  start(def: SuperDef, who: SuperWho, go?: () => void, key?: string): void;
  /** The blow landed (any outcome: the swing moves on). */
  land(def: SuperDef, mine: boolean): void;
  /** The blow will not come (the round ended, the swing was cancelled). */
  abort(): void;
  /** True while a stinger holds the game: the mode skips its fight step. Advances the stinger. */
  hold(dt: number): boolean;
  /** A press while a stinger plays skips it (and is swallowed). */
  swallow(pressed: boolean): boolean;
  step(dt: number): void;
  newRound(): void;
  /** What the screen calls it. */
  call(def: SuperDef): string;
  /** Supers thrown, for the probe and the HUD's tally. */
  readonly log: { id: string; mine: boolean }[];
  dispose(): void;
}

export function mountSuperDirector(o: SuperDirectorOptions): SuperDirector {
  const ownRig = !o.cin;
  const cin: CinemaRig | null = o.cin ?? (o.camera ? mountCinemaRig(o.scene, o.camera) : null);
  const cut = new DragonCutter();
  const ledger = new UltimateLedger();
  const canvas = o.scene.getEngine().getRenderingCanvas();
  const stinger = new ClipStinger(canvas?.parentElement ?? null);
  const stingersOk = o.stingers !== false;
  if (stingersOk && combatClipStingersOn()) stinger.prepare([supersOf(o.mode).ultimate.id]);
  let side = 1;
  let who: SuperWho | null = null;
  const log: { id: string; mine: boolean }[] = [];

  const swing = (w: SuperWho, windupSec: number): void => {
    if (!cin || !motionPolicy().travel) return;
    side = -side;
    const floor = (): number => o.floor?.() ?? 0;
    if (o.sees) { const s = clearSide(side, windupSec, !w.mine, w.atk(), w.def(), floor(), o.sees); if (!s) return; side = s; }
    who = w;
    cut.start(windupSec, side, !w.mine);
    cin.play((live) => {
      const a = who!.atk(), d = who!.def();
      const y = floor(), f = cut.frame(a, d, lift(live, -y));
      return f.shot === 'play' ? f : { ...f, shot: lift(f.shot, y) };
    }, () => { const a = who!.atk(), d = who!.def(); return { x: (a.x + d.x) / 2, y: floor(), z: (a.z + d.z) / 2 }; });
  };

  const handle: SuperDirector = {
    mode: o.mode,
    ledger,
    log,
    pick(ask, key = 'me') { return pickSuper(o.mode, { ...ask, ultimateUsed: ledger.spent(key) }); },
    start(def, w, go, key = 'me') {
      if (def.tier === 'ultimate') ledger.spend(key);
      log.push({ id: def.id, mine: w.mine });
      if (log.length > 32) log.shift();
      console.info(`[SUPER] ${def.id} ${w.mine ? 'me' : 'foe'} ${superCall(def)}`);
      const begin = (): void => {
        const b = SUPER_BEAT[def.tier];
        if (b.swing && !w.noSwing) swing(w, w.windupSec);
        o.pres?.speedLines(w.mine ? def.rgb : '255,120,130', Math.round(b.linesMs * 0.6));
        go?.();
      };
      const reduced = !motionPolicy().travel;
      if (stingersOk && def.tier === 'ultimate' && def.stinger && stingerPlan(combatClipStingersOn(), stinger.ready(def.id), reduced) === 'clip') {
        if (stinger.play(def.id, begin)) return;
      }
      begin();
    },
    land(def, mine) {
      const b = SUPER_BEAT[def.tier];
      o.pres?.grade(mine ? def.grade : 'crimson', b.gradeSec);
      o.pres?.speedLines(mine ? def.rgb : '255,120,130', b.linesMs);
      if (b.impactFrame) o.pres?.impactFrame();
      o.juice?.hitStop(b.hitStopMs);
      o.juice?.shake(b.shake, b.shakeMs);
      if (cut.active) cut.blow();
    },
    abort() { if (cut.active) cut.abort(); },
    hold(dt) {
      if (!stinger.playing) return false;
      stinger.step(dt);
      return stinger.playing;
    },
    swallow(pressed) {
      if (!stinger.playing) return false;
      if (pressed) stinger.skip();
      return true;
    },
    step(dt) {
      const r = cut.step(dt);
      if (r === 'aborted') cin?.stop();
    },
    newRound() { ledger.newRound(); cut.cancel(); if (ownRig) cin?.cancel(); },
    call: superCall,
    dispose() {
      stinger.dispose();
      cut.cancel();
      if (ownRig) cin?.dispose();
    },
  };
  ((o.scene.metadata ??= {}) as { felSupers?: SuperDirector }).felSupers = handle;   // the probe's seam (felCombatFx's shape)
  return handle;
}
