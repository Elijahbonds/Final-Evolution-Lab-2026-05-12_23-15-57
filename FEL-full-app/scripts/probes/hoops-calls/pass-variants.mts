// hoops-calls (owner 2026-12-01, `pass-controls`: "Hold = lob, double-tap = bounce — Yes, build it"): HEADLESS proof that each pass
// type happens and completes, on the real modules — no browser:
//   A. THE PRESS. Button-A press and release events at human timings go through the real LocalInputSource (core/PlayerSlot, the seam the
//      touch deck, the J key and the pad's A all reach), polled once a 60 Hz frame; its `pass` edge and `passHeld` level feed the real
//      PassGesture (hoops/passVariants). Read: what each press shape throws, and on which frame (ms after the press).
//   B. THE FLIGHT. Each pass flies on the real PassFlight (core/BallHandling, the mode's own flight and its options) to a receiver 6 m
//      away, frame by frame, with a defender placed three ways; the pick is the mode's (the chest pass: ThreeVThreeMode's 0.8 m planar;
//      the chosen lob and bounce: hoops/passVariants variantPicker). Read: completed or picked (where), flight time, the ball's top and
//      bottom.
//   npx tsx scripts/probes/hoops-calls/pass-variants.mts [--json out.json]
// FEEL='{"hoops.passDoubleTapMs":150}' overrides any knob (the switch itself is not needed here: the probe drives the reader directly).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { setFeelUser, setFeelSession, setFeelOverride } = await import(APP + '/lib/feel-panel/feel.ts');
setFeelUser(true); setFeelSession(null);
if (process.env.FEEL) { for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) setFeelOverride(k, Number(v)); }
const { LocalInputSource } = await import(APP + '/lib/babylon/core/PlayerSlot.ts');
const { PassFlight, PASS_SPEED, leadPoint } = await import(APP + '/lib/babylon/core/BallHandling.ts');
const PV = await import(APP + '/lib/babylon/hoops/passVariants.ts');
const { reachTop } = await import(APP + '/lib/babylon/hoops/blocks.ts');
const { Vector3 } = await import('@babylonjs/core');
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const OUT: Record<string, unknown> = {};
const FRAME = 1000 / 60;

// ── A. the press ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
type Ev = { at: number; down: boolean };
function readPress(evs: Ev[]): { press: string | null; atMs: number | null } {
  const src = new LocalInputSource(); const g = new PV.PassGesture();
  const q = [...evs].sort((a, b) => a.at - b.at);
  for (let f = 0; f <= 120; f++) {
    const now = f * FRAME;
    while (q.length && q[0].at <= now) { const e = q.shift()!; src.feed({ t: 'button', btn: 'A', pressed: e.down } as never); }
    const it = src.poll();
    const p = g.step(!!it.pass, !!it.passHeld, now);
    if (p) return { press: p, atMs: Math.round(now - evs[0].at) };
  }
  return { press: null, atMs: null };
}
const shapes: { name: string; evs: Ev[]; want: string }[] = [];
for (const len of [50, 80, 110, 140]) shapes.push({ name: `tap, held ${len} ms`, evs: [{ at: 5, down: true }, { at: 5 + len, down: false }], want: 'tap' });
for (const len of [220, 300, 600]) shapes.push({ name: `hold ${len} ms`, evs: [{ at: 5, down: true }, { at: 5 + len, down: false }], want: 'lob' });
// owner-calls-2 (owner 2026-12-01, round 2: the window 170 -> 120 ms): a second press inside the window is a bounce, one past it starts a
// second pass (the first is a tap). What each should read follows the window (150 ms apart was a bounce at 170); 120 itself is left out: at the
// exact edge the 60 Hz frame decides, either way.
for (const gap of [60, 90, 100, 150, 200]) shapes.push({ name: `double tap, presses ${gap} ms apart`, evs: [{ at: 5, down: true }, { at: 5 + gap / 2, down: false }, { at: 5 + gap, down: true }, { at: 5 + gap + 60, down: false }], want: gap < PV.passDoubleTapMs() ? 'bounce' : 'tap' });
shapes.push({ name: 'two taps 260 ms apart (two passes)', evs: [{ at: 5, down: true }, { at: 75, down: false }, { at: 265, down: true }, { at: 325, down: false }], want: 'tap' });
console.log(`A. THE PRESS (LocalInputSource → PassGesture; hold ${PV.passLobHoldMs()} ms, double-tap window ${PV.passDoubleTapMs()} ms, 60 Hz frames)`);
const pressRows = shapes.map((s) => { const r = readPress(s.evs); return { ...s, ...r, ok: r.press === s.want }; });
for (const r of pressRows) console.log(`  ${r.name.padEnd(38)} → ${String(r.press).padEnd(7)} at ${String(r.atMs).padStart(4)} ms after the press  ${r.ok ? 'ok' : `WANT ${r.want}`}`);
OUT.press = pressRows.map(({ name, press, atMs, ok }) => ({ name, press, atMs, ok }));

