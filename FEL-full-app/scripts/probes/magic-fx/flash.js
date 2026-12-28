// Does any part of the picture flash more than three times a second (film.mts PRE="$(cat ...)" ACTS=none VIEWS=portrait)? The worst swarm, one wave after another as fast as the
// game gives them, two seconds a side. A flash is a pair of opposite changes of a tenth of full brightness or more, where the darker is under 0.8 (the common web rule). Each
// pixel of a small picture is followed; `over3` is the share of the screen with more than three in any one second: the rule allows a quarter of a central view.
(() => {
  const out = {}, gl = M.e._gl, lin = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  for (const el of window.__ELS || ['lightning', 'light', 'fire']) for (const on of [0, 1]) {
    for (const k of ['fx.magicOne', 'fx.hitsOne']) M.X.setFeelOverride(k, on); M.stage(['partner.burst']); const p = M.h.player; p.stats.element = el;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = i % 3 === 0; M.foe(c ? 'caster' : 'swarm', Math.sin(a) * (c ? 7 : 3), Math.cos(a) * (c ? 7 : 3), { aggroM: 30 }); }
    M.fast(30); M.ev = {}; M.e.setHardwareScalingLevel(6); let W = 0, H = 0, ext, dir, ring, px, worst = 0, any = 0;
    for (let f = 0; f < 120; f++) {
      p.stunSec = 0; M.in.magic = true; M.in.magicSlot = 0; M.frame(); if (!W) { W = gl.drawingBufferWidth; H = gl.drawingBufferHeight; px = new Uint8Array(W * H * 4); ext = new Float32Array(W * H).fill(-1); dir = new Int8Array(W * H); ring = Array.from({ length: W * H }, () => []); }
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); let bad = 0, some = 0;
      for (let i = 0; i < W * H; i++) { const L = 0.2126 * lin[px[i * 4]] + 0.7152 * lin[px[i * 4 + 1]] + 0.0722 * lin[px[i * 4 + 2]], e = ext[i]; if (e < 0) { ext[i] = L; continue; } const d = L - e, r = ring[i]; if (dir[i] * d > 0) ext[i] = L; else if (Math.abs(d) >= 0.1 && Math.min(L, e) < 0.8) { dir[i] = Math.sign(d); ext[i] = L; r.push(f); } while (r.length && r[0] <= f - 60) r.shift(); if (r.length > 1) some++; if (r.length > 7) bad++; }
      worst = Math.max(worst, bad / (W * H)); any = Math.max(any, some / (W * H));
    }
    out[`${el} ${on ? 'new' : 'today'}`] = { over3: +(worst * 100).toFixed(2), oneOrMore: +(any * 100).toFixed(1), casts: M.ev['spell:cast'] || 0, size: `${W}x${H}` };
  }
  M.e.setHardwareScalingLevel(M.scale); return out;
})()
