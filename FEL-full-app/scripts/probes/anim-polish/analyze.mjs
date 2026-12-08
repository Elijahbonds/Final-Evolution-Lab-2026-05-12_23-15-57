// lane/anim-polish: the numbers of polish-ext.mjs runs, side by side (the first run is "before").
//   node scripts/probes/anim-polish/analyze.mjs <before.json> <after.json> [more.json ...] [--json out.json]
// Per segment and body:
//   FOOT SLIDE — the rig's own planted test (page.js analyse): a foot within 5 cm of the body's 5th-percentile foot height, the lower
//     foot, not rising (> 2 mm a frame); its slide is its XZ travel that frame. Reported as cm/s while planted, the p90 cm a frame, and
//     cm PER STEP (a step = one run of planted frames on one foot; its travel summed).
//   HAND GAP — the palm (the hand bone + 8 cm along forearm → hand) to the ball's surface (radius 12 cm), cm: at each dribble top (the
//     ball free, at the top of its bounce: the carrier's nearer palm), and while held two-handed (the gather, the set, the layup: the
//     FREE hand's palm, on frames it is within 25 cm — the hand meant to be on it) and at the release (the last held frame's hands).
//   LOOK — the head's forward (as drawn) against the direction to what it should watch: a defender to the chest of the man he guards
//     (1.25 m over his root), deg (3-D angle; and the yaw part alone), on the defence segments (the hero) and the offence ones (the rival).
//   POSE JUMPS — the rig's pops (a watched bone turning ≥ 600 deg/s, ≥ 3.5× the median of the 6 frames either side and ≥ 3× the speed 3
//     frames away) and severe pops (≥ 3000 deg/s), per segment.
//   COST — the polish layer's wall time a frame (both bodies), ms.
import fs from 'node:fs';
const args = process.argv.slice(2); const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--json');
const PALM_M = 0.08, BALL_R = 0.12, CHEST_Y = 1.25;
const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r1 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 100) / 100);
const palm = (wr, fa) => { const d = [wr[0] - fa[0], wr[1] - fa[1], wr[2] - fa[2]]; const L = Math.hypot(...d) || 1; return [wr[0] + d[0] / L * PALM_M, wr[1] + d[1] / L * PALM_M, wr[2] + d[2] / L * PALM_M]; };
const gap = (p, c) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - BALL_R;
const ang = (a, b) => { const la = Math.hypot(...a), lb = Math.hypot(...b); if (!la || !lb) return null; return Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb))) * 180 / Math.PI; };
const yawErr = (a, b) => { let d = Math.atan2(b[0], b[2]) - Math.atan2(a[0], a[2]); d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); return Math.abs(d) * 180 / Math.PI; };

let FLOORS = null;   // the FIRST run's floors, for every run (a whole-run percentile moves with what a layer does to the feet: 0.3 cm here moves a
                    // footGlide skim, lifted exactly 5 cm, in or out of the 5 cm band)
