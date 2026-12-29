/**
 * ONE CREATURE, ONE MESH (lane/models-c, models pass phase 2; docs/MODELS-PASS-AUDIT.md §5 phase 2, F1 and F8). The garden's body
 * (body.ts buildGardenBody: 15–19 primitives under a small tree of nodes) baked into ONE vertex-coloured mesh, so a creature costs a
 * phone one draw in the picture and one in the shadow map instead of one per part.
 *
 * How it moves: every part hangs from one of the body's nodes (the pose, the head, the eyes, a leg, the tail, a wing). The bake keeps
 * each part's vertices in its node's own space and, each frame, places them by that node's transform as `animateBody` left it, so the
 * baked body moves exactly as the parts did (bodyBake.test.ts holds every vertex to the unbaked body's within 2e-5 m). The nodes stay:
 * animateBody, the growth look and every caller keep posing them as before.
 *
 * Why no skeleton: this engine reads "a mesh with a skeleton" as a person (the people counter skinnedBodies.ts, the outline, the kicker
 * light, the floor's mirror, the FEL Look's character ramp and rim all find people that way), so a skinned creature would be counted
 * and lit as one. A body this small (~2,000 vertices) is posed on the CPU instead: about ten matrices and one buffer upload a frame, and
 * none while it is off screen. Phase 9's art files arrive skinned; how the engine tells a creature's rig from a person's is that
 * phase's question (flagged in the audit's phase 2 notes).
 *
 * Colour: each part's material becomes its vertices' colour (an emissive part, the eye's shine and the Sage crest, brighter), drawn by
 * one shared material. Pure of any mode: it takes a built GardenBody and returns it baked.
 */

import {
  BoundingInfo, Color3, MaterialPluginBase, Matrix, Mesh, Quaternion, RegisterClass, ShaderLanguage, StandardMaterial, Vector3, VertexBuffer, VertexData,
  type AbstractMesh, type Material, type Nullable, type Observer, type Scene, TransformNode,
} from '@babylonjs/core';
import type { GardenBody } from './body';

/** How much of an emissive part's glow its vertex colour carries (the shared material has the body's own 0.08 glow). [new, this lane] */
const GLOW_IN_COLOUR = 0.7;
/** The body's room to move: its rest box grown by this (a hop, a stretch, a lean). The bounds are fixed, not re-read each frame. */
const BOUNDS_PAD = 0.35;

export interface BakeOpts {
  /** This body's own material (the partner's warmth moves its glow, sanctuary.growthShowOn); else one shared by the scene. */
  ownMaterial?: boolean;
  /** Pose only while the camera can see it (default true). */
  cullOffscreen?: boolean;
}

export interface BakedBody {
  mesh: Mesh;
  /** Place the vertices from the nodes as they are now (the scene does this before each render on its own). */
  update(): void;
  /** Vertices, parts and nodes, for the probes. */
  readonly info: { verts: number; parts: number; nodes: number };
}

const shared = new WeakMap<Scene, StandardMaterial>();
function bakedMaterial(scene: Scene, own: string | null): StandardMaterial {
  if (!own) { const have = shared.get(scene); if (have && have.getScene() === scene) return have; }
  const m = new StandardMaterial(own ? `sanct_baked_${own}` : 'sanct_baked', scene);
  m.diffuseColor = Color3.White();
  m.specularColor = new Color3(0.12, 0.12, 0.12);
  m.emissiveColor = new Color3(0.08, 0.08, 0.08);   // the body's own glow (body.ts: emissive 0.08), times each vertex's colour (linked, below)
  m.linkEmissiveWithDiffuse = true;   // (light + glow) x diffuse, as a part's own material lights its colour
  new BakeColourPlugin(m);
  if (!own) shared.set(scene, m);
  return m;
}

