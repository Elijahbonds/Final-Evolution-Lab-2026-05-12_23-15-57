// The worst swarm moment, today against new, in the page (film.mts PRE="$(cat scripts/probes/magic-fx/bench.js)" ACTS=none VIEWS=portrait). Eight foes on you,
// three casting, your own wave going off among them. The same 45 frames from the wave's release each time, the sides taken in turn (ABBA...), real clock. The software renderer paints
// the pixels here, so `full` overstates what covering pixels costs; `tiny` (a tenth of the size) is the script's own share.
(() => {
  const real = () => Performance.prototype.now.call(performance), sides = { today: 0, now: 1 }, out = {}, E = ['fire', 'shadow'], med = (a) => { a.sort((x, y) => x - y); return +a[a.length >> 1].toFixed(2); }, p95 = (a) => +a[Math.floor(a.length * 0.95)].toFixed(2);
  const run = (on, el, scale) => {
    for (const k of ['fx.magicOne', 'fx.hitsOne']) M.X.setFeelOverride(k, on); M.stage(['partner.burst']); const p = M.h.player; p.stats.element = el;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = i % 3 === 0; M.foe(c ? 'caster' : 'swarm', Math.sin(a) * (c ? 7 : 3), Math.cos(a) * (c ? 7 : 3), { aggroM: 30 }); }
    M.fast(30); M.ev = {}; const px = new Uint8Array(4), gl = M.e._gl; /* pressed until it goes: eight foes break a cast off */ for (let i = 0; i < 240 && !M.ev['spell:cast']; i++) { p.stunSec = 0; M.in.magic = true; M.in.magicSlot = 0; M.fast(1); } M.e.setHardwareScalingLevel(scale); M.frame(); const t = [], r = { draws: 0, meshes: 0, parts: 0, kit: [], quads: 0 }, kit = M.s.metadata.felMagicFx; const own = kit && Object.getPrototypeOf(kit).frame;
    if (kit) kit.frame = function () { const a = real(); own.call(this); r.kit.push(real() - a); };
    for (let i = 0; i < 45; i++) { if (scale < 10) { /* full size: every third frame is timed, the two between are stepped small */ if (i % 3) { M.e.setHardwareScalingLevel(10); M.frame(); continue; } M.e.setHardwareScalingLevel(scale); M.e._gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } const a = real(); M.frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); /* (waits for the picture; finish() does not, in a browser) */ t.push(real() - a); r.draws = Math.max(r.draws, M.draws); r.meshes = Math.max(r.meshes, M.s.getActiveMeshes().length); r.parts = Math.max(r.parts, M.s.particleSystems.reduce((q, s) => q + (s.getActiveCount ? s.getActiveCount() : 0), 0)); if (kit) r.quads = Math.max(r.quads, kit.pen.counts.body + kit.pen.counts.glow); }
    if (kit) delete kit.frame; M.e.setHardwareScalingLevel(M.scale); return { t, ...r, cast: M.ev['spell:cast'] || 0 };
  };
  for (const [name, scale, els] of (window.__BENCH || [['tiny', 10, E], ['full', M.scale, ['fire']]])) for (const el of els) {
    const all = { today: [], now: [] }, info = {}; for (const s of name === 'tiny' ? ['today', 'now', 'now', 'today'] : ['today', 'now', 'now', 'today']) { const r = run(sides[s], el, scale); all[s].push(...r.t); info[s] = { draws: r.draws, meshes: r.meshes, particles: r.parts, quads: r.quads, cast: r.cast, kitMs: r.kit.length ? med(r.kit) : 0 }; }
    for (const s of ['today', 'now']) out[`${name} ${el} ${s}`] = { medianMs: med(all[s]), p95Ms: p95(all[s]), ...info[s] };
  }
  return out;
})()
