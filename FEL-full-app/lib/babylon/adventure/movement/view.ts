/**
 * The movement view binder (lane A1; Babylon). A4 mounts one per visible body: it plays the clip movement/look.ts
 * chooses through the body's CharacterAnimator (read-only use of its public play / setSpeed), and tilts a POSE NODE —
 * a TransformNode A4 places between the body's root (which A4 positions and yaws from the actor) and its mesh — for
 * the rail lean, a rail trick's turn and the flight bank. It allocates nothing per frame.
 *
 *   const view = bindMovementView({ animator, poseNode, actor: () => world.actors.get(id), telemetry: () => movement.inspect(id), clock: () => host.tSec });
 *   // per rendered frame:  view.sync(dtSec)
 */

import type { TransformNode } from '@babylonjs/core';
import type { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import type { AdventureActor } from '../contracts';
import type { MovementTelemetry } from './index';
import { StridePhase, gearOfClip } from '@/lib/babylon/anim/runGears';
import { moveClip, movementClipFor, poseTilt, poseTiltFor, type MoveClip } from './look';
import { bindFightBody } from '../body/fightBody';   // lane/fight-moves: the fight's clips on the body

export interface MovementViewOpts {
  animator: Pick<CharacterAnimator, 'play' | 'setSpeed'>;
  /** A node under the body's root that may be tilted (never the root itself: A4 owns its yaw). Optional. */
  poseNode?: TransformNode | null;
  actor: () => AdventureActor | null | undefined;
  telemetry: () => Readonly<MovementTelemetry> | null | undefined;
  /** lane/travel (`travel.poses`): the flying body's own shapes. Absent = the air hold, as before. */
  flyPoses?: boolean;
  /** lane/travel (`travel.moves`): may put a take-off, a flare or a whistle in place of the clip chosen. Absent = never asked. */
  moves?: { ready(animator: unknown): boolean; over(a: AdventureActor, t: MovementTelemetry, tSec: number, out: MoveClip): void } | null;
  /** Sim time, seconds (the host's clock). */
  clock: () => number;
}

export interface MovementView { sync(dtSec: number): void; dispose(): void; readonly clip: string | null;
  /** lane/travel: the next sync takes the pose at once, with no blend (the body has just come in from another place, in mid-flight). */
  cut(): void }

/** How quickly the pose node eases toward its tilt (1/s). [TUNE] */
const TILT_EASE = 10;

export function bindMovementView(o: MovementViewOpts): MovementView {
  const choice = moveClip();
  const tilt = poseTilt();
  let current: string | null = null;
  let ratio = 1, atOnce = false;
  const phase = new StridePhase();
  /** A strike's clip may be shorter than the move: its last frame is held until the move is over (a one-shot that ends goes back to the idle otherwise). */
  const holdLast = (): void => { (o.animator as Partial<CharacterAnimator>).freezeAtEnd?.(fightGroup); };
  const fight = bindFightBody(o.animator, o.poseNode?.getScene()); let fightSeq = -1, fightGroup = '';   // lane/fight-moves (null for a stand-in body)
  if (fight && o.poseNode) o.poseNode.metadata = { ...(o.poseNode.metadata ?? {}), fight };   // a probe reads what the top half shows
  return {
    get clip() { return current; },
    cut(): void { atOnce = true; },
    sync(dtSec: number): void {
      const a = o.actor(), t = o.telemetry();
      if (!a || !t) return;
      phase.step(current, ratio, dtSec);
      movementClipFor(a, t as MovementTelemetry, o.clock(), choice, o.flyPoses);
      if (o.moves?.ready(o.animator)) o.moves.over(a, t as MovementTelemetry, o.clock(), choice);   // lane/travel
      // ── lane/fight-moves: a strike, guard, parry, hit, dodge or cast takes the whole body, or lays its top half over the running legs ──
      const f = fight?.step(a, t.speed, dtSec) ?? null;
      choice.speedRatio *= fight?.gait ?? 1;   // locked footwork: the legs may run backwards
      if (f) {
        if (f.seq !== fightSeq || f.clip !== current) {
          fightGroup = o.animator.play(f.clip, { loop: f.loop, fadeSec: f.fadeSec, speedRatio: f.speedRatio, restart: true, from01: f.loop ? 0 : Math.min(0.98, f.atSec / f.clipSec), ...(f.loop ? {} : { onEnd: holdLast }) })?.name ?? f.clip;
          fightSeq = f.seq; current = f.clip; ratio = f.speedRatio;
        } else if (Math.abs(f.speedRatio - ratio) > 0.02) { o.animator.setSpeed(fightGroup, f.speedRatio); ratio = f.speedRatio; }
      } else if (choice.clip !== current) {
        fightSeq = -1;
        // a change of gear carries on from the same point of the stride (runGears)
        o.animator.play(choice.clip, { loop: choice.loop, fadeSec: atOnce ? 0 : choice.fadeSec, speedRatio: choice.speedRatio, ...(gearOfClip(choice.clip) ? { phase01: phase.value } : {}) });
        current = choice.clip; ratio = choice.speedRatio;
      } else if (Math.abs(choice.speedRatio - ratio) > 0.05) {
        o.animator.setSpeed(choice.clip, choice.speedRatio);
        ratio = choice.speedRatio;
      }
      const n = o.poseNode, cut = atOnce;
      atOnce = false;
      if (!n) return;
      poseTiltFor(a, t as MovementTelemetry, tilt);
      const k = cut ? 1 : 1 - Math.exp(-TILT_EASE * Math.max(0, dtSec));
      n.rotation.x += (tilt.pitch - n.rotation.x) * k;
      if (fight && fight.yaw !== null) n.rotation.y = fight.yaw;   // lane/fight-moves: the turn to the foe, a spinning strike, a roll's way
      // a rail trick turns the body upright about its own vertical, and settles square the short way
      else if (tilt.turnRate > 0) n.rotation.y = (n.rotation.y + tilt.turnRate * dtSec) % (Math.PI * 2);
      else if (n.rotation.y !== 0) { const y = Math.atan2(Math.sin(n.rotation.y), Math.cos(n.rotation.y)); n.rotation.y = Math.abs(y) < 1e-3 ? 0 : y * (1 - k); }
      // assumption: Babylon's +z roll lifts the right side, so a right-wing-down bank is a negative z rotation (check in /dev/adventure)
      n.rotation.z += (-tilt.roll - n.rotation.z) * k;
    },
    dispose(): void {
      fight?.dispose();
      if (o.poseNode) { o.poseNode.rotation.x = 0; o.poseNode.rotation.y = 0; o.poseNode.rotation.z = 0; }
      current = null;
    },
  };
}
