// lane/hoops-anim (2026-12-14): THE ANIMATION METER — pops per minute, the defender's foot slide and the hands on the ball, measured on
// the DRAWN pose (what the player sees) of every body in the 1v1 or the 3v3, on the hoops-gap rig's deterministic clock.
//   node scripts/probes/hoops-gap/drive.mjs <onevone|threevthree> ext <outDir>   with EXT=scripts/probes/hoops-anim/anim-ext.mjs
//   env: FEEL (knobs), FRAMES (game frames to play, default 3600 = 1 min), AE_FORCE=def,off,... (the possession seams, one every
//        AE_POSS_F frames: a spread of play the bot alone may not reach), TAG.
//
// WHY A NEW RECORDER. hoops-gap's page.js records in onAfterRender with add(): it runs AFTER animPolish (lane/anim-polish) has put its
// bones back, so it reads the pose BEFORE the polish layer — not the pose that was drawn. This recorder reads twice a frame:
//   · BASE  — onBeforeCameraRender, added normally: after every layer but animPolish (which moves itself to the bottom every frame);
//   · DRAWN — onAfterRender, inserted FIRST (after the mount, so ahead of animPolish's own restore): the pose the camera drew.
//
// THE POP (documented; the rig's own test, unchanged since hoops-motion so numbers line up): a watched bone (20: hips, spine ×3, neck,
// head, shoulders, arms, forearms, hands, thighs, shins, feet) whose LOCAL rotation turns ≥ 600 °/s in one frame (≥ 10° at 60 fps),
// ≥ 3.5× the median of its speed over the 6 frames either side (floored at 60 °/s) and ≥ 3× its speed 3 frames away. A bone moving fast at
// its own pace (a swing, a dribble) is not a pop; one frame far off its neighbours is. SEVERE ≥ 3000 °/s (50° in a frame). Frames within 3
// of a possession reset or a > 0.5 m root jump are not counted (a placement, not animation). POPS/MIN = pops ÷ (counted frames / 3600).
//
// CAUSE of each pop (from what changed that frame on that body): 'reset' (root jumped), 'clip-in' (a clip started or its weight rose
// > 0.25), 'clip-out' (a clip stopped / dropped), 'wrap' (a looping clip's frame went back: a seam), 'ik' (animPolish's foot lock or hand
// weight switched), 'drawn-only' (the pop is in the drawn pose but not the base: animPolish made it), 'base' (none of these: a layer).
//
// FOOT SLIDE (the defence): a foot is planted when it is the lower foot, within 5 cm of the body's 5th-percentile foot height and not
// rising (> 2 mm a frame) — page.js's test; its slide is its drawn XZ travel that frame. Reported per body while it plays a defensive
// loop (bball_defend_* / *backpedal* / closeout) AND its root moves ≥ 0.5 m/s: cm a frame p50 / p90, and the share over 3 cm.
//
// HANDS ON THE BALL: the palm (wrist + 8 cm along the forearm) to the ball's surface, both hands, on every frame a body HOLDS the ball
// (parented under it) while a finish clip plays (layup / finger roll / floater / euro / reverse / hook / runner / power / scoop). Per clip:
// the guide hand (the hand NOT holding the ball) — p50, p90 and max cm.
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ ev, runFrames, waitGame, say, result, MODE, OUT }) {
  const FRAMES = Number(process.env.FRAMES ?? 3600);
  const FORCE = (process.env.AE_FORCE ?? '').split(',').filter(Boolean);
  const POSS_F = Number(process.env.AE_POSS_F ?? 600);
  await waitGame(800);
  const ok = await ev(([MODE, MAXF]) => {
    const dev = window.__FEL_DEV__; const scene = dev.scene; const S = () => scene.metadata[MODE];
    const topOf = (n) => { while (n && n.parent) n = n.parent; return n; };
    const clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const WATCH = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
    const NW = WATCH.length;
    const skelOf = (root) => scene.skeletons.find((s) => s.bones.length && s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); }));
    const want = [];
    const h = dev.hero && dev.hero(); if (h) want.push(['me', topOf(h)]);
    const s = S();
    if (MODE === 'onevone' && s && s.foeRoot) want.push(['foe', topOf(s.foeRoot)]);
    if (MODE === 'threevthree' && s && s.jobs) for (const j of s.jobs()) if (j.id !== 'me' && j.root) want.push([j.id, topOf(j.root)]);
    const B = [];
    for (const [id, root] of want) {
      const sk = skelOf(root); if (!sk) continue;
      const by = new Map(); for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by.set(clean(t.name), t); }
      B.push({ id, root, sk, set: new Set(by.values()), w: WATCH.map((n) => by.get(n) || null), lf: by.get('LeftFoot'), rf: by.get('RightFoot'), lh: by.get('LeftHand'), rh: by.get('RightHand'), lfa: by.get('LeftForeArm'), rfa: by.get('RightForeArm') });
    }
    const NB = B.length;
    const qb = new Float32Array(MAXF * NB * NW * 4), qd = new Float32Array(MAXF * NB * NW * 4);
    const K = 16;   // root x y z yaw | lf xyz | rf xyz | palmL→ball surface | palmR→ball surface | holder(0/1: this body) | holdHand (0 none, 1 L, 2 R) | polish feet code | polish hands code
    const pos = new Float32Array(MAXF * NB * K);
    const clipId = new Int16Array(MAXF * NB).fill(-1);   // the heaviest playing clip
    const names = []; const nameIx = new Map(); const nid = (n) => { let i = nameIx.get(n); if (i === undefined) { i = names.length; names.push(n); nameIx.set(n, i); } return i; };
    const ev2 = [];   // per frame per body: clip events [frame, bi, kind, name]
    const prevW = B.map(() => new Map()); const prevF = B.map(() => new Map());
    const groupBody = new WeakMap();
    const bodyOfGroup = (g) => { let bi = groupBody.get(g); if (bi !== undefined) return bi; const t = g.targetedAnimations[0] && g.targetedAnimations[0].target; bi = -1; for (let k = 0; k < NB; k++) if (t && (B[k].set.has(t) || B[k].root === t)) { bi = k; break; } groupBody.set(g, bi); return bi; };
    const ball = () => scene.getMeshByName('ball');
    const pol = scene.metadata.animPolish || {};
    const AE = window.__ae = { F: 0, rec: false, B: B.map((b) => b.id), names, ev2, frame0: 0 };
    const readQ = (arr, F) => { for (let bi = 0; bi < NB; bi++) { const b = B[bi]; for (let j = 0; j < NW; j++) { const t = b.w[j]; const o = ((F * NB + bi) * NW + j) * 4; if (!t) { arr[o] = NaN; continue; } const q = t.rotationQuaternion; if (q) { arr[o] = q.x; arr[o + 1] = q.y; arr[o + 2] = q.z; arr[o + 3] = q.w; } else { const r = t.rotation; const Q = scene.activeCamera.absoluteRotation.constructor.FromEulerAngles(r.x, r.y, r.z); arr[o] = Q.x; arr[o + 1] = Q.y; arr[o + 2] = Q.z; arr[o + 3] = Q.w; } } } };
    let lastBaseFrame = -1;
    scene.onBeforeCameraRenderObservable.add(() => { if (!AE.rec || AE.F >= MAXF) return; const fid = scene.getFrameId(); if (fid === lastBaseFrame) return; lastBaseFrame = fid; readQ(qb, AE.F); });
    const holderInfo = () => { const bl = ball(); if (!bl || !bl.parent) return [-1, 0]; for (let n = bl.parent, i = 0; n && i < 10; n = n.parent, i++) for (let k = 0; k < NB; k++) { if (n === B[k].lh) return [k, 1]; if (n === B[k].rh) return [k, 2]; if (B[k].set.has(n) || B[k].root === n) return [k, 0]; } return [-1, 0]; };
    const palm = (hand, fa, bc) => { if (!hand || !fa) return NaN; const hp = hand.getAbsolutePosition(), fp = fa.getAbsolutePosition(); let dx = hp.x - fp.x, dy = hp.y - fp.y, dz = hp.z - fp.z; const L = Math.hypot(dx, dy, dz) || 1; const px = hp.x + dx / L * 0.08, py = hp.y + dy / L * 0.08, pz = hp.z + dz / L * 0.08; return Math.hypot(bc.x - px, bc.y - py, bc.z - pz) - 0.12; };
    const footCode = (d) => (d ? d.feet.map((m) => (m === 'locked' ? 1 : m === 'catch' ? 2 : 0)).reduce((a, x, i) => a + x * (i ? 3 : 1), 0) : 0);
    const handCode = (d) => (d ? (d.hands[0] > 0.02 ? 1 : 0) + (d.hands[1] > 0.02 ? 2 : 0) : 0);
    scene.onAfterRenderObservable.add(() => {
      if (!AE.rec || AE.F >= MAXF) return;
      const F = AE.F;
      readQ(qd, F);
      const [hb, hh] = holderInfo(); const bl = ball(); const bc = bl ? bl.getAbsolutePosition() : null;
      for (let bi = 0; bi < NB; bi++) {
        const b = B[bi]; const o = (F * NB + bi) * K; const r = b.root.getAbsolutePosition(); const m = b.root.getWorldMatrix().m;
        pos[o] = r.x; pos[o + 1] = r.y; pos[o + 2] = r.z; pos[o + 3] = Math.atan2(m[8], m[10]);
        const lf = b.lf.getAbsolutePosition(), rf = b.rf.getAbsolutePosition();
        pos[o + 4] = lf.x; pos[o + 5] = lf.y; pos[o + 6] = lf.z; pos[o + 7] = rf.x; pos[o + 8] = rf.y; pos[o + 9] = rf.z;
        pos[o + 10] = bc ? palm(b.lh, b.lfa, bc) : NaN; pos[o + 11] = bc ? palm(b.rh, b.rfa, bc) : NaN;
        pos[o + 12] = hb === bi ? 1 : 0; pos[o + 13] = hb === bi ? hh : 0;
        const d = pol[b.id] ? pol[b.id].debug : null; pos[o + 14] = footCode(d); pos[o + 15] = handCode(d);
      }
      // clips: the heaviest per body, and the events (start / stop / big weight change / wrap)
      const best = new Array(NB).fill(null), bestW = new Array(NB).fill(0); const seen = B.map(() => new Set());
      for (const g of scene.animationGroups) {
        if (!g.isPlaying) continue; const bi = bodyOfGroup(g); if (bi < 0) continue;
        const w = g.weight < 0 ? 1 : g.weight; const nm = g.name.replace(/_c\d+$/, '');
        seen[bi].add(g);
        const pw = prevW[bi].get(g); if (pw === undefined) { if (w > 0.02) ev2.push([F, bi, 'in', nm, +w.toFixed(2)]); } else if (w - pw > 0.25) ev2.push([F, bi, 'in', nm, +w.toFixed(2)]); else if (pw - w > 0.25) ev2.push([F, bi, 'out', nm, +w.toFixed(2)]);
        prevW[bi].set(g, w);
        const a = g.animatables && g.animatables[0]; const fr = a ? a.masterFrame : NaN; const pf = prevF[bi].get(g);
        if (g.loopAnimation && isFinite(fr) && isFinite(pf) && fr < pf - 0.5 && w > 0.2) ev2.push([F, bi, 'wrap', nm, +w.toFixed(2)]);
        prevF[bi].set(g, fr);
        if (w > bestW[bi]) { bestW[bi] = w; best[bi] = nm; }
      }
      for (let bi = 0; bi < NB; bi++) { for (const [g, w] of prevW[bi]) if (!seen[bi].has(g)) { if (w > 0.2) ev2.push([F, bi, 'out', g.name.replace(/_c\d+$/, ''), 0]); prevW[bi].delete(g); prevF[bi].delete(g); } clipId[F * NB + bi] = best[bi] ? nid(best[bi]) : -1; }
      AE.F++;
    }, undefined, true);
    AE.start = () => { AE.rec = true; AE.F = 0; AE.frame0 = window.__frameNo || 0; };
    AE.stop = () => { AE.rec = false; return AE.F; };
    AE.analyse = () => {
      const n = AE.F; const out = { frames: n, bodies: {}, names };
      const ang = (arr, F, bi, j) => { const o = ((F * NB + bi) * NW + j) * 4, p = (((F - 1) * NB + bi) * NW + j) * 4; const d = Math.abs(arr[o] * arr[p] + arr[o + 1] * arr[p + 1] + arr[o + 2] * arr[p + 2] + arr[o + 3] * arr[p + 3]); return 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI * 60; };
      const cuts = new Set();
      for (let i = 1; i < n; i++) for (let bi = 0; bi < NB; bi++) { const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K; if (Math.hypot(pos[o] - pos[p], pos[o + 2] - pos[p + 2]) > 0.5) for (let d = -3; d <= 3; d++) cuts.add(i + d); }
      const evAt = new Map(); for (const e of ev2) { const k = e[0] * 16 + e[1]; (evAt.get(k) || evAt.set(k, []).get(k)).push(e); }
      const popsOf = (arr, bi) => {
        const list = [];
        for (let j = 0; j < NW; j++) {
          const w = new Float32Array(n); for (let i = 1; i < n; i++) { const v = ang(arr, i, bi, j); w[i] = isFinite(v) ? v : 0; }
          for (let i = 1; i < n; i++) {
            if (cuts.has(i)) continue;
            const nb = []; for (let k = Math.max(1, i - 6); k <= Math.min(n - 1, i + 6); k++) if (k !== i) nb.push(w[k]); nb.sort((a, b) => a - b);
            const med = nb[Math.floor(nb.length / 2)] || 0; const side = Math.max(w[i - 3] || 0, w[i + 3] || 0);
            if (w[i] >= 600 && w[i] >= 3.5 * Math.max(med, 60) && w[i] >= 3 * side) list.push([i, j, Math.round(w[i])]);
          }
        }
        return list;
      };
      const counted = n - [...cuts].filter((i) => i >= 1 && i < n).length;
      out.countedFrames = counted;
      for (let bi = 0; bi < NB; bi++) {
        const drawn = popsOf(qd, bi), base = popsOf(qb, bi);
        const baseSet = new Set(base.map(([i, j]) => i * 32 + j));
        const cause = (i, j) => {
          const near = []; for (let d = -2; d <= 0; d++) { const e = evAt.get((i + d) * 16 + bi); if (e) near.push(...e); }
          const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K;
          const ikFoot = pos[o + 14] !== pos[p + 14], ikHand = pos[o + 15] !== pos[p + 15];
          if (!baseSet.has(i * 32 + j) && !baseSet.has((i - 1) * 32 + j) && !baseSet.has((i + 1) * 32 + j)) return 'drawn-only' + (ikFoot ? '+foot' : '') + (ikHand ? '+hand' : '');
          if (near.some((e) => e[2] === 'wrap')) return 'wrap';
          if (near.some((e) => e[2] === 'in')) return 'clip-in';
          if (near.some((e) => e[2] === 'out')) return 'clip-out';
          if (pos[o + 12] !== pos[p + 12] || pos[o + 13] !== pos[p + 13]) return 'ball-hand';
          if (ikFoot || ikHand) return 'ik';
          return 'base';
        };
        const R = { pops: drawn.length, severe: drawn.filter((x) => x[2] >= 3000).length, basePops: base.length, perMin: +(drawn.length / (counted / 3600)).toFixed(1), basePerMin: +(base.length / (counted / 3600)).toFixed(1), byBone: {}, byCause: {}, byClip: {}, list: [] };
        for (const [i, j, v] of drawn) {
          const c = cause(i, j); const cl = names[clipId[i * NB + bi]] || '-';
          R.byBone[WATCH[j]] = (R.byBone[WATCH[j]] || 0) + 1; R.byCause[c] = (R.byCause[c] || 0) + 1; R.byClip[cl] = (R.byClip[cl] || 0) + 1;
          if (R.list.length < 400) R.list.push([AE.frame0 + i, WATCH[j], v, c, cl, (evAt.get(i * 16 + bi) || []).map((e) => e[2] + ':' + e[3]).join(' ').slice(0, 160)]);
        }
        // the defender's foot slide
        const fy = []; for (let i = 0; i < n; i++) { const o = (i * NB + bi) * K; fy.push(pos[o + 5], pos[o + 8]); }
        fy.sort((a, b) => a - b); const floorY = fy[Math.floor(fy.length * 0.05)] ?? 0.06;
        const slides = [], slidesAll = [];
        for (let i = 1; i < n; i++) {
          if (cuts.has(i)) continue;
          const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K; const cl = names[clipId[i * NB + bi]] || '';
          const def = /defend|backpedal|closeout/.test(cl); const v = Math.hypot(pos[o] - pos[p], pos[o + 2] - pos[p + 2]) * 60;
          for (const [fa, ob] of [[4, 7], [7, 4]]) {
            const y = pos[o + fa + 1], yWas = pos[p + fa + 1], yo = pos[o + ob + 1];
            if (y < floorY + 0.05 && y <= yo && !(y - yWas > 0.002)) { const sl = Math.hypot(pos[o + fa] - pos[p + fa], pos[o + fa + 2] - pos[p + fa + 2]); if (v >= 0.5) { slidesAll.push(sl); if (def) slides.push(sl); } }
          }
        }
        const pc = (a, q) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); return +(s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))] * 100).toFixed(2); };
        R.defSlide = { frames: slides.length, p50: pc(slides, 0.5), p90: pc(slides, 0.9), over3: slides.length ? +(100 * slides.filter((x) => x > 0.03).length / slides.length).toFixed(1) : null, cmPerS: slides.length ? +(slides.reduce((a, b) => a + b, 0) / slides.length * 6000).toFixed(1) : null };
        R.moveSlide = { frames: slidesAll.length, p50: pc(slidesAll, 0.5), p90: pc(slidesAll, 0.9), over3: slidesAll.length ? +(100 * slidesAll.filter((x) => x > 0.03).length / slidesAll.length).toFixed(1) : null };
        // hands on a held ball through a finish clip
        const fin = {};
        for (let i = 0; i < n; i++) {
          const o = (i * NB + bi) * K; if (pos[o + 12] !== 1) continue; const cl = names[clipId[i * NB + bi]] || '';
          if (!/layup|finger_roll|floater|euro|reverse|hook|runner|power|scoop|jumpshot|pullup|fade|stepback/.test(cl)) continue;
          const hh = pos[o + 13]; const guide = hh === 1 ? pos[o + 11] : hh === 2 ? pos[o + 10] : Math.max(pos[o + 10], pos[o + 11]);
          (fin[cl] || (fin[cl] = [])).push(guide);
        }
        R.guideHand = {}; for (const [cl, a] of Object.entries(fin)) R.guideHand[cl] = { frames: a.length, p50: pc(a, 0.5), p90: pc(a, 0.9), max: pc(a, 1), min: pc(a, 0), within5: +(100 * a.filter((x) => x <= 0.05).length / a.length).toFixed(0) };
        out.bodies[B[bi].id] = R;
      }
      return out;
    };
    return B.map((b) => b.id).join(',') + ' polish:' + Object.keys(pol).join('/');
  }, [MODE, FRAMES + 60]);
  say('anim recorder: ' + ok);
  await ev(() => { window.__ae.start(); window.__hg.bot.on = true; });
  let done = 0, k = 0;
  while (done < FRAMES) {
    if (FORCE.length && done % POSS_F === 0) { const side = FORCE[k++ % FORCE.length]; await ev(([m, sd]) => { const s = window.__FEL_DEV__.scene.metadata[m]; if (sd === 'def') s.defend(); else s.offense(); }, [MODE, side]); }
    const step = Math.min(60, FRAMES - done); await runFrames(step); done += step;
    const st = await ev((m) => { const s = window.__FEL_DEV__.scene.metadata[m]; return { ended: !!(s.ended && s.ended()), ph: window.__phase }; }, MODE);
    if (st.ended || st.ph === 'ended') { say('game ended at ' + done); break; }
    if (done % 600 === 0) say('frames ' + done);
  }
  await ev(() => { window.__hg.bot.on = false; window.__ae.stop(); });
  result.anim = await ev(() => window.__ae.analyse());
  result.animEv = await ev(() => window.__ae.ev2.slice(0, 4000));
  const sum = {}; for (const [id, R] of Object.entries(result.anim.bodies)) sum[id] = `pops ${R.pops} (${R.severe} sev) = ${R.perMin}/min, base ${R.basePerMin}/min; def slide p50 ${R.defSlide.p50} p90 ${R.defSlide.p90} cm (${R.defSlide.frames} f)`;
  say(JSON.stringify(sum, null, 1));
  fs.writeFileSync(path.join(OUT, `anim-${MODE}-${process.env.TAG || 'run'}.json`), JSON.stringify(result.anim));
}
