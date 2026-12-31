// hoops-step-route (2026-12-25): THE DEFENDERS' FEET, IN PLAY — by possession, not by clip name.
//   node scripts/probes/hoops-gap/drive.mjs <onevone|threevthree> ext <outDir>   with EXT=scripts/probes/hoops-gap/def-feet-ext.mjs
//   env: FEEL (knobs), FRAMES (game frames, default 3600), DF_FORCE=off,def,... (a possession seam every DF_POSS_F frames, default 600),
//        SEED, TAG, NODRAW=1 WD_OFF=1 (no rasterising: the recorder reads transforms).
//
// WHY NOT anim-ext.mjs's "def slide". That meter counts a frame only while the body's heaviest clip is named /defend|backpedal|closeout/.
// A state-choice change that sends a defender's diagonal travel to `bball_mc_run` or `bball_def_cross_run_*` takes those frames OUT of
// that meter: it would read better without one foot sliding less. This recorder files a frame by WHO IS DEFENDING:
//   · 1v1: the mode's own possession (scene.metadata.onevone.possession(): 'mine' = the rival defends, 'defense' = the hero defends);
//   · 3v3: the side that does not hold the ball (the ball's parent chain; in a pass or a shot's flight, the side that last did not).
// Both numbers are printed: `all` (every defending frame the body moves >= 0.5 m/s, whatever plays) is the judge; `clipNamed` is the old
// meter's set, for the line back to docs/FEEL-PANEL.md's 1.99 / 9.99.
//
// THE PLANTED FOOT (page.js analyse, unchanged): the lower foot, within 5 cm of the body's 5th-percentile foot height, not rising more
// than 2 mm a frame; its slide is its drawn XZ travel that frame (read in onAfterRender, inserted first: the pose the camera drew).
// Frames within 3 of a > 0.5 m root jump are not counted (a placement). Per body and pooled over the AI defenders: planted frames,
// p50 / p90 cm a frame, the share over 3 cm; then the same by clip and by travel against the chest (fwd < 30 deg, fwd-diag 30-60,
// side 60-120, back-diag 120-150, back > 150) and by speed band.
import fs from 'node:fs';
import path from 'node:path';

