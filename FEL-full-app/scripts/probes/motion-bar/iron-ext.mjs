// lane/motion-dunks: THE IRON ON THE SCREEN, READ IN THE GAME. The drawn points of the scanned hoop in world metres, round the rim's own point: the bar alone
// (its section, `bar`) and with the net's collar that starts right inside it (`withCollar`), in whichever mode it is run (../hoops-gap/drive.mjs `ext`):
//   ANY_MODE=1 NODRAW=1 WD_OFF=1 EXT=scripts/probes/motion-bar/iron-ext.mjs node scripts/probes/hoops-gap/drive.mjs dunk|onevone ext <out>
export default async function ({ ev, runFrames, say }) {
  await runFrames(30);
  say('IRON ' + JSON.stringify(await ev(() => {
    const s = window.__FEL_DEV__.scene, V = window.__FEL_DEV__.hero().position.constructor, out = [];
    for (const b of s.meshes.filter((m) => /(^|_)rim$/i.test(m.name) && m.name !== 'juice_rim' && m.isEnabled())) {
      b.computeWorldMatrix(true); const bb = b.getBoundingInfo().boundingBox, c = bb.centerWorld, P = [];
      for (const m of s.meshes) { if (!m.name.startsWith('meshy_hoop_') || !m.isEnabled()) continue; m.computeWorldMatrix(true); const p = m.getVerticesData('position'), w = m.getWorldMatrix(); if (!p) continue;
        for (let i = 0; i < p.length; i += 3) { const v = V.TransformCoordinates(new V(p[i], p[i + 1], p[i + 2]), w), r = Math.hypot(v.x - c.x, v.z - c.z); if (r < 0.45 && Math.abs(v.y - c.y) < 0.12) P.push([r, v.y - c.y]); } }
      const q = (a, k) => { const t = a.sort((x, y) => x - y); return t.length ? Math.round(t[Math.min(t.length - 1, Math.floor(k * t.length))] * 1000) / 1000 : null; };
      const crest = P.filter(([r, y]) => r > 0.27 && r < 0.38 && y > -0.006 && y < 0.01).map((p) => p[0]), bar = P.filter(([r, y]) => r > 0.3 && r < 0.36 && y > -0.03 && y < 0.01).map((p) => p[0]), col = P.filter(([r, y]) => r > 0.24 && r < 0.36 && y > -0.05 && y < 0.01).map((p) => p[0]);
      out.push({ rim: b.name, at: [c.x, c.y, c.z].map((v) => Math.round(v * 1000) / 1000), builtRingSeen: b.isVisible, built: Math.round((bb.maximumWorld.x - bb.minimumWorld.x) * 500) / 1000, points: P.length, crest: [q(crest, 0.03), q(crest, 0.5), q(crest, 0.97)], bar: [q(bar, 0.03), q(bar, 0.5), q(bar, 0.97)], withCollar: [q(col, 0.03), q(col, 0.5), q(col, 0.97)] });
    }
    return out;
  })));
}
