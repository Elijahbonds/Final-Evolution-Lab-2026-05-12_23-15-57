// cam-impact / kickoff — the 1v1 camera over the first seconds of play (the intro's hand-over to the high view), from
// console-1v1/camera-ext.mjs runs. Over the first N live frames (KICK_FRAMES, default 120 = 2 s): the camera's turn each frame as an
// angle between consecutive forward vectors (°/s at 60 fps): the max and how many frames pass the 120 °/s camera bar; SNAPS = a frame
// over 120 °/s that is more than 3× both neighbours (a one-frame jump, not a turn); the largest one-frame CHANGE of the turn rate
// (°/s per frame: the angular jerk a player feels); the frames the hero's hips are off screen; and the eye's largest one-frame step (m).
// A frame whose eye jumps more than 3 m is a CUT: counted as `cuts`, left out of the turn, snap and jerk reads.
//   node scripts/probes/cam-impact/kickoff.mjs <camera-ext run.json> [...]      --selftest: synthetic rows with known answers
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const MAIN = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;   // (sheet.mjs imports it)
const N = Number(process.env.KICK_FRAMES ?? 120), CUT_M = 3;
export function kickoff(rows, n = N) {
  const L = rows.filter((r) => r[8] === 0).slice(0, n); if (L.length < 5) return null;
  const turn = [0];
  for (let i = 1; i < L.length; i++) {
    const a = [L[i - 1][4], L[i - 1][5], L[i - 1][6]], b = [L[i][4], L[i][5], L[i][6]];
    const d = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1)));
    turn.push(Math.acos(d) * 180 / Math.PI * 60);
  }
  // a frame whose eye jumps more than CUT_M (3 m) is a CUT (editing): not a turn, not a snap (the intro orbit itself moves the eye up to 1.55 m a frame)
  const stepAt = (i) => Math.hypot(L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2], L[i][3] - L[i - 1][3]);
  let snaps = 0, cuts = 0, over = 0, jerk = 0, off = 0, step = 0, firstOff = -1, lastOff = -1, turnMax = 0;
  for (let i = 1; i < turn.length; i++) {
    const st = stepAt(i); step = Math.max(step, st);
    if (st > CUT_M) { cuts++; continue; }
    turnMax = Math.max(turnMax, turn[i]);
    if (turn[i] > 120) { over++; const p = turn[i - 1], q = i + 1 < turn.length ? turn[i + 1] : 0; if (turn[i] > 3 * Math.max(p, q, 1)) snaps++; }
    if (stepAt(i - 1 || 1) <= CUT_M || i === 1) jerk = Math.max(jerk, Math.abs(turn[i] - turn[i - 1]));
  }
  L.forEach((r, i) => { if (!(Math.abs(r[12]) <= 1 && Math.abs(r[13]) <= 1)) { off++; if (firstOff < 0) firstOff = i; lastOff = i; } });
  const r1 = (v) => Math.round(v * 10) / 10;
  return { frames: L.length, turnMaxDegS: r1(turnMax), framesOver120: over, snaps, cuts, jerkMaxDegSPerFrame: r1(jerk), heroOffFrames: off, heroOffSpan: off ? [firstOff, lastOff] : null, eyeStepMaxM: Math.round(step * 100) / 100 };
}
if (MAIN && process.argv.includes('--selftest')) {
  const row = (f, yawDeg, hx = 0) => { const y = yawDeg * Math.PI / 180; return [f, 0, 7, 12, Math.sin(y), -0.4, Math.cos(y), 0.8, 0, 0, 0.2, -0.2, hx, 0, 0, 0, 0.3, 0, 0.5]; };
  const smooth = Array.from({ length: 60 }, (_, i) => row(i, i * 1));             // 60 °/s steady: no snap, nothing over the bar
  const snap = Array.from({ length: 60 }, (_, i) => row(i, i < 30 ? 0 : 36, i < 20 && i > 9 ? 2 : 0));   // 36° in one frame at 30, hero off 10 frames
  const cutRow = (f, yawDeg) => { const r = row(f, yawDeg); if (f >= 30) { r[1] = 20; } return r; };
  const cut = Array.from({ length: 60 }, (_, i) => cutRow(i, i < 30 ? 0 : 36));   // the same 36°, but the eye jumps 20 m with it: a cut
  const a = kickoff(smooth), b = kickoff(snap), c = kickoff(cut);
  const ok = a.snaps === 0 && a.framesOver120 === 0 && Math.abs(a.turnMaxDegS - 55.7) < 1 && b.snaps === 1 && b.framesOver120 === 1 && b.heroOffFrames === 10 && b.turnMaxDegS > 1900
    && c.snaps === 0 && c.cuts === 1 && c.turnMaxDegS === 0;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify({ a, b, c })); process.exit(ok ? 0 : 1);
}
if (MAIN) for (const f of process.argv.slice(2)) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); console.log(f.split('/').pop(), r.view, JSON.stringify(r.feel), JSON.stringify(kickoff(r.camRows || []))); }
