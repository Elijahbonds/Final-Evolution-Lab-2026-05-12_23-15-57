// The numbers a clip has to meet (lane/motion-bar, 2026-12-24), read off every joint of the real body at 60 frames a second.
// A HARD POP is the browser rig's own test (scripts/probes/anim-polish): a bone turning 600°/s or more in one frame, 3.5 times what it
// does around that frame, and 3 times what it does three frames away on both sides. A clip that fails here pops in the game as well.
export interface JointTrack { fps: number; names: string[]; p: number[][][]; q: number[][][] }
export interface ClipNumbers { pops: number; severe: number; slideCm: number; underCm: number; foldDeg: number; backDeg: number; topDegS: number }
/** What to look at when a number fails: the popping bones and their moments, the tightest joint, the fastest bone. */
export interface ClipNotes { pops: string[]; tightest: string; fastest: string }
export const LIMITS: Record<keyof ClipNumbers, { what: string; max: number | null }> = {
  pops: { what: 'hard pops in the clip', max: 0 },
  severe: { what: 'of them severe (3000 degrees a second)', max: 0 },
  slideCm: { what: 'planted foot slide, cm a frame (p90)', max: 3 },
  underCm: { what: 'a foot under the floor, cm', max: 2 },
  foldDeg: { what: 'tightest elbow or knee, degrees (180 = straight)', max: null },
  backDeg: { what: 'a knee bent the wrong way, degrees', max: 5 },
  topDegS: { what: 'fastest bone, degrees a second', max: null },
};
const POP = 600, SEVERE = 3000, RATIO_MED = 3.5, RATIO_NEAR = 3, WIN = 6, NEAR = 3;
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: number[]) => Math.hypot(a[0], a[1], a[2]), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Pops in one bone's speeds (degrees a second per frame): [hard, severe]. */
export function popsIn(v: number[], at: number[] = []): [number, number] {
  let hard = 0, severe = 0;
  for (let i = NEAR; i < v.length - NEAR; i++) {
    if (v[i] < POP) continue;
    const near = v.slice(Math.max(0, i - WIN), i + WIN + 1).filter((_, k) => k !== Math.min(i, WIN));
    if (v[i] >= RATIO_MED * Math.max(1, med(near)) && v[i] >= RATIO_NEAR * Math.max(1, v[i - NEAR], v[i + NEAR])) { hard++; at.push(i + 1); if (v[i] >= SEVERE) severe++; }
  }
  return [hard, severe];
}
/** `moving`: the game carries the body, so a foot's slide cannot be read off the clip alone (it reads 0; the browser rig measures it). */
export function clipChecks(t: JointTrack, moving = false, floor = '', notes: ClipNotes = { pops: [], tightest: '', fastest: '' }): ClipNumbers {
  const ix = Object.fromEntries(t.names.map((n, i) => [n.replace(/^mixamorig:?/, ''), i])); const N = t.p.length; let pops = 0, severe = 0, top = 0;
  for (let b = 0; b < t.names.length; b++) {
    const v: number[] = [];
    for (let f = 1; f < N; f++) { const a = t.q[f - 1][b], c = t.q[f][b]; v.push(2 * Math.acos(Math.min(1, Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]))) * 180 / Math.PI * t.fps); }
    const at: number[] = [], [h, s] = popsIn(v, at), most = Math.max(...v); pops += h; severe += s; for (const f of at) notes.pops.push(`${t.names[b]} at ${(f / t.fps).toFixed(2)} s`); if (most > top) { top = most; notes.fastest = `${t.names[b]} at ${((v.indexOf(most) + 1) / t.fps).toFixed(2)} s`; }
  }
  const slides: number[] = []; let under = 0, fold = 180, back = 0;
  const TOE_BIND = 0.0, toes = ['LeftToeBase', 'RightToeBase'].map((n) => ix[n]), low = Math.min(...t.p.map((p) => Math.min(p[toes[0]][1], p[toes[1]][1])));
  for (let f = 0; f < N; f++) {
    const p = t.p[f];
    for (const toe of toes) {
      const inAir = (floor[Math.round((f / Math.max(1, N - 1)) * (floor.length - 1))] ?? 'B') === '-'; if (!inAir) under = Math.max(under, TOE_BIND - p[toe][1]);   // (in the air the game lifts the body: the clip alone cannot say, and a foot is not planted)
      if (f && !moving && !inAir && p[toe][1] < low + 0.03 && p[toe][1] < 0.08) { const o = t.p[f - 1][toe]; if (Math.abs(p[toe][1] - o[1]) < 0.005) slides.push(Math.hypot(p[toe][0] - o[0], p[toe][2] - o[2]) * 100); }
    }
    for (const s of ['Left', 'Right']) {
      for (const [a, b, c] of [[`${s}Arm`, `${s}ForeArm`, `${s}Hand`], [`${s}UpLeg`, `${s}Leg`, `${s}Foot`]]) { const u = sub(p[ix[a]], p[ix[b]]), w = sub(p[ix[c]], p[ix[b]]); const g = Math.acos(Math.max(-1, Math.min(1, dot(u, w) / (len(u) * len(w))))) * 180 / Math.PI; if (g < fold) { fold = g; notes.tightest = `${b} at ${(f / t.fps).toFixed(2)} s`; } }
      // The knee's hinge: thigh × shin points to the body's right when the shin folds back (world axes: +x right, +z front at bind),
      // however high the thigh is. Turned well past sideways the other way = bent forward. Control: every shipped clip reads 0.
      const h = p[ix[`${s}UpLeg`]], k = p[ix[`${s}Leg`]], a = p[ix[`${s}Foot`]], th = sub(k, h), sh = sub(a, k), side = sub(p[ix.RightUpLeg], p[ix.LeftUpLeg]);
      const axis = [th[1] * sh[2] - th[2] * sh[1], th[2] * sh[0] - th[0] * sh[2], th[0] * sh[1] - th[1] * sh[0]], bend = Math.acos(Math.max(-1, Math.min(1, dot(th, sh) / (len(th) * len(sh))))) * 180 / Math.PI;
      if (bend > 5 && dot(axis, side) / (len(axis) * len(side)) < -0.3) back = Math.max(back, bend);
    }
  }
  slides.sort((x, y) => x - y); const r = (x: number) => Math.round(x * 10) / 10;
  return { pops, severe, slideCm: r(slides.length ? slides[Math.floor(slides.length * 0.9)] : 0), underCm: r(under * 100), foldDeg: Math.round(fold), backDeg: Math.round(back), topDegS: Math.round(top) };
}
