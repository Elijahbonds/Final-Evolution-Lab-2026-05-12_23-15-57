// cam-impact / compile-diag — WHICH meshes compile a shader once 1v1 is playing (lane/cam-impact, 2026-12-04). An `ext` scenario for
// scripts/probes/hoops-gap/drive.mjs. From the first played frame it wraps every material's isReadyForSubMesh and counts WebGL program
// links; each time a material answers "not ready" (its shader is being built) it notes the frame, the mesh (name, enabled, visible, whether
// it was enabled and visible at the go), the material (name, class) and how many links have happened. Then it plays hoops-play's natural
// game (FLOW_FRAMES) so the intro hand-over, the first possessions and a replay come through.
//   gate-run.sh 900 scripts/probes/hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/cam-impact/compile-diag.mjs TAG=cd7 SEED=7 VIEW=195x422 NODRAW=1 WD_OFF=1 FLOW_FRAMES=900"
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export default async function diag(args) {
  const { ev, say, result } = args;
  say('diag: ' + await ev(() => {
    const dev = window.__FEL_DEV__, scene = dev.scene;
    const at0 = new Map(scene.meshes.map((m) => [m, m.isEnabled() && m.isVisible]));
    const ev = window.__compileEv = []; let links = 0;
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; const l = C.prototype.linkProgram; C.prototype.linkProgram = function (p) { links++; return l.call(this, p); }; }
    const seen = new Set();
    const wrap = (mat) => {
      if (!mat || seen.has(mat) || typeof mat.isReadyForSubMesh !== 'function') return; seen.add(mat);
      const orig = mat.isReadyForSubMesh.bind(mat);
      mat.isReadyForSubMesh = (mesh, sub, inst) => {
        const r = orig(mesh, sub, inst);
        if (!r && ev.length < 400) ev.push([window.__hg.frame, String(mesh?.name).slice(0, 60), mesh?.isEnabled?.() ? 1 : 0, mesh?.isVisible ? 1 : 0, at0.has(mesh) ? (at0.get(mesh) ? 'shown-at-go' : 'hidden-at-go') : 'new', String(mat.name).slice(0, 50), mat.getClassName?.() ?? '', links, !!inst]);
        return r;
      };
    };
    for (const m of scene.materials) wrap(m);
    scene.onNewMaterialAddedObservable.add((m) => wrap(m));
    window.__compileLinks = () => links;
    return `wrapped ${seen.size} materials, ${scene.meshes.length} meshes`;
  }));
  const flow = await import(path.join(HERE, '../hoops-play/flow-ext.mjs'));
  await flow.default(args);
  result.compileEv = await ev(() => window.__compileEv);
  result.linksInPlay = await ev(() => window.__compileLinks());
  await args.checkpoint('compile-diag');
}
