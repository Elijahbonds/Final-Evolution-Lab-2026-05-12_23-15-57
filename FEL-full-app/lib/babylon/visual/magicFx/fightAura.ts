/**
 * THE FIGHTER'S AURA IN THE KIT (lane/magic-fx, `fx.auraOne`, ships 0): a meter one can read on the body. An arc on the floor round the feet is as long as the meter is
 * full; flames stand on the lit part, taller as it fills; full, two bright threads wind up round the fighter. What stands between the body and the eye is kept faint,
 * so the fighter is never covered. In place of combat/combatFx.ts's column, light pool and motes. Never in Karate Endless, a locked mode.
 */
import { BODY } from './batch';
import { h01, outCubic, type FxKit } from './kit';
import { lookOf } from './palette';

const TAU = Math.PI * 2, R = 0.86;   // (metres: just outside the player's own ring)
export interface AuraState { x: number; y: number; z: number; level: number; hex: string }
/** The meter counts as full from here on: the arc closes and the threads rise. */
export const FULL = 0.97;

export function drawAura(k: FxKit, s: AuraState, seed: number): void {
  const v = Math.max(0, Math.min(1, s.level)); if (v < 0.04) return; const P = k.pen, L = lookOf(s.hex), t = k.reduced ? 0 : k.now, full = v >= FULL, arc = full ? TAU : TAU * v, p = k.pts;
  // the arc starts at the fighter's back as the eye sees it and runs both ways, so half a meter is the near half dark whatever way the camera looks
  const ex = P.E[0] - s.x, ez = P.E[2] - s.z, m = Math.hypot(ex, ez) || 1, back = Math.atan2(-ez / m, -ex / m), n = 24;
  for (let i = 0; i <= n; i++) { const g = back + (i / n - 0.5) * arc; p[i * 3] = s.x + Math.cos(g) * R; p[i * 3 + 1] = s.y + 0.032; p[i * 3 + 2] = s.z + Math.sin(g) * R; }
  P.ribbon(BODY, 'line', p, n + 1, 0.2, 0.2, L.deep, 0.75, L.deep, 0.75); P.ribbon(BODY, 'line', p, n + 1, 0.11, 0.11, L.main, 1, L.main, 1);
  const most = k.phone ? 9 : 14, lit = Math.max(1, Math.round(most * arc / TAU)), h = 0.45 + 0.85 * outCubic(v);
  for (let i = 0; i < lit; i++) {
    const g = back + ((i + 0.5) / lit - 0.5) * arc, c = Math.cos(g), o = Math.sin(g), near = Math.max(0, (c * ex + o * ez) / m), a = 1 - 0.65 * near, q = h * (0.75 + 0.35 * h01(seed, i)) * (1 + 0.16 * Math.sin(t * 9 + i * 2.1)) * (1 - 0.45 * near), l = 0.1 * Math.sin(t * 5 + i);
    const w = i & 1 ? 1 : -1, X = s.x + c * R, Z = s.z + o * R, dx = -c * 0.14 * q - o * l, dz = -o * 0.14 * q + c * l;
    P.stand(BODY, 'tongue', X, s.y - 0.02, Z, dx, q, dz, 0.42 * w, L.main, a); P.stand(BODY, 'tongue', X, s.y - 0.02, Z, dx * 0.55, q * 0.55, dz * 0.55, 0.24 * w, L.core, a);
  }
  if (!full) return;
  for (let c = 0; c < 2; c++) {
    const N = k.phone ? 10 : 14; for (let i = 0; i < N; i++) { const u = i / (N - 1), g = c * Math.PI + u * 5 + t * 3.2, q = R * (0.95 - 0.35 * u); p[i * 3] = s.x + Math.cos(g) * q; p[i * 3 + 1] = s.y + 0.1 + 1.9 * u; p[i * 3 + 2] = s.z + Math.sin(g) * q; }
    P.ribbon(BODY, 'line', p, N, 0.24, 0.06, L.main, 1, L.main, 0.1); P.ribbon(BODY, 'line', p, N, 0.1, 0.03, L.core, 1, L.core, 0.1);
  }
}
