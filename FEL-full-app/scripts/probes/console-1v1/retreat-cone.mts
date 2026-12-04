// console-1v1 / retreat-cone — which stick directions a 1v1 ball handler, standing at the check facing the rim, turns and RUNS on, and which
// ones lock him into the retreat dribble (lane/console-1v1, 2026-12-03). Headless, the real DribbleController (its CourtMovement and the
// hoops retreat rule: a committed stick more than 120° from the facing holds the facing and caps the speed at hoops.retreatSpeedK × a jog,
// core/BasketballCore.ts DribbleController.update, core/HoopsStick.ts retreatCapK). TURBO held, 1.0 s from a standstill.
// The rig (move-feel/feel-ext, 2026-12-03, upright phone) measured the 1v1 high camera's screen-right as 122.7° off a rim-facing handler
// (the view is swung 32° to the sideline, hoops.highCamSideDeg): `SKEW` maps a SCREEN bearing (clockwise from screen-up) to the court
// angle off the facing (off = bearing + SKEW). Never changes a number.
//   npx tsx scripts/probes/console-1v1/retreat-cone.mts      (env SKEW=32.7)
//   SELFTEST=1 …   the control: straight at the rim (0°) reaches the turbo top speed, straight away (180°) is the capped retreat.
import BC from '../../../lib/babylon/core/BasketballCore';
const { DribbleController } = BC as unknown as typeof import('../../../lib/babylon/core/BasketballCore');
const SKEW = Number(process.env.SKEW ?? 32.7); const DT = 1 / 60; const D2R = Math.PI / 180;
// lane/touch-2k (additive): SCREEN=1 reads the backpedal by screen direction (owner card v14 #1, core/HoopsStick retreatScreenRead), as the
// 1v1 does on a touch screen: screen-down on the court is the bearing 180° (+ SKEW) — the controller's `screenBack`.
const SCREEN = process.env.SCREEN === '1';
/** off: the stick's court angle from the facing, degrees (+ = clockwise seen from above). Returns the speed after 1 s and how far the body turned. */
function run(off: number) {
  const d = new DribbleController(); d.setFacing(0);
  if (SCREEN) (d as unknown as { screenBack: { x: number; z: number } | null }).screenBack = { x: Math.sin((180 + SKEW) * D2R), z: Math.cos((180 + SKEW) * D2R) };
  // stick space (CourtMovement): +y = forward (−Z world… the controller's own frame); facing 0 = +Z here, so the wish (sin, cos) is the stick (x, −y)
  const sx = Math.sin(off * D2R), sy = -Math.cos(off * D2R);
  for (let t = 0; t < 1; t += DT) d.update(DT, sx, sy, true);
  const v = d.vel; let turn = (d.facing / D2R) % 360; if (turn > 180) turn -= 360; if (turn < -180) turn += 360;
  return { speed: Math.round(Math.hypot(v.x, v.z) * 100) / 100, facingTurnedDeg: Math.round(turn) };
}
if (process.env.SELFTEST === '1') {
  const a = run(0), b = run(180); const ok = a.speed > 6 && b.speed < 3.5 && Math.abs(b.facingTurnedDeg) < 1;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify({ atRim: a, away: b })); process.exit(ok ? 0 : 1);
}
console.log(`screen bearing → court angle off a rim-facing handler (skew ${SKEW}°) → speed after 1 s with TURBO, facing turned${SCREEN ? ' — the backpedal read by SCREEN direction' : ''}`);
for (let b = 0; b < 360; b += 15) {
  let off = b + SKEW; if (off > 180) off -= 360; const r = run(off);
  console.log(`${String(b).padStart(3)}°  ${String(Math.round(off)).padStart(5)}°  ${r.speed.toFixed(2).padStart(5)} m/s  turned ${String(r.facingTurnedDeg).padStart(4)}°  ${r.speed < 3.5 ? 'RETREAT (locked)' : ''}`);
}