export default async function ({ ev, runFrames, waitGame, say, result, MODE, OUT }) {
  const FRAMES = Number(process.env.FRAMES ?? 3600);
  const FORCE = (process.env.DF_FORCE ?? '').split(',').filter(Boolean);
  const POSS_F = Number(process.env.DF_POSS_F ?? 600);
  await waitGame(800);
  const ids = await ev(([MODE, MAXF]) => {
    const dev = window.__FEL_DEV__; const scene = dev.scene; const S = () => scene.metadata[MODE];
    const topOf = (n) => { while (n && n.parent) n = n.parent; return n; };
    const clean = (n) => String(n).replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '').replace(/_p\d+$/, '');
    const skelOf = (root) => scene.skeletons.find((s) => s.bones.length && s.bones.some((b) => { const t = b.getTransformNode(); return t && t.isDescendantOf(root); }));
    const want = []; const h = dev.hero && dev.hero(); if (h) want.push(['me', topOf(h)]);
    const s = S();
    if (MODE === 'onevone' && s && s.foeRoot) want.push(['foe', topOf(s.foeRoot)]);
    if (MODE === 'threevthree' && s && s.jobs) for (const j of s.jobs()) if (j.id !== 'me' && j.root) want.push([j.id, topOf(j.root)]);
    const B = [];
    for (const [id, root] of want) { const sk = skelOf(root); if (!sk) continue; const by = new Map(); for (const b of sk.bones) { const t = b.getTransformNode(); if (t) by.set(clean(t.name), t); } B.push({ id, root, set: new Set(by.values()), lf: by.get('LeftFoot'), rf: by.get('RightFoot'), la: by.get('LeftArm'), ra: by.get('RightArm'), hd: by.get('Head') }); }
    const NB = B.length; const K = 16;   // root x z yaw | lf xyz | rf xyz | defending | clip id | lane/hoops-steps: the chest's way (off the two shoulders), the head's, the ball xyz
    const pos = new Float32Array(MAXF * NB * K); const names = []; const nameIx = new Map(); const nid = (n) => { let i = nameIx.get(n); if (i === undefined) { i = names.length; names.push(n); nameIx.set(n, i); } return i; };
    const groupBody = new WeakMap();
    const bodyOfGroup = (g) => { let bi = groupBody.get(g); if (bi !== undefined) return bi; const t = g.targetedAnimations[0] && g.targetedAnimations[0].target; bi = -1; for (let k = 0; k < NB; k++) if (t && (B[k].set.has(t) || B[k].root === t)) { bi = k; break; } groupBody.set(g, bi); return bi; };
    const isFoe = (id) => id.startsWith('foe');
    let defSide = '';   // 'foe' = the rival side defends, 'us' = the hero's side defends
    const holderSide = () => { const bl = scene.getMeshByName('ball'); if (!bl || !bl.parent) return ''; for (let n = bl.parent, i = 0; n && i < 12; n = n.parent, i++) for (const b of B) if (b.set.has(n) || b.root === n) return isFoe(b.id) ? 'foe' : 'us'; return ''; };
    const DF = window.__df = { F: 0, rec: false, ids: B.map((b) => b.id), names };
    scene.onAfterRenderObservable.add(() => {
      if (!DF.rec || DF.F >= MAXF) return;
      const F = DF.F;
      if (MODE === 'onevone') { const p = S().possession && S().possession(); defSide = p === 'mine' ? 'foe' : p === 'defense' ? 'us' : ''; }
      else { const hs = holderSide(); if (hs) defSide = hs === 'foe' ? 'us' : 'foe'; }
      const best = new Array(NB).fill(null), bestW = new Array(NB).fill(0);
      for (const g of scene.animationGroups) { if (!g.isPlaying) continue; const bi = bodyOfGroup(g); if (bi < 0) continue; const w = g.weight < 0 ? 1 : g.weight; if (w > bestW[bi]) { bestW[bi] = w; best[bi] = g.name.replace(/_c\d+$/, ''); } }
      for (let bi = 0; bi < NB; bi++) {
        const b = B[bi]; const o = (F * NB + bi) * K; const r = b.root.getAbsolutePosition(); const m = b.root.getWorldMatrix().m;
        pos[o] = r.x; pos[o + 1] = r.z; pos[o + 2] = Math.atan2(m[8], m[10]);
        const lf = b.lf.getAbsolutePosition(), rf = b.rf.getAbsolutePosition();
        pos[o + 3] = lf.x; pos[o + 4] = lf.y; pos[o + 5] = lf.z; pos[o + 6] = rf.x; pos[o + 7] = rf.y; pos[o + 8] = rf.z;
        pos[o + 9] = defSide && (defSide === 'foe') === isFoe(b.id) ? 1 : 0;
        pos[o + 10] = best[bi] ? nid(best[bi]) : -1;
        if (b.la && b.ra) { const a = b.la.getAbsolutePosition(), c = b.ra.getAbsolutePosition(); let x = -(c.z - a.z), z = c.x - a.x; if (x * m[8] + z * m[10] < 0 && !b.flip) b.flip = F ? 1 : -1; if (b.flip === -1) { x = -x; z = -z; } pos[o + 11] = Math.atan2(x, z); }
        if (b.hd) { const h = b.hd.getWorldMatrix().m; pos[o + 12] = Math.atan2(h[8], h[10]); }
        const bl = scene.getMeshByName('ball'); if (bl) { const p = bl.getAbsolutePosition(); pos[o + 13] = p.x; pos[o + 14] = p.y; pos[o + 15] = p.z; }
      }
      if (window.__dfDbg !== undefined) { (DF.dbg ??= []).push(window.__dfDbg); window.__dfDbg = ''; }   // a mode-side debug string a frame, when a temporary instrument sets one
      DF.F++;
    }, undefined, true);
    DF.start = () => { DF.rec = true; DF.F = 0; };
    DF.dump = () => { const u = new Uint8Array(pos.buffer, 0, DF.F * NB * K * 4); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return { frames: DF.F, NB, K, ids: DF.ids, names, pos: btoa(s), ...(DF.dbg ? { dbg: DF.dbg } : {}) }; };
    return DF.ids;
  }, [MODE, FRAMES + 60]);
  say('def-feet recorder: ' + ids.join(','));
  await ev(() => { window.__df.start(); window.__hg.bot.on = true; });
  let done = 0, k = 0;
  while (done < FRAMES) {
    if (FORCE.length && done % POSS_F === 0) { const side = FORCE[k++ % FORCE.length]; await ev(([m, sd]) => { const s = window.__FEL_DEV__.scene.metadata[m]; if (sd === 'def') s.defend(); else s.offense(); }, [MODE, side]); }
    const step = Math.min(60, FRAMES - done); await runFrames(step); done += step;
    const st = await ev((m) => { const s = window.__FEL_DEV__.scene.metadata[m]; return { ended: !!(s.ended && s.ended()), ph: window.__phase }; }, MODE);
    if (st.ended || st.ph === 'ended') { say('game ended at ' + done); break; }
  }
  await ev(() => { window.__hg.bot.on = false; window.__df.rec = false; });
  const D = await ev(() => window.__df.dump());
  const file = path.join(OUT, `deffeet-${MODE}-s${process.env.SEED ?? 7}-${process.env.TAG || 'run'}.json`);
  fs.writeFileSync(file, JSON.stringify(D));
  result.log = await ev(() => window.__LOG); result.bot = await ev(() => window.__hg.bot.tally);
  result.defFeet = { file, frames: D.frames, ids: D.ids };
  say(`wrote ${file} (${D.frames} frames): read it with scripts/probes/hoops-gap/def-feet-read.mjs`);
}
