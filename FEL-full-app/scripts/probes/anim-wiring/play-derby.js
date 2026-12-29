// the derby, played: the bat-flip in the set, the PCI steered to the pitch, the swing as the ball reaches the plate (one in four left late)
const B = g.scene.metadata.baseball, s = B && B.state(), m = g.mem; if (!s || s.ended) return;
if (!s.incoming) { if (!m.set) { m.set = true; m.n = (m.n || 0) + 1; if (m.n % 2) g.tap('B'); } g.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); return; }
m.set = false; const cl = (v) => Math.max(-1, Math.min(1, v)), c = (g.phase = g.phase || {});
const dx = s.pitchAtX - s.pciX, dy = s.pitchAtY - s.pciY; g.emit({ t: 'stick', side: 'L', x: cl(dx * 6), y: cl(-dy * 6) });
if (!s.swung && s.ballZ < (m.n % 4 === 3 ? -0.3 : 0.55)) g.tap('A');