function analyse(file) {
  const R = JSON.parse(fs.readFileSync(file, 'utf8')); const rows = R.ap || [];
  const out = { file: file.split('/').pop(), frames: rows.length, seg: {}, cost: null, pops: {} };
  // the body's floor: the 5th percentile of both feet's heights over the whole run (page.js's own)
  const floors = FLOORS ??= [0, 1].map((bi) => pct(rows.flatMap((r) => [r.b[bi].p[0]?.[1], r.b[bi].p[1]?.[1]]).filter((x) => isFinite(x)), 0.05));
  const segs = [...new Set(rows.map((r) => r.tag))];
  for (const sg of segs) {
    const idx = rows.map((r, i) => (r.tag === sg ? i : -1)).filter((i) => i >= 0);
    const S = out.seg[sg] = { frames: idx.length };
    for (const bi of [0, 1]) {
      const id = bi ? 'foe' : 'me'; const B = S[id] = {};
      // foot slide
      const slides = []; const steps = []; const run = [null, null]; let planted = 0; const st3 = [];
      for (const i of idx) {
        const p = rows[i - 1]; const c = rows[i]; if (!p || p.tag !== sg || c.f !== p.f + 1) { run[0] = run[1] = null; continue; }
        const rootStep = Math.hypot(c.b[bi].r[0] - p.b[bi].r[0], c.b[bi].r[2] - p.b[bi].r[2]); if (rootStep > 0.5) { run[0] = run[1] = null; continue; }
        for (const k of [0, 1]) {
          const f = c.b[bi].p[k], fp = p.b[bi].p[k], o = c.b[bi].p[1 - k]; if (!f || !fp) continue;
          const isPl = f[1] < floors[bi] + 0.05 && (!o || f[1] <= o[1]) && !(f[1] - fp[1] > 0.002);
          if (f[1] < floors[bi] + 0.03 && (!o || f[1] <= o[1])) st3.push(Math.hypot(f[0] - fp[0], f[2] - fp[2]));   // footGlide's stance read (3 cm)
          if (isPl) { const s = Math.hypot(f[0] - fp[0], f[2] - fp[2]); slides.push(s); planted++; run[k] = (run[k] ?? 0) + s; }
          else if (run[k] !== null) { steps.push(run[k]); run[k] = null; }
        }
      }
      for (const k of [0, 1]) if (run[k] !== null) steps.push(run[k]);
      B.stance3CmS = st3.length ? r1(mean(st3) * 60 * 100) : null; B.planted = planted; B.slideCmS = slides.length ? r1(mean(slides) * 60 * 100) : null; B.slideP90Cm = r2((pct(slides, 0.9) ?? 0) * 100); B.cmPerStep = r2((mean(steps) ?? 0) * 100); B.cmPerStepP90 = r2((pct(steps, 0.9) ?? 0) * 100); B.steps = steps.length;
      // the hands on the ball
      const apex = [], two = [], rel = [];
      for (const i of idx) {
        const c = rows[i], p = rows[i - 1], n = rows[i + 1]; if (!c.ball) continue;
        const P = c.b[bi].p; const pl = [palm(P[2], P[4]), palm(P[3], P[5])]; const gs = pl.map((q) => gap(q, c.ball));
        if (c.hold === -1 && p && n && p.ball && n.ball && c.ball[1] > p.ball[1] && c.ball[1] >= n.ball[1] && c.ball[1] > 0.4 && c.ball[1] < 1.5) {
          const near = Math.min(...gs); const carrier = c.carry && ((bi === 0 && c.poss === 'mine') || (bi === 1 && c.poss !== 'mine'));
          if (carrier && near < 0.7) apex.push(near);
        }
        if (c.hold === bi) {
          const free = gs[0] < gs[1] ? gs[1] : gs[0];   // the holding hand is the nearer one (the ball hangs from it)
          if (free < 0.25) two.push(Math.max(0, free));
          if (n && n.hold !== bi) rel.push({ near: Math.min(...gs), free });
        }
      }
      B.apexN = apex.length; B.apexPalmCm = r1((pct(apex, 0.5) ?? NaN) * 100); B.apexPalmP90Cm = r1((pct(apex, 0.9) ?? NaN) * 100); B.apexWithin3cm = apex.length ? r1(100 * apex.filter((g) => g <= 0.03).length / apex.length) : null;
      B.twoHandN = two.length; B.freeHandCm = r1((pct(two, 0.5) ?? NaN) * 100); B.freeHandP90Cm = r1((pct(two, 0.9) ?? NaN) * 100);
      B.releases = rel.map((x) => [r1(x.near * 100), r1(x.free * 100)]);
      // the look: a defender's head on the man's chest
      const errs = [], yerrs = [];
      for (const i of idx) {
        const c = rows[i]; const hf = c.b[bi].hf; const hd = c.b[bi].p[6]; if (!hf || !hd) continue;
        const defending = bi === 0 ? c.poss !== 'mine' : c.poss === 'mine'; if (!defending) continue;
        if (c.hold === -1 && c.ball && c.ball[1] > 1.8) continue;   // a shot in the air: the ball is what to watch, not graded here
        const m = c.b[1 - bi].r; const dir = [m[0] - hd[0], m[1] + CHEST_Y - hd[1], m[2] - hd[2]];
        const a = ang(hf, dir); if (a !== null) { errs.push(a); yerrs.push(yawErr(hf, dir)); }
      }
      B.lookN = errs.length; B.lookErrDeg = r1(pct(errs, 0.5)); B.lookErrP90Deg = r1(pct(errs, 0.9)); B.lookYawErrDeg = r1(pct(yerrs, 0.5));
    }
  }
  // pops per segment (the rig's pop list carries absolute frames)
  const tagAt = new Map(rows.map((r) => [r.f, r.tag]));
  for (const [id, P] of Object.entries((R.analysis && R.analysis.perBody) || {})) {
    const o = out.pops[id] = { total: P.pops, severe: P.severe, bySeg: {} };
    for (const [f, bone, v] of P.popList || []) { const t = tagAt.get(f) || '(between)'; const x = o.bySeg[t] ??= { pops: 0, severe: 0, bones: {} }; x.pops++; if (v >= 3000) x.severe++; x.bones[bone] = (x.bones[bone] || 0) + 1; }
  }
  const ms = rows.map((r) => r.ms).filter((x) => isFinite(x));
  out.cost = { meanMs: r2(mean(ms) ?? 0), p95Ms: r2(pct(ms, 0.95) ?? 0), maxMs: r2(Math.max(0, ...ms)) };
  out.trace = R.trace ? { n: R.trace.n } : null;
  return out;
}