/**
 * The vertex colour as the material's DIFFUSE, not a tint after it. Babylon's StandardMaterial clamps (light x diffuse + glow) to 1 and
 * only then multiplies by the vertex colour, so with a white diffuse a lit side under a bright key (the golden rig's sun, about 2.6)
 * saturated at the plain part colour where the part's own material (diffuse = its colour) let the light carry it warmer and brighter:
 * the first before/after sheet's baked pup read darker and redder. Moved in before the lights, the vertex colour is the diffuse, and
 * with linkEmissiveWithDiffuse the lit colour is clamp((light + 0.08) x colour), exactly a part's own. GLSL and WGSL. [new, this lane]
 */
export class BakeColourPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'FELBakeColour', 120, { FEL_BAKE_COLOUR: false });
    this._enable(true);
  }
  isCompatible(): boolean { return true; }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_BAKE_COLOUR = true; }
  getClassName(): string { return 'BakeColourPlugin'; }
  getCustomCode(shaderType: string, shaderLanguage?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment') return null;
    if (shaderLanguage === ShaderLanguage.WGSL) {
      return { CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
        #if defined(FEL_BAKE_COLOUR) && defined(VERTEXCOLOR)
          diffuseColor = diffuseColor * baseColor.rgb;
          baseColor = vec4f(1.0, 1.0, 1.0, baseColor.a);
        #endif
      ` };
    }
    return { CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
      #if defined(FEL_BAKE_COLOUR) && defined(VERTEXCOLOR)
        diffuseColor *= baseColor.rgb;
        baseColor.rgb = vec3(1.0);
      #endif
    ` };
  }
}

// registered, so a clone of the baked material (a tint set from outside starts from one) can rebuild the plugin by its class name
RegisterClass('BABYLON.BakeColourPlugin', BakeColourPlugin);

/** A part's colour as one vertex colour: its diffuse, plus the glow its material has beyond the shared 0.08. Pure. */
export function partColour(diffuse: Color3, emissive: Color3): [number, number, number] {
  const c = (d: number, e: number) => d + Math.max(0, e - 0.08 * d) * GLOW_IN_COLOUR;
  return [c(diffuse.r, emissive.r), c(diffuse.g, emissive.g), c(diffuse.b, emissive.b)];
}

const TMP_Q = new Quaternion();
const TMP_LOCAL = new Matrix();
/** A node's own transform as Babylon composes it (scaling, then the Euler or quaternion rotation, then the position). */
function localOf(n: TransformNode, out: Matrix): Matrix {
  const q = n.rotationQuaternion ?? Quaternion.RotationYawPitchRollToRef(n.rotation.y, n.rotation.x, n.rotation.z, TMP_Q);
  return Matrix.ComposeToRef(n.scaling, q, n.position, out);
}

/** What a bake of parts returns: the one mesh, its frame's update and its own dispose (the observer, the mesh, an own material). */
export interface PartsBake extends BakedBody { material: StandardMaterial; liveNodes: TransformNode[]; dispose(): void }

/**
 * Bake parts that hang under `root` (each part a mesh under a TransformNode that is `root` or below it, every node below `root`
 * posed freely) into ONE vertex-coloured mesh under `root`, placed each frame from the nodes. The parts are disposed. Shared by the
 * garden body (bakeGardenBody) and the story's foes (adventure/world/foeBodies.ts). `own` names an own material (else the scene's).
 */
