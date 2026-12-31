// In the page of grade-rig's driver (aura-look.mjs puts it there): one running fight in which the aura is held at a chosen meter and flipped between the column (today) and
// the meter (`fx.auraOne`), with effects at full and at low (`fx.amount`), and both timed on the same frozen frame. The page must expose window.__setFeel(id, value).
(() => {
  const S = window.__slam = { jpg: {}, cost: {} }, real = () => Performance.prototype.now.call(performance), set = window.__setFeel; window.__draw = false; let sc = null, fx = null, lvl = 0.3, at = 0, i = 0;
  const plan = []; for (const amt of [1, 0.3]) for (const l of [0.3, 0.65, 1]) for (const on of [0, 1]) plan.push({ amt, l, on });
  const hold = () => { const o = fx.aura.bind(fx); fx.aura = (k, r, _l, c) => o(k, r, lvl, c); fx.clearAuras = () => {}; };
  const go = () => { const p = plan[i]; if (!p) return; lvl = p.l; set('fx.amount', p.amt); set('fx.auraOne', p.on); at = window.__frameNo + 80; };
  const cost = () => { const en = sc.getEngine(), gl = en._gl, px = new Uint8Array(4); window.__draw = true; const paint = (on) => { set('fx.auraOne', on); fx.tick(1 / 1000); sc.render(); const a = real(); sc.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return real() - a; }; const A = [], B = []; for (let r = 0; r < 9; r++) { if (r % 2) { A.push(paint(0)); B.push(paint(1)); } else { B.push(paint(1)); A.push(paint(0)); } } window.__draw = false; const a = Math.min(...A), b = Math.min(...B); return { todayMs: +a.toFixed(1), newMs: +b.toFixed(1), pct: +((b / a - 1) * 100).toFixed(1) }; };
  const watch = () => {
    const d = window.__FEL_DEV__; if (!sc && d && d.scene && d.scene.metadata && d.scene.metadata.felCombatFx && window.__frameNo > 260) { sc = d.scene; fx = sc.metadata.felCombatFx; hold(); go(); sc.onAfterRenderObservable.add(() => { if (!window.__shoot) return; window.__shoot = false; const p = plan[i]; S.jpg[`${p.on ? 'new' : 'today'}@${p.amt === 1 ? 'full' : 'low'}@${Math.round(p.l * 100)}`] = sc.getEngine().getRenderingCanvas().toDataURL('image/jpeg', 0.9); window.__draw = false; window.__next = true; }); }
    if (sc && window.__next) { window.__next = false; const p = plan[i]; if (p.l === 1 && p.on) S.cost[p.amt === 1 ? 'full' : 'low'] = cost(); i++; go(); if (!plan[i]) window.__auraDone = JSON.stringify(S.cost); }
    else if (sc && plan[i] && window.__frameNo >= at) { at = Infinity; window.__draw = true; window.__shoot = true; }
    window.requestAnimationFrame(watch);
  }; watch();
})();
