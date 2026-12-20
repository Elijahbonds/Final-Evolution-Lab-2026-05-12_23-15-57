// lane/city-finish (2026-12-17): city-c10's rig entry (the REAL mode through runMode; ?fake=, ?ride=, ?room=, ?feel= as there), plus
// window.__FARX for farshots.mjs: the far mesh's geometry built trimmed or not (city.farTrim) for the doors the mode drew, so the
// same frozen frame can be shot both ways. Bundled by ../hoops-gap/build.mjs with ENTRY=../city-finish/entry.mjs. Read-only.
import '../city-c10/entry.mjs';
import { VertexData } from '@babylonjs/core';
import { farGeometry } from '@/lib/adventure/city/cityView';
import { cityDoorsLive } from '@/lib/adventure/city/cityLife';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { DOORS_OFF } from '@/lib/adventure/city/cityDoors';
import { withLifeDrained } from '@/lib/adventure/city/cityLifePlaces';
window.__FARX = {
  /** Put the far mesh's geometry, trimmed or not (c1: C1's city, no doors — a control that must change the picture), on the live mesh; its triangles. */
  apply(trim, c1 = false) {
    const scene = window.__FEL_DEV__.scene, far = scene.getMeshByName('city_far_ground');
    if (!far) return -1;
    const g = farGeometry(c1 ? DOORS_OFF : withLifeDrained(cityDoorsLive(cityDoorsOn())), trim), vd = new VertexData();
    vd.positions = g.pos; vd.normals = g.nrm; vd.indices = g.idx; vd.colors = g.col;
    vd.applyToMesh(far, false);
    return g.idx.length / 3;
  },
  tris() { const far = window.__FEL_DEV__.scene.getMeshByName('city_far_ground'); return far ? far.getTotalIndices() / 3 : -1; },
  // the mode re-enables the far mesh every frame (the park's quiet rule), so the control hides it by layer (no camera draws 0x10000000)
  setFar(on) { const m = window.__FEL_DEV__.scene.getMeshByName('city_far_ground'); if (!m) return; if (!on) { window.__FARMASK = m.layerMask; m.layerMask = 0x10000000; } else m.layerMask = window.__FARMASK ?? 0x0FFFFFFF; },
};
