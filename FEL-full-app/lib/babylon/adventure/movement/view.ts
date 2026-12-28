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
import { lockFeetOn } from '../combat/swarmTuning';   // lane/lock-swarm
import { LockFeet } from './lockFeet';
import { moveClip, movementClipFor, poseTilt, poseTiltFor } from './look';

export interface MovementViewOpts {
  animator: Pick<CharacterAnimator, 'play' | 'setSpeed'>;
  /** A node under the body's root that may be tilted (never the root itself: A4 owns its yaw). Optional. */
  poseNode?: TransformNode | null;
  actor: () => AdventureActor | null | undefined;
  telemetry: () => Readonly<MovementTelemetry> | null | undefined;
  /** Sim time, seconds (the host's clock). */
  clock: () => number;
}

export interface MovementView { sync(dtSec: number): void; dispose(): void; readonly clip: string | null }

/** How quickly the pose node eases toward its tilt (1/s). [TUNE] */
const TILT_EASE = 10;

export function bindMovementView(o: MovementViewOpts): MovementView {
  const choice = moveClip();
  const tilt = poseTilt();
  let current: string | null = null;
  let ratio = 1;
  const phase = new StridePhase();
  const feet = new LockFeet();
  let hipsAt = 0;
  return {
    get clip() { return current; },
    sync(dtSec: number): void {
      const a = o.actor(), t = o.telemetry();
      if (!a || !t) return;
      phase.step(current, ratio, dtSec);
      movementClipFor(a, t as MovementTelemetry, o.clock(), choice);
      // lane/lock-swarm (combat.lockFeet): a locked body on its feet steps the way it goes, turned to its enemy (landings and hits keep their clips)
      const feetOn = a.kind === 'player' && !!a.lock?.hard && a.state === 'ground' && lockFeetOn() && (choice.clip === 'idle_stand' || gearOfClip(choice.clip) !== null);
      if (feetOn) feet.choose(a, choice); else feet.reset();
      if (choice.clip !== current) {
        // a change of gear carries on from the same point of the stride (runGears)
        o.animator.play(choice.clip, { loop: choice.loop, fadeSec: choice.fadeSec, speedRatio: choice.speedRatio, ...(gearOfClip(choice.clip) ? { phase01: phase.value } : {}) });
        current = choice.clip; ratio = choice.speedRatio;
      } else if (Math.abs(choice.speedRatio - ratio) > 0.05) {
        o.animator.setSpeed(choice.clip, choice.speedRatio);
        ratio = choice.speedRatio;
      }
      const n = o.poseNode;
      if (!n) return;
      poseTiltFor(a, t as MovementTelemetry, tilt);
      const k = 1 - Math.exp(-TILT_EASE * Math.max(0, dtSec));
      n.rotation.x += (tilt.pitch - n.rotation.x) * k;
      // a rail trick turns the body upright about its own vertical, and settles square the short way
      if (tilt.turnRate > 0) n.rotation.y = (n.rotation.y + tilt.turnRate * dtSec) % (Math.PI * 2);
      else if (feetOn && feet.hips !== 0 || Math.abs(hipsAt) > 1e-3) { hipsAt += ((feetOn ? feet.hips : 0) - hipsAt) * k; n.rotation.y = hipsAt; }   // lane/lock-swarm: the hips toward the way it goes
      else if (n.rotation.y !== 0) { const y = Math.atan2(Math.sin(n.rotation.y), Math.cos(n.rotation.y)); n.rotation.y = Math.abs(y) < 1e-3 ? 0 : y * (1 - k); }
      // assumption: Babylon's +z roll lifts the right side, so a right-wing-down bank is a negative z rotation (check in /dev/adventure)
      n.rotation.z += (-tilt.roll - n.rotation.z) * k;
    },
    dispose(): void {
      if (o.poseNode) { o.poseNode.rotation.x = 0; o.poseNode.rotation.y = 0; o.poseNode.rotation.z = 0; }
      current = null;
    },
  };
}
