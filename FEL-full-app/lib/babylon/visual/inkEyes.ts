// lib/babylon/visual/inkEyes.ts: NO RED IN THE WHITES OF THE EYES (lane/story-people; the owner's picture of the story's people, 2026-12-30: a partner with red eye whites).
//
// Behind the line, after the body, Babylon draws the swollen hull once more into the depth buffer alone, so that nothing drawn later paints over the line. AnimeInk's facing rule (2026-12-29) keeps
// that hull off skin that faces you. The rims of the eyelids do not face you: they stand edge-on, so there the hull still swells 15 mm sideways, straight across the opening of the eye. The eyeball
// is drawn after it and lost to it: the iris bulges through, the white does not, and you look at the red inside of the socket. How much is lost depends on the cut of the lids, so on one person all
// the white went and on the next one none.
// So in that one pass the hull lies on the skin within EYES_CLEAR of the point between the eyes. The pass writes no colour: the line itself is drawn before it and is not touched.
// Which pass it is, and where the eyes are, travel in what the outline shader already has: a width of PASS + width, and the pass's unused colour. Nothing is compiled or drawn on top.
// A locked mode (scene/lookPolicy.ts) and WebGPU (its own shader, not patched) are as before.
import { Color3, Matrix, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, Bone, OutlineRenderer, Scene, SubMesh } from '@babylonjs/core';
import { eyeballsOf } from '../creator/eyes/eyeLife';
import { inLockedMode } from '../core/runningMode';

/** Metres round the point between the eyes in which the depth hull lies on the skin: full at the first, as before from the second. [TUNE] */
export const EYES_CLEAR = [0.055, 0.07] as const;
/** Added to the width in the depth pass of a body whose eyes are known. Every width is under a metre. */
export const PASS = 10;
/** A line thinner than this cannot cross an eye. */
const THIN = 0.006;

/** For AnimeInk's patched vertex source: the width without PASS, and the hull on the skin round the eyes. */
export const eyesWidth = (src: string): string => src.replace('uniform float offset;', 'uniform float offset;uniform vec4 color;').replace('float felInkOff=offset;', `float felInkOff=offset>${(PASS - 1).toFixed(1)} ? offset-${PASS.toFixed(1)} : offset;`);
export const EYES_LINE = `if (offset>${(PASS - 1).toFixed(1)}) felInkP=mix(positionUpdated,felInkP,smoothstep(${EYES_CLEAR[0].toFixed(3)},${EYES_CLEAR[1].toFixed(3)},distance((finalWorld*vec4(positionUpdated,1.0)).xyz,color.xyz)));
`;

interface Eyes { mesh: AbstractMesh; bone: Bone; at: Vector3 }
type Up = { parent: Up | null; getChildMeshes?: (direct?: boolean) => AbstractMesh[] };
/** The eyeballs nearest to this skin in the tree: its own body's, whatever the body stands on. */
const ownEyes = (m: AbstractMesh): AbstractMesh | null => { for (let n = m.parent as Up | null; n; n = n.parent) { const e = eyeballsOf((n.getChildMeshes?.(false) ?? []).filter((x) => !!x.skeleton))[0]; if (e) return e; } return null; };
/** The point between a body's eyes in the space of its eye mesh, and the bone that carries it; null = no eyeballs of its own. */
function eyesOf(m: AbstractMesh): Eyes | null {
  const e = ownEyes(m); if (!e) return null;
  const P = e.getVerticesData(VertexBuffer.PositionKind), mi = e.getVerticesData(VertexBuffer.MatricesIndicesKind); if (!P?.length || !mi) return null;
  const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.scale(-1), p = new Vector3();
  for (let i = 0; i < P.length; i += 3) { p.set(P[i], P[i + 1], P[i + 2]); lo.minimizeInPlace(p); hi.maximizeInPlace(p); }
  const bone = e.skeleton!.bones.find((b) => b.getIndex() === mi[0]); return bone ? { mesh: e, bone, at: lo.addInPlace(hi).scaleInPlace(0.5) } : null;
}

type Batch = Parameters<OutlineRenderer['render']>[1];
/** The renderer as this file needs it (its pass ids are private in Babylon's types). */
interface Renderer { render: (sub: SubMesh, batch: Batch, overlay?: boolean, pass?: number) => void; readonly _passIdForDrawWrapper?: readonly number[]; felEyes?: true }
/** Once per scene, by autoInk. */
export function keepEyesClear(scene: Scene): void {
  const r = scene.getOutlineRenderer() as unknown as Renderer; if (r.felEyes || inLockedMode() || (scene.getEngine() as { isWebGPU?: boolean }).isWebGPU) return; r.felEyes = true;
  const base = r.render.bind(r), known = new WeakMap<AbstractMesh, { eyes: Eyes | null; asked: number }>(), B = new Matrix(), at = new Vector3(), say = new Color3();
  r.render = (sub, batch, overlay, pass) => {
    const m = sub.getRenderingMesh(), w = m.outlineWidth;
    if (overlay || !(w > THIN) || !m.skeleton || pass === undefined || pass !== r._passIdForDrawWrapper?.[2]) { base(sub, batch, overlay, pass); return; }
    let k = known.get(m); if (!k || (k.eyes ? k.eyes.mesh.isDisposed() : k.asked < 300)) { const n = (k?.asked ?? -1) + 1; if (n % 30 === 0 || k?.eyes) k = { eyes: eyesOf(m), asked: n }; else k = { eyes: null, asked: n }; known.set(m, k); }   // (the eyes may join a moment after the skin)
    if (!k.eyes) { base(sub, batch, overlay, pass); return; }
    const tn = k.eyes.bone.getTransformNode(); if (tn) k.eyes.bone.getAbsoluteInverseBindMatrix().multiplyToRef(tn.getWorldMatrix(), B); else k.eyes.bone.getAbsoluteInverseBindMatrix().multiplyToRef(k.eyes.bone.getFinalMatrix(), B).multiplyToRef(k.eyes.mesh.getWorldMatrix(), B);
    Vector3.TransformCoordinatesToRef(k.eyes.at, B, at); const c = m.outlineColor; say.set(at.x, at.y, at.z); m.outlineColor = say; m.outlineWidth = w + PASS;
    try { base(sub, batch, overlay, pass); } finally { m.outlineColor = c; m.outlineWidth = w; }
  };
}
