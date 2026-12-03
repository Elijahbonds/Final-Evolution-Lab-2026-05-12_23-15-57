// console-1v1 / touch-flick — the DRIBBLE stick on a phone, headless (lane/console-1v1, 2026-12-03; the owner: "Make the touch controls
// feel like 2K too"). Audit only: it changes nothing.
//
// What it answers: how often a thumb flick on the phone's right stick throws the move the thumb meant, and how often a thumb that only
// LANDS on the stick throws one it did not mean. The touch deck's right stick (lib/babylon/ui/TouchOverlay.tsx AnalogStick) is FIXED: it
// sends (thumb − stick centre) / radius from the first contact, so a thumb that lands off-centre starts with a deflection. The reader is
// the real one (core/StickHandle StickHandleReader + dir8Of): a flick is the stick leaving home (< 0.32) and passing 0.72 inside 0.16 s.
//
// The thumb (assumption, stated in docs/CONSOLE-1V1-AUDIT.md): it aims at the stick's centre and lands with a round Gaussian error of
// LAND px (one standard deviation); a flick then travels FLICK px along the meant direction (± ANG° Gaussian aim error) in FLICK_MS,
// sampled at 60 Hz pointer moves, then lifts. 8 meant directions × N trials each. Compared with a FLOATING right stick (the centre put
// under the thumb at contact, as the move stick already is: lib/babylon/ui/floatStick.ts, dead zone 0) — a comparison, not a proposal
// of numbers.
//   npx tsx scripts/probes/console-1v1/touch-flick.mts            (R=48 px: the drawn 96 px stick; env R, N, SEED, JSON=1)
//   SELFTEST=1 …   the control: a perfect thumb (LAND 0, ANG 0) on the fixed stick throws every meant direction 100 %, and a landing
//                  at 0.8 R with no movement throws exactly one flick, in the landing's direction.
import SH from '../../../lib/babylon/core/StickHandle';
const { StickHandleReader, dir8Of } = SH as unknown as typeof import('../../../lib/babylon/core/StickHandle');

const R = Number(process.env.R ?? 48);
const N = Number(process.env.N ?? 2000);
let seed = Number(process.env.SEED ?? 7) >>> 0;
const rnd = () => { seed += 0x6D2B79F5; let r = Math.imul(seed ^ (seed >>> 15), 1 | seed); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const DIRS: Array<[string, number, number]> = [['right', 1, 0], ['downright', Math.SQRT1_2, Math.SQRT1_2], ['down', 0, 1], ['downleft', -Math.SQRT1_2, Math.SQRT1_2],
  ['left', -1, 0], ['upleft', -Math.SQRT1_2, -Math.SQRT1_2], ['up', 0, -1], ['upright', Math.SQRT1_2, -Math.SQRT1_2]];

type Kind = 'fixed' | 'float';
/** The stick vector a thumb at (px, py) sends: the fixed stick from its centre, the floating one from where the thumb landed. */
const vecOf = (kind: Kind, px: number, py: number, lx: number, ly: number) => {
  const dx = kind === 'fixed' ? px : px - lx, dy = kind === 'fixed' ? py : py - ly;
  const m = Math.hypot(dx, dy) / R; const k = m > 1 ? 1 / m : 1;
  return { x: (dx / R) * k, y: (dy / R) * k };
};

/** One thumb: land at (lx, ly) (px from the stick centre), then move to (lx + ex, ly + ey) over ms, then hold `holdMs`, then lift. */
function play(kind: Kind, lx: number, ly: number, ex: number, ey: number, ms: number, holdMs = 0) {
  const rd = new StickHandleReader(); const g: Array<{ kind: string; dir8?: string; t: number }> = [];
  let t = 1; rd.feed(0, 0, t);
  const push = (x: number, y: number) => { for (const e of rd.feed(x, y, t)) g.push({ kind: e.kind, dir8: e.kind === 'flick' ? (e as { dir8: string }).dir8 : undefined, t }); };
  const v0 = vecOf(kind, lx, ly, lx, ly); push(v0.x, v0.y);
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 1; i <= steps; i++) { t += 1 / 60; const v = vecOf(kind, lx + ex * i / steps, ly + ey * i / steps, lx, ly); push(v.x, v.y); }
  for (let h = 0; h < holdMs; h += 1000 / 60) { t += 1 / 60; for (const e of rd.tick(t)) g.push({ kind: e.kind, t }); }
  t += 1 / 60; push(0, 0);
  return g;
}