// ── B. the flight ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
type Kind = 'chest' | 'lobPass' | 'bouncePass';
const FROM = new Vector3(0, 1.15, 0), RECV = new Vector3(0, 0, 6);
function fly(kind: Kind, foe: { x: number; z: number } | null) {
  const f = new PassFlight();
  const to = leadPoint(FROM, RECV, new Vector3(0, 0, 0), kind === 'chest' ? PASS_SPEED.chest : kind === 'lobPass' ? PV.lobPassSpeedMps() : PV.bouncePassSpeedMps()).add(new Vector3(0, 1.2, 0));
  if (kind === 'chest') f.start(FROM, to, 'chest', 1);
  else if (kind === 'lobPass') f.start(FROM, to, 'lob', PV.lobPassSpeedMps() / PASS_SPEED.lob, { variant: 'lobPass', apexM: PV.lobPassApexM() });
  else f.start(FROM, to, 'bounce', PV.bouncePassSpeedMps() / PASS_SPEED.bounce, { variant: 'bouncePass' });
  const ball = FROM.clone(); let t = 0, top = -Infinity, low = Infinity;
  for (let i = 0; i < 600; i++) {
    const done = f.step(1 / 60, ball); t += 1 / 60; top = Math.max(top, ball.y); low = Math.min(low, ball.y);
    if (foe) {
      const picked = kind === 'chest'
        ? Math.hypot(foe.x - ball.x, foe.z - ball.z) < 0.8   // ThreeVThreeMode: the chest pass's pick, planar
        : PV.variantPicker(kind, f.progress01, ball, [{ x: foe.x, z: foe.z, live: true }]) >= 0;
      if (picked) return { result: 'PICKED', atM: +ball.z.toFixed(2), atBallY: +ball.y.toFixed(2), sec: +t.toFixed(2), top: +top.toFixed(2), low: +low.toFixed(2) };
    }
    if (done) return { result: 'caught', atM: +ball.z.toFixed(2), atBallY: +ball.y.toFixed(2), sec: +t.toFixed(2), top: +top.toFixed(2), low: +low.toFixed(2) };
  }
  return { result: 'never', sec: +t.toFixed(2) };
}
const SCEN: { name: string; foe: { x: number; z: number } | null }[] = [
  { name: 'open lane, nobody near', foe: null },
  { name: 'a man in the lane, 0.6 m off its line, mid-way', foe: { x: 0.6, z: 3.0 } },
  { name: 'a man right on the line, mid-way (0.2 m off)', foe: { x: 0.2, z: 3.0 } },
  { name: 'a man 1 m off the receiver, beside him (0.95 m off the line)', foe: { x: 0.95, z: 5.7 } },
];
console.log(`\nB. THE FLIGHT (6 m pass; a standing man reaches ${reachTop({ x: 0, z: 0, jumpAge: Infinity, handsUp: true }).toFixed(2)} m)`);
const flightRows: Record<string, unknown>[] = [];
for (const s of SCEN) {
  console.log(`  ${s.name}`);
  for (const k of ['chest', 'lobPass', 'bouncePass'] as Kind[]) {
    const r = fly(k, s.foe);
    flightRows.push({ scenario: s.name, kind: k, ...r });
    console.log(`    ${k.padEnd(10)} ${String(r.result).padEnd(7)} at ${String((r as { atM?: number }).atM ?? '-').padStart(5)} m (ball ${(r as { atBallY?: number }).atBallY ?? '-'} m up) after ${r.sec} s | top ${(r as { top?: number }).top ?? '-'} m, lowest ${(r as { low?: number }).low ?? '-'} m`);
  }
}
OUT.flight = flightRows;
const jsonOut = arg('--json', '');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(OUT, null, 1));
const bad = pressRows.filter((r) => !r.ok).length;
if (bad) { console.log(`\n${bad} press shape(s) read wrong`); process.exitCode = 1; }