export function bakeParts(scene: Scene, root: TransformNode, parts: Mesh[], o: BakeOpts & { own?: string | null; name?: string; live?: Mesh[] } = {}): PartsBake {
  // a LIVE part (one whose own transform is posed later: the garden's belly) gets a node of its own in its place, carrying its
  // transform, and its vertices follow that node; `liveNodes` hands the nodes back in the order given
  const liveNodes: TransformNode[] = [];
  for (const m of o.live ?? []) {
    const n = new TransformNode(`${m.name}_node`, scene);
    n.parent = m.parent;
    n.position.copyFrom(m.position); n.scaling.copyFrom(m.scaling);
    if (m.rotationQuaternion) n.rotationQuaternion = m.rotationQuaternion.clone(); else n.rotation.copyFrom(m.rotation);
    m.parent = n; m.position.setAll(0); m.rotation.setAll(0); m.rotationQuaternion = null; m.scaling.setAll(1);
    liveNodes.push(n);
  }
  // the nodes the parts hang from, and their ancestors up to (not including) the root, parents first
  const nodes: TransformNode[] = [];
  const parentIx: number[] = [];
  const index = new Map<TransformNode, number>();
  const want = (n: TransformNode): number => {
    const have = index.get(n);
    if (have !== undefined) return have;
    const p = n.parent as TransformNode | null;
    const pi = p && p !== root ? want(p) : -1;
    const i = nodes.length;
    nodes.push(n); parentIx.push(pi); index.set(n, i);
    return i;
  };
  let verts = 0, tris = 0;
  for (const m of parts) { verts += m.getTotalVertices(); tris += (m.getIndices()?.length ?? 0); }
  const bindPos = new Float32Array(verts * 3), bindNrm = new Float32Array(verts * 3);
  const colours = new Float32Array(verts * 4);
  const vertNode = new Uint16Array(verts);
  const indices = new Uint32Array(tris);
  let v0 = 0, i0 = 0;
  const partM = new Matrix();
  for (const m of parts) {
    if (!m.parent || m.parent === root) throw new Error('bakeParts: a part must hang from a node under the root');
    const ni = want(m.parent as TransformNode);
    localOf(m, partM);   // the part's place under its node, baked into its vertices
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!, nrm = m.getVerticesData(VertexBuffer.NormalKind)!;
    const idx = m.getIndices()!;
    const mat = m.material as StandardMaterial | null;
    const [r, gg, b] = mat ? partColour(mat.diffuseColor, mat.emissiveColor) : [0.64, 0.64, 0.64];
    const a = partM.m;
    const n = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const o3 = (v0 + i) * 3;
      bindPos[o3] = x * a[0] + y * a[4] + z * a[8] + a[12];
      bindPos[o3 + 1] = x * a[1] + y * a[5] + z * a[9] + a[13];
      bindPos[o3 + 2] = x * a[2] + y * a[6] + z * a[10] + a[14];
      const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      // a part's own scale is never mirrored or sheared here (MeshBuilder's parts are placed and rotated), so its matrix turns normals
      let ox = nx * a[0] + ny * a[4] + nz * a[8], oy = nx * a[1] + ny * a[5] + nz * a[9], oz = nx * a[2] + ny * a[6] + nz * a[10];
      const l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l;
      bindNrm[o3] = ox; bindNrm[o3 + 1] = oy; bindNrm[o3 + 2] = oz;
      colours[(v0 + i) * 4] = r; colours[(v0 + i) * 4 + 1] = gg; colours[(v0 + i) * 4 + 2] = b; colours[(v0 + i) * 4 + 3] = 1;
      vertNode[v0 + i] = ni;
    }
    for (let k = 0; k < idx.length; k++) indices[i0 + k] = idx[k] + v0;
    v0 += n; i0 += idx.length;
  }

  const mesh = new Mesh(o.name ?? `${root.name}_baked`, scene);
  const vd = new VertexData();
  vd.positions = new Float32Array(bindPos); vd.normals = new Float32Array(bindNrm); vd.colors = colours; vd.indices = indices;
  vd.applyToMesh(mesh, true);
  mesh.parent = root;
  mesh.isPickable = false;
  mesh.hasVertexAlpha = false;
  const own = o.own ?? null;
  const material = bakedMaterial(scene, own);
  mesh.material = material;
  for (const m of parts) m.dispose();   // the parts are now the one mesh

  const world = nodes.map(() => new Matrix());
  const outPos = new Float32Array(verts * 3), outNrm = new Float32Array(verts * 3);
  const update = (): void => {
    for (let i = 0; i < nodes.length; i++) {
      localOf(nodes[i], TMP_LOCAL);
      if (parentIx[i] < 0) world[i].copyFrom(TMP_LOCAL); else TMP_LOCAL.multiplyToRef(world[parentIx[i]], world[i]);
    }
    for (let i = 0; i < verts; i++) {
      const a = world[vertNode[i]].m, o3 = i * 3;
      const x = bindPos[o3], y = bindPos[o3 + 1], z = bindPos[o3 + 2];
      outPos[o3] = x * a[0] + y * a[4] + z * a[8] + a[12];
      outPos[o3 + 1] = x * a[1] + y * a[5] + z * a[9] + a[13];
      outPos[o3 + 2] = x * a[2] + y * a[6] + z * a[10] + a[14];
      const nx = bindNrm[o3], ny = bindNrm[o3 + 1], nz = bindNrm[o3 + 2];
      outNrm[o3] = nx * a[0] + ny * a[4] + nz * a[8];
      outNrm[o3 + 1] = nx * a[1] + ny * a[5] + nz * a[9];
      outNrm[o3 + 2] = nx * a[2] + ny * a[6] + nz * a[10];
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind, outPos, false, false);
    mesh.updateVerticesData(VertexBuffer.NormalKind, outNrm, false, false);
  };
  update();
  // fixed bounds: the rest box with room to move (a creature's box never has to be re-read)
  const mn = new Vector3(Infinity, Infinity, Infinity), mx = new Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < verts; i++) {
    const x = outPos[i * 3], y = outPos[i * 3 + 1], z = outPos[i * 3 + 2];
    mn.x = Math.min(mn.x, x); mn.y = Math.min(mn.y, y); mn.z = Math.min(mn.z, z);
    mx.x = Math.max(mx.x, x); mx.y = Math.max(mx.y, y); mx.z = Math.max(mx.z, z);
  }
  const pad = Math.max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) * BOUNDS_PAD;
  mesh.setBoundingInfo(new BoundingInfo(mn.subtractFromFloats(pad, pad, pad), mx.addInPlaceFromFloats(pad, pad, pad)));
  // lane/creature-size: the box is fixed in the body's own space but must travel with it. This line was `doNotSyncBoundingInfo = true`, which
  // freezes the WORLD box where the body was built (the origin): a baked partner or foe anywhere else was culled the moment the origin left
  // the view (bodyBake.test.ts "travels"). `felBaked` tells a ruler to read the vertices as drawn, not this padded box.
  mesh.doNotSyncBoundingInfo = false;
  (mesh.metadata ??= {}).felBaked = true;

  const cull = o.cullOffscreen !== false;
  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    if (mesh.isDisposed() || !mesh.isEnabled()) return;
    const cam = scene.activeCamera;
    if (cull && cam && !cam.isInFrustum(mesh)) return;
    update();
  });

  return {
    mesh, update, material, liveNodes, info: { verts, parts: parts.length, nodes: nodes.length },
    dispose() { if (obs) scene.onBeforeRenderObservable.remove(obs); mesh.dispose(); if (own) material.dispose(); },
  };
}

