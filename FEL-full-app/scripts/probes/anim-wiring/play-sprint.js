// the sprint, run properly: one false start (AW: a tap at SET, once), nothing more until the gun, then alternate taps every 0.2 s (one in
// ten doubled: the stumble), and the dip when it is offered
const h = g.hud(), said = String(h.banner) + ' ' + String(h.hint);
if (h.phase === 'Set' && !g.mem.early) { g.mem.early = true; g.after(0.1, () => g.emit({ t: 'dpad', dir: 'left', pressed: true })); }
if ((h.phase === 'Go' || h.phase === 'Run') && !(g.mem.next > g.t)) { if (g.rnd() > 0.1) g.mem.l = !g.mem.l; g.emit({ t: 'dpad', dir: g.mem.l ? 'left' : 'right', pressed: true }); if (/DIP NOW|dips at the tape/.test(said)) g.emit({ t: 'dpad', dir: 'up', pressed: true }); g.mem.next = g.t + 0.2; }
