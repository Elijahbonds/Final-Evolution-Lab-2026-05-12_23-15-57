// What the kit's own drawing costs, exactly (film.mts PRE="$(cat scripts/probes/magic-fx/pair.js)" ACTS=none VIEWS=portrait): the worst swarm, your wave going off. On each
// timed moment the same frame is painted four times with nothing moving: without, with, with, without. So the machine's own drift falls out. Ratio = with / without.
(() => {
  const real = () => Performance.prototype.now.call(performance), out = {}, med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; }, gl = M.e._gl, px = new Uint8Array(4);
  for (const el of window.__ELS || ['fire', 'water', 'lightning', 'shadow']) {
    for (const k of ['fx.magicOne', 'fx.hitsOne']) M.X.setFeelOverride(k, 1); M.stage(['partner.burst']); const p = M.h.player; p.stats.element = el;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = i % 3 === 0; M.foe(c ? 'caster' : 'swarm', Math.sin(a) * (c ? 7 : 3), Math.cos(a) * (c ? 7 : 3), { aggroM: 30 }); }
    M.fast(30); M.ev = {}; for (let i = 0; i < 240 && !M.ev['spell:cast']; i++) { p.stunSec = 0; M.in.magic = true; M.in.magicSlot = 0; M.fast(1); }
    const kit = M.s.metadata.felMagicFx, own = Object.getPrototypeOf(kit).frame, ratio = [], extra = [], by = []; const paint = (on) => { kit.frame = on ? function () { const d = M.e.getDeltaTime; M.e.getDeltaTime = () => 0; own.call(this); M.e.getDeltaTime = d; } : () => { for (const m of kit.pen.meshes) m.setEnabled(false); }; const a = real(); M.s.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return real() - a; };
    for (let i = 0; i < 66; i += 6) { M.fast(6); M.e.setHardwareScalingLevel(M.scale); paint(true); const t = [paint(false), paint(true), paint(true), paint(false)]; const off = (t[0] + t[3]) / 2, on = (t[1] + t[2]) / 2; ratio.push(on / off); extra.push(on - off); by.push(Math.round((on / off - 1) * 100)); delete kit.frame; }
    out[el] = { medianPct: +((med(ratio) - 1) * 100).toFixed(1), worstPct: Math.max(...by), meanPct: +(100 * (ratio.reduce((q, v) => q + v, 0) / ratio.length - 1)).toFixed(1), medianExtraMs: +med(extra).toFixed(1), byMoment: by, cast: M.ev['spell:cast'] || 0 };
  }
  M.e.setHardwareScalingLevel(M.scale); return out;
})()
