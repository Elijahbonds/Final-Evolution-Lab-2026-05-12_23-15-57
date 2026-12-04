// gameFeel — the "juice" toolkit that makes modes feel premium. These are the
// standard techniques every best-selling action game uses; modes get them
// through this ONE module so the feel is consistent everywhere:
//   · InputBuffer: a press within 140ms of becoming valid still counts —
//     button presses never feel "eaten"
//   · coyote time: an action stays legal 110ms after leaving the ground —
//     jumps/tricks never feel unfairly missed
//   · hit-stop: 40–80ms freeze on impact — hits feel heavy
//   · screen shake: small, short, decaying — never nauseating
//   · haptics: one call, silently no-ops where unsupported

import type { Scene, TargetCamera } from '@babylonjs/core';
import { Vector3 } from '@babylonjs/core';
import { SoundKit } from '../audio/SoundKit';   // M43: impact() now plays a synthesized hit
import { motionPolicy } from '../../a11y/reducedMotion';

// ── Input buffer ───────────────────────────────────────────────────────────
export class InputBuffer {
  private stamps = new Map<string, number>();
  constructor(private windowMs = 140) {}
  press(key: string): void { this.stamps.set(key, performance.now()); }
  /** true once if `key` was pressed within the window; consumes the press */
  consume(key: string): boolean {
    const t = this.stamps.get(key);
    if (t !== undefined && performance.now() - t <= this.windowMs) {
      this.stamps.delete(key);
      return true;
    }
    return false;
  }
  clear(): void { this.stamps.clear(); }
}

// ── Coyote time ────────────────────────────────────────────────────────────
export class Coyote {
  private lastTrue = -Infinity;
  constructor(private graceMs = 110) {}
  update(condition: boolean): void { if (condition) this.lastTrue = performance.now(); }
  get ok(): boolean { return performance.now() - this.lastTrue <= this.graceMs; }
}

// ── Hit-stop ───────────────────────────────────────────────────────────────
let stopUntil = 0;
/** Freeze gameplay time for `ms` (impact weight). Modes multiply dt by
 *  `timeScale()` — during hit-stop it returns 0, then eases back to 1. */
export function hitStop(ms: number): void {
  stopUntil = Math.max(stopUntil, performance.now() + Math.min(ms, 120));
}
export function timeScale(): number {
  const now = performance.now();
  if (now >= stopUntil) return slowScale(now);
  const remain = stopUntil - now;
  return remain > 30 ? 0 : Math.min(slowScale(now), 1 - remain / 30);   // 30ms ease-out (into a slow beat when one is running)
}

// ── Slow beat (lane/cam-impact, owner card 2026-12-03: "slow-motion on the biggest plays") ─────────────────────────────────
// A short slow-motion of the GAMEPLAY clock: while it runs, timeScale() returns `scale` (after any hit-stop), so the harness slows the
// mode's dt and every body, the ball and the clock slow together. Nothing calls it but the hoops big plays (core/bigPlay.ts), so with no
// beat running timeScale() is exactly as before. `endSlowBeat` ends it at once (the harness calls it on the player's next input, so a
// slow beat never eats a press or bends a timing window).
let slowUntil = 0;
let slowK = 1;
let slowOnEnd: (() => void) | null = null;
/** Run the gameplay clock at `scale` (0.05..1) for `ms` (at most 600). `onEnd` runs once when it ends, by time or by endSlowBeat. */
export function slowBeat(ms: number, scale: number, onEnd?: () => void): void {
  endSlowBeat();
  slowUntil = performance.now() + Math.max(0, Math.min(ms, 600));
  slowK = Math.max(0.05, Math.min(1, scale));
  slowOnEnd = onEnd ?? null;
}
/** End a running slow beat now (no-op when none runs). */
export function endSlowBeat(): void {
  slowUntil = 0; slowK = 1;
  const f = slowOnEnd; slowOnEnd = null;
  if (f) { try { f(); } catch { /* an end hook never throws into play */ } }
}
/** The slow beat's share of the clock right now (1 = none). A mode's own real-time clocks (the 1v1 dunk flights) read it too. */
export function slowScale(now = performance.now()): number {
  if (slowUntil <= 0) return 1;
  if (now >= slowUntil) { endSlowBeat(); return 1; }
  return slowK;
}

// ── Screen shake ───────────────────────────────────────────────────────────
export class Shaker {
  private amp = 0;
  private obs: ReturnType<Scene['onBeforeRenderObservable']['add']> | null = null;
  constructor(private scene: Scene, private camera: TargetCamera) {
    this.obs = scene.onBeforeRenderObservable.add(() => {
      if (this.amp < 0.001) return;
      this.camera.position.addInPlace(new Vector3(
        (Math.random() - 0.5) * this.amp,
        (Math.random() - 0.5) * this.amp * 0.6,
        (Math.random() - 0.5) * this.amp,
      ));
      this.amp *= 0.86;                                  // fast decay — no nausea
    });
  }
  /** strength 0..1 → small worldspace amplitude (capped). HOTFIX (2026-09-24): reduced motion — the camera holds
   *  still. Only the shake: the hit-stop above is the mode's gameplay clock and fires the same under every setting. */
  kick(strength: number): void {
    if (!motionPolicy().shake) return;
    this.amp = Math.min(0.22, Math.max(this.amp, strength * 0.22));
  }
  dispose(): void { if (this.obs) this.scene.onBeforeRenderObservable.remove(this.obs); }
}

// ── Haptics ────────────────────────────────────────────────────────────────
export function haptic(pattern: number | number[]): void {
  try { navigator.vibrate?.(pattern); } catch { /* unsupported — fine */ }
}

// ── Impact bundle (the common case: hit lands) ─────────────────────────────
export function impact(shaker: Shaker | null, strength: number): void {
  hitStop(30 + strength * 50);
  shaker?.kick(strength);
  haptic(Math.round(8 + strength * 22));
  // M43: every hit-stop+shake moment now gets audio for free — no per-mode wiring.
  SoundKit.play('impact', { volume: 0.5 + strength * 0.6, pitch: 0.9 + strength * 0.3 });
}

// WIRING (ModeHarness): create ONE Shaker per scene, expose on ctx
// (`ctx.feel = { shaker, buffer: new InputBuffer(), impact }`), and multiply
// the dt passed to mode.update() by timeScale() — hit-stop then works in
// every mode with zero per-mode code. Buffered presses: harness calls
// buffer.press(btn) for every button-down alongside mode.onInput.