/**
 * Bake a built garden body (built untrimmed: `trim` false, so every part is its own mesh) into one mesh under its root. The body's
 * part meshes are disposed; `g.meshes` becomes the one mesh, and `g.dispose()` disposes it, its nodes and (own) its material.
 */
export function bakeGardenBody(scene: Scene, g: GardenBody, o: BakeOpts = {}): BakedBody {
  if (g.eyeSlots.length) throw new Error('bakeGardenBody: build the body untrimmed (its eyes are in the garden batch)');
  const parts = (g.meshes as AbstractMesh[]).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  const own = o.ownMaterial ? g.root.name : null;
  const oldOwn = own && /_own_/.test(g.bodyMat.name) ? g.bodyMat : null;
  const belly = g.belly && parts.includes(g.belly as Mesh) ? g.belly as Mesh : null;
  const baked = bakeParts(scene, g.root, parts, { ...o, own, live: belly ? [belly] : [] });
  oldOwn?.dispose();   // its own colour copy is in the vertices now
  if (belly) g.belly = baked.liveNodes[0];   // the growth look's fullness scales the node the belly's vertices follow
  g.meshes = [baked.mesh];
  g.eyeSlots = [];
  g.bodyMat = baked.material;   // the growth look's warmth (own material) moves the baked body's glow
  g.dispose = () => {
    baked.dispose();
    g.root.dispose();   // the nodes (pose, head, eyes, legs, tail, wings) go with it
  };
  return baked;
}
