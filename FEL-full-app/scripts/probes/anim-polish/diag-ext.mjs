// lane/anim-polish: WHERE DOES THE DRAWN BALL MOVE? (diagnostic, drive.mjs `ext`): the first N frames after the go, per frame — who the
// ball hangs from, the ball's world position as cached at three points (the start of the before-camera pass, after it, after the active
// meshes were evaluated = drawn), and the polish layer's state (feet, hands, look, eased bones).
export default async function ({ ev, runFrames, say, result }) {
  await ev(() => {
    const dev = window.__FEL_DEV__; const scene = dev.scene; const pol = scene.metadata.animPolish || {};
    const ball = () => scene.getMeshByName('ball'); const r5 = (x) => Math.round(x * 1e5) / 1e5;
    const wp = (b) => { const m = b.getWorldMatrix().m; return [r5(m[12]), r5(m[13]), r5(m[14])]; };   // the CACHED world matrix (no recompute)
    const D = window.__diag = []; let row = null;
    scene.onBeforeCameraRenderObservable.add(() => { const b = ball(); row = { f: (window.__frameNo || 0) + 1, parent: b && b.parent ? b.parent.name : null, rid: b ? b._currentRenderId : -1, scr: scene.getRenderId(), c0: b ? wp(b) : null }; }, undefined, true);
    scene.onAfterActiveMeshesEvaluationObservable.add(() => { const b = ball(); if (row && b) { row.drawn = wp(b); row.rid2 = b._currentRenderId; row.pol = Object.fromEntries(Object.entries(pol).map(([k, h]) => [k, `${h.debug.feet.join('')} h${h.debug.hands.map((x) => x.toFixed(2)).join('/')} l${h.debug.lookDeg.map((x) => x.toFixed(1)).join('/')} e${h.debug.eased}`])); if (D.length < 400) D.push(row); } });
    return 'ok';
  });
  await runFrames(Number(process.env.DIAG_N || 150));
  result.diag = await ev(() => window.__diag);
  say('diag rows ' + result.diag.length);
}
