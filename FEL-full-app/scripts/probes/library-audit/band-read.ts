// LIBRARY slice 3 (2026-12-27): every loop where the body is DOWN (hips under half their standing height for most of the loop),
// against the foot planter's contact band (FootPlanting DEFAULT_CONTACT: planted under downAt 0.09 m when slow, let go over
// upAt 0.15 m or past maxDrift). Per loop and body: each ankle's lowest and highest height, the share of frames it is in the
// band, the share of two laps the contact machine holds it planted, and how far it is dragged.
//   npx tsx scripts/probes/library-audit/band-read.ts <out.json> [clip…]
import fs from 'node:fs';
import { DEFAULT_CONTACT, stepContact, type ContactState } from '../../../lib/babylon/anim/FootPlanting';
import { BODY_LIST, CLIP_NAMES, loadRig } from './rig';
async function main() {
  const [out, ...only] = process.argv.slice(2);
  const rows: Record<string, unknown>[] = [];
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    for (const clip of CLIP_NAMES) {
      if (only.length && !only.includes(clip)) continue;
      const g = rig.build(clip); if (!g) continue;
      const fs_ = rig.frames(g); g.dispose();
      const m = fs_.length - 1;
      if (!(fs_.map((f) => f.Hips.y).sort((a, b) => a - b)[Math.floor(m / 2)] < rig.stand.Hips.y * 0.5)) continue;
      const feet = ['Left', 'Right'].map((s) => {
        const ys = fs_.slice(0, m).map((f) => f[`${s}Foot`].y);
        let st: ContactState = { planted: false, pin: { x: 0, y: 0, z: 0 } }, planted = 0, drag = 0, plants = 0;
        for (let k = 0; k < 2 * m; k++) {
          const a = fs_[k % m][`${s}Foot`], was = st.planted;
          st = stepContact(st, a.y, { x: a.x, y: a.y, z: a.z }, DEFAULT_CONTACT);
          if (st.planted) { planted++; drag = Math.max(drag, Math.hypot(a.x - st.pin.x, a.z - st.pin.z)); if (!was) plants++; }
        }
        return { lo: Math.min(...ys), hi: Math.max(...ys), inBand: ys.filter((y) => y < DEFAULT_CONTACT.downAt).length / m, planted: planted / (2 * m), plants, drag };
      });
      rows.push({ clip, body, feet });
    }
    rig.dispose();
  }
  if (out && out !== '-') fs.writeFileSync(out, JSON.stringify(rows));
  for (const r of rows as { clip: string; body: string; feet: { lo: number; hi: number; inBand: number; planted: number; plants: number; drag: number }[] }[]) if (only.length) console.log(r.clip, r.body, r.feet.map((f) => `y ${f.lo.toFixed(3)}-${f.hi.toFixed(3)} band ${(f.inBand * 100).toFixed(0)}% planted ${(f.planted * 100).toFixed(0)}% x${f.plants} drag ${f.drag.toFixed(2)}`).join(' | '));
  console.log(rows.length, 'rows');
}
void main();
