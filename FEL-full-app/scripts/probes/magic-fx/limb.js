// Which end of the body each strike's streak follows, in real play (film.mts PRE="$(cat ...)" ACTS=none): light and heavy pressed with the stick each way, `fx.limbOne` 0
// then 1. For every strike: how many frames the streak was on each end. RH LH RF LF = the hands and feet; arc = the plain arc, no end named.
(() => {
  const out = {}, kit = M.s.metadata.felMagicFx, view = kit.painters.find((p) => p.swings), id = M.h.playerId, N = ['RH', 'LH', 'RF', 'LF'];
  for (const on of [0, 1]) {
    M.X.setFeelOverride('fx.hitsOne', 1); M.X.setFeelOverride('fx.limbOne', on); const T = out[on ? 'new' : 'today'] = {}; let k = 7; const rnd = () => { k = (k * 1103515245 + 12345) & 0x7fffffff; return k / 0x7fffffff; };
    M.stage([]); const f = M.foe('brute', 0, 1.8); M.fast(40); M.lock(f);
    for (let i = 0; i < 1500; i++) {
      if (i % 11 === 0) { const w = Math.floor(rnd() * 5); M.in.moveX = w === 1 ? 1 : w === 2 ? -1 : 0; M.in.moveY = w === 3 ? 1 : w === 4 ? -1 : 0; M.in[rnd() < 0.62 ? 'attackLight' : 'attackHeavy'] = true; }
      f.stats.hp.cur = f.stats.hp.max; f.pos.x = M.h.player.pos.x; f.pos.z = M.h.player.pos.z + 1.7; M.h.player.stats.stamina.cur = M.h.player.stats.stamina.max; M.fast(1);
      const fs = M.X.fightStateOf(M.h.player), w = view.swings.get(id); if (!fs.move || !w) continue; const u = fs.moveT / (fs.move.startupSec + 0.05); if (u < 0.6 || u > 1.3) continue; const r = T[fs.move.id] = T[fs.move.id] || {}, e = w.end < 0 ? 'arc' : N[w.end]; r[e] = (r[e] || 0) + 1;
    }
    M.in = {};
  }
  return out;
})()
