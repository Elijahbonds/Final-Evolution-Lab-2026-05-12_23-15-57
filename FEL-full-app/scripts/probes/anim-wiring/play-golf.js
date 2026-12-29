// golf, played: the springboard before the drive, the stick swing at the pin with the power the last shot taught, until the hole is over
const G = g.scene.metadata.golf, s = G && G.state(), m = g.mem; if (!s || s.ended || g.t < (m.next || 0.5)) return;
if (s.phase === 'preview') { g.tap('A'); m.next = g.t + 0.4; return; }
if (s.phase !== 'aim') { m.next = g.t + 0.1; return; }
if (!m.pad && !s.onGreen) { m.pad = true; g.tap('Y'); m.next = g.t + 1; return; }
const d = s.distToPin, key = s.onGreen ? 'green' : 'far'; m.k = m.k || { green: 9, far: 130 };
if (m.from && m.key === key) { const went = Math.abs(m.from.d - d) + 0.01; if (d > 0.5 && m.from.d > d) m.k[key] = Math.max(2, m.k[key] * Math.min(1.3, Math.max(0.6, (went + 0.2) / m.from.d))); else m.k[key] *= 1.25; }
const p = Math.max(0.61, Math.min(1, d / m.k[key])); m.from = { d }; m.key = key;
g.emit({ t: 'stick', side: 'L', x: 0, y: -p }); g.after(0.3, () => { g.emit({ t: 'stick', side: 'L', x: 0, y: 1 }); g.after(0.1, () => g.emit({ t: 'stick', side: 'L', x: 0, y: 0 })); }); m.next = g.t + 1.2;