const A = files.map(analyse);
const cols = A.map((a) => a.file.replace(/^ext-onevone-pro-/, '').replace(/\.json$/, ''));
console.log('runs: ' + cols.join('  |  '));
const keys = [...new Set(A.flatMap((a) => Object.keys(a.seg)))];
const line = (label, get) => console.log(label.padEnd(44) + A.map((a) => String(get(a) ?? '-').padStart(14)).join(''));
for (const sg of keys) {
  console.log(`\n── ${sg} (${A.map((a) => a.seg[sg]?.frames ?? 0).join(' / ')} frames)`);
  for (const id of ['me', 'foe']) {
    line(`  ${id} foot slide cm/s while planted`, (a) => a.seg[sg]?.[id]?.slideCmS);
    line(`  ${id} foot slide cm per step (mean / p90)`, (a) => { const b = a.seg[sg]?.[id]; return b ? `${b.cmPerStep}/${b.cmPerStepP90}` : null; });
    line(`  ${id} foot slide p90 cm a frame`, (a) => a.seg[sg]?.[id]?.slideP90Cm);
    line(`  ${id} stance foot (3 cm) slide cm/s`, (a) => a.seg[sg]?.[id]?.stance3CmS);
    if (A.some((a) => a.seg[sg]?.[id]?.apexN)) line(`  ${id} dribble-top palm gap cm (p50/p90, n)`, (a) => { const b = a.seg[sg]?.[id]; return b ? `${b.apexPalmCm}/${b.apexPalmP90Cm} n${b.apexN}` : null; });
    if (A.some((a) => a.seg[sg]?.[id]?.twoHandN)) line(`  ${id} free hand on held ball cm (p50/p90, n)`, (a) => { const b = a.seg[sg]?.[id]; return b ? `${b.freeHandCm}/${b.freeHandP90Cm} n${b.twoHandN}` : null; });
    if (A.some((a) => a.seg[sg]?.[id]?.releases?.length)) line(`  ${id} at release: hands cm (near/free)`, (a) => (a.seg[sg]?.[id]?.releases || []).map((x) => x.join('/')).join(' '));
    if (A.some((a) => a.seg[sg]?.[id]?.lookN)) line(`  ${id} head off the man's chest deg (p50/p90, yaw)`, (a) => { const b = a.seg[sg]?.[id]; return b && b.lookN ? `${b.lookErrDeg}/${b.lookErrP90Deg} y${b.lookYawErrDeg}` : null; });
  }
  line('  pops me (severe)', (a) => { const x = a.pops.me?.bySeg[sg]; return x ? `${x.pops} (${x.severe})` : '0'; });
  line('  pops foe (severe)', (a) => { const x = a.pops.foe?.bySeg[sg]; return x ? `${x.pops} (${x.severe})` : '0'; });
}
console.log('');
line('pops whole run me / foe (severe)', (a) => `${a.pops.me?.total}(${a.pops.me?.severe})/${a.pops.foe?.total}(${a.pops.foe?.severe})`);
line('polish cost ms a frame mean / p95 / max', (a) => `${a.cost.meanMs}/${a.cost.p95Ms}/${a.cost.maxMs}`);
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(A, null, 1));
