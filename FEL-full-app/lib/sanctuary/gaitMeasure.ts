/**
 * HOW FAR A CREATURE'S FEET SLIDE, measured on the body itself (lane/models-c, models pass phase 3). The audit's gait-slide.mts read the
 * slide from the walk cycle's formula; this builds the real body (body.ts), walks it at a speed for a few seconds (its root moved along
 * the ground, animateBody each frame, as the garden and the road do) and follows each foot's tip through the body's own nodes. A foot is
 * on the ground while it is within `eps` of the lowest any foot reached; its slide is how fast it moves along the ground then, as a share
 * of the body's speed (gait.ts slideShare). A planted foot reads 0 %. Used by gait.test.ts and scripts/probes/models-c/gait-measure.ts.
 */

import { Vector3, type Scene } from '@babylonjs/core';
import { animateBody, buildGardenBody, type BodySpec } from './body';
import { slideShare } from './gait';

let runs = 0;

export interface SlideRun { slide: number; stepsPerSec: number; frames: number }

/** Walk a fresh body at `speed` m/s for `seconds` and measure its feet's slide. The body is disposed after. */
export function measureSlide(scene: Scene, spec: Omit<BodySpec, 'id'>, speed: number, o: { seconds?: number; fps?: number; eps?: number } = {}): SlideRun {
  const fps = o.fps ?? 120, n = Math.round((o.seconds ?? 3) * fps), dt = 1 / fps;
  const b = buildGardenBody(scene, { ...spec, id: `slide_${++runs}` });
  const k = b.k;
  // each foot's tip under its leg node: the leg's end (pup, strider), or the bottom of the sprout's foot
  const tip = b.shape === 'round' ? new Vector3(0, -0.085 * k, 0.02 * k) : new Vector3(0, -b.hipY, 0);
  const frames: { x: number; y: number; z: number }[][] = [];
  for (let f = 0; f < n; f++) {
    const t = f * dt;
    b.root.position.z = speed * t;
    b.root.computeWorldMatrix(true);
    animateBody(b, 'wander', t, t, speed, 0);
    b.pose.computeWorldMatrix(true);
    const row: { x: number; y: number; z: number }[] = [];
    for (const l of b.legs) { l.computeWorldMatrix(true); const p = Vector3.TransformCoordinates(tip, l.getWorldMatrix()); row.push({ x: p.x, y: p.y, z: p.z }); }
    if (f > n / 3) frames.push(row);   // after the first second: the gait has settled
  }
  const steps = b.gait ? b.gait.st.phase / (n * dt) : (4 + 2.2 * speed) / (2 * Math.PI);   // the planted gait's steps, or the sine's rate
  b.dispose();
  return { slide: slideShare(frames, dt, speed, o.eps ?? 0.004 + 0.012 * k), stepsPerSec: steps, frames: frames.length };
}
