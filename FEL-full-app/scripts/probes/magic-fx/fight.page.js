// In the page of grade-rig's driver (fight-film.mjs puts it there in place of the slam's camera): the fight runs undrawn and is drawn only 2, 6 and 12 frames after the
// first moments of each kind (combatFx tells them through scene.metadata.felFxTold), so both sides show the same kind of blow at the same age.
(() => {
  const S = window.__slam = { jpg: {}, seen: {}, worst: {} }, AFTER = [2, 6, 12], EACH = window.__EACH || 1, due = []; let cur = null; window.__draw = false;
  const hook = (sc) => {
    const en = sc.getEngine();
    (sc.metadata = sc.metadata || {}).felFxTold = (k) => { const n = S.seen[k] = (S.seen[k] || 0) + 1; if (n > EACH) return; const f = window.__frameNo; if (due.some((d) => d.k !== k && Math.abs(d.f - f) < 3)) { S.seen[k]--; return; } AFTER.forEach((a, i) => due.push({ f: f + a, k, i, a, n })); };
    sc.onBeforeRenderObservable.add(() => { const f = window.__frameNo; window.__draw = due.some((d) => d.f === f); }, undefined, true);
    sc.onAfterRenderObservable.add(() => { const f = window.__frameNo; let url = null; for (let i = due.length - 1; i >= 0; i--) if (due[i].f <= f) { const d = due.splice(i, 1)[0]; if (d.f === f) S.jpg[`${d.k}@${d.n}@${d.i}@${d.a}`] = url || (url = en.getRenderingCanvas().toDataURL('image/jpeg', 0.88)); } window.__draw = false; });
  };
  const watch = () => { const d = window.__FEL_DEV__, sc = d && d.scene; if (sc && sc !== cur && !sc.isDisposed) { cur = sc; hook(sc); } if (cur && cur.metadata && !cur.metadata.felFxTold) hook(cur); window.requestAnimationFrame(watch); }; watch();
})();