function flickTable(kind: Kind, LAND: number, FLICK: number, FLICK_MS: number, ANG: number) {
  let right = 0, wrongFirst = 0, none = 0, extra = 0;
  for (const [name, ux, uy] of DIRS) for (let i = 0; i < N; i++) {
    const lx = gauss() * LAND, ly = gauss() * LAND; const a = Math.atan2(uy, ux) + (gauss() * ANG * Math.PI) / 180;
    const g = play(kind, lx, ly, Math.cos(a) * FLICK, Math.sin(a) * FLICK, FLICK_MS).filter((e) => e.kind === 'flick' || e.kind === 'sweep' || e.kind === 'hold');
    if (!g.length) { none++; continue; }
    if (g[0].kind === 'flick' && g[0].dir8 === name) right++; else wrongFirst++;
    if (g.length > 1) extra++;
  }
  const n = DIRS.length * N; const p = (x: number) => +(100 * x / n).toFixed(1);
  return { kind, LAND, FLICK, FLICK_MS, ANG, meantMove: p(right), wrongMove: p(wrongFirst), noMove: p(none), twoGestures: p(extra) };
}

/** A thumb that only rests on the stick for `holdMs` and lifts (no flick meant): the share that throws a gesture anyway. */
function restTable(kind: Kind, LAND: number, holdMs: number) {
  let flick = 0, hold = 0; const n = 8 * N;
  for (let i = 0; i < n; i++) {
    const g = play(kind, gauss() * LAND, gauss() * LAND, 0, 0, 0, holdMs);
    if (g.some((e) => e.kind === 'flick')) flick++; else if (g.some((e) => e.kind === 'hold')) hold++;
  }
  return { kind, LAND, holdMs, flickOnLanding: +(100 * flick / n).toFixed(1), pausinFromRest: +(100 * hold / n).toFixed(1) };
}

if (process.env.SELFTEST === '1') {
  let bad = 0;
  for (const [name, ux, uy] of DIRS) { const g = play('fixed', 0, 0, ux * 40, uy * 40, 80).filter((e) => e.kind === 'flick'); if (g.length !== 1 || g[0].dir8 !== name) { bad++; console.log('FAIL perfect', name, JSON.stringify(g)); } }
  const g = play('fixed', 0.8 * R, 0, 0, 0, 0).filter((e) => e.kind === 'flick'); if (g.length !== 1 || g[0].dir8 !== dir8Of(1, 0)) { bad++; console.log('FAIL landing', JSON.stringify(g)); }
  const f = play('float', 0.8 * R, 0, 0, 0, 0).filter((e) => e.kind === 'flick'); if (f.length !== 0) { bad++; console.log('FAIL float landing', JSON.stringify(f)); }
  console.log(bad ? `SELFTEST ${bad} FAILED` : 'SELFTEST OK: perfect thumb 8/8, a landing at 0.8 R throws one flick on the fixed stick and none on the floating one');
  process.exit(bad ? 1 : 0);
}

const rows: unknown[] = [];
// assumption: 6.1 css px a mm (a 390 px phone ~64 mm wide). LAND 6 / 12 / 18 px ≈ 1 / 2 / 3 mm; a quick flick 30 px ≈ 5 mm in 80 ms; aim ±12°.
// FLICKS: the flick lengths (px) to tabulate (default 30 / 45 / 60 ≈ 5 / 7.4 / 9.8 mm)
const FLICKS = (process.env.FLICKS ?? '30,45,60').split(',').map(Number);
for (const FL of FLICKS) for (const kind of ['fixed', 'float'] as Kind[]) for (const LAND of [6, 12, 18]) rows.push(flickTable(kind, LAND, FL, 80, 12));
const rest: unknown[] = [];
for (const kind of ['fixed', 'float'] as Kind[]) for (const LAND of [6, 12, 18]) rest.push(restTable(kind, LAND, 500));
if (process.env.JSON === '1') console.log(JSON.stringify({ R, N, flicks: rows, rest }));
else { console.log(`R = ${R} px (stick radius as drawn), N = ${N} a direction`); console.table(rows); console.table(rest); }
