/**
 * THE HARBOUR TOWN, drawn (lane/coast-d; zoneTown.ts is the data). Shipped and procedural pieces only:
 *
 *   houses        boxes and gables, their colours in the vertices: ONE mesh for the four
 *   the street    one ground strip on the terrain, the shipped concrete tile (visual/groundTextures)
 *   the market    the shipped Venice boardwalk kit (four shopfronts, three stalls, one atlas), loaded once
 *   sports spots  a marker each (an upright board, a net, a flag, a start line's posts): ONE vertex-coloured mesh; the start
 *                 line's checkered strip; a ring at each spot (instances of one ring) and a sign each (one shared atlas texture)
 *   townsfolk     the Venice phone watchers' bodies (visual/Onlookers: roster bodies, idling), `coast.townsfolk` of them, paused
 *                 while off screen; a "!" over each one whose quest is on offer
 */

import { throughSteps } from './steps';
import {
  Color3, Color4, DynamicTexture, Mesh, MeshBuilder, SceneLoader, StandardMaterial, TransformNode, Vector3, Vector4, VertexBuffer, VertexData,
  type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import type { AbstractMesh } from '@babylonjs/core';
import { Onlookers } from '@/lib/babylon/visual/Onlookers';
import { prewarmMeshes } from '@/lib/babylon/core/hitchProbe';
import { comeUp, farFolk, inTurn, keepUnseen } from './comeUp';
import { bodyMergeState, setBodyMergePace } from '@/lib/babylon/core/bodyMerge';
import { groundTextureFor, TILE_M } from '@/lib/babylon/visual/groundTextures';
import { terrainY } from './zoneLayout';
import { feel } from '@/lib/feel-panel/feel';
// open-world pass, phase 5 (coast.assetDetail): the houses', the decks' and the markers' details, merged into the town's one mesh
import { townDetails } from './zoneAssets';
import { buildDetailBox } from './zoneAssetsView';
import { HOUSES, MARKET, MARKET_KIT_URL, RING_SEGMENTS, SPORT_SPOTS, STREET, TOWNSFOLK, houseBase, type SportSpot } from './zoneTown';

/** lane/perf-carry (coast_zone phone row, `coast.townsfolkLod`): 1 = on the phone tier the townsfolk load their LOD2 bodies (the
 *  rivals' lighter files and KTX2 maps, autoLod's rule for a body that is not you); 0 = their full files, as before. Desktop and TV
 *  are never touched. */
export const COAST_TOWNSFOLK_LOD = 1;
/** lane/perf-carry (coast_zone phone row, `coast.townsfolkWaitMerge`): above 0, each townsperson is asked for only once the last one has
 *  been joined into one mesh (bodyMerge, the phone tier), or after this many seconds — the four bodies are never all drawn in pieces in
 *  the same frame. 0 = the next one comes the frame after the last lands, as before. */
export const COAST_TOWNSFOLK_WAIT_MERGE = 3;
/** lane/world-on, on the Coast you fly to: the pause between one townsperson and the next (s), and how often a waiting one is asked whether its shaders
 *  match (frames). assumption: first cuts. [TUNE] */
export const FOLK_PAUSE_SEC = 0.6, FOLK_ASK_EVERY = 10;

/** A flat band on the ground (radius r, width w): RING_SEGMENTS × 2 triangles (a torus at the same look was 2,592). */
function groundRing(name: string, r: number, w: number, scene: Scene): Mesh {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  for (let i = 0; i <= RING_SEGMENTS; i++) {
    const a = (i / RING_SEGMENTS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(c * (r - w / 2), 0, s * (r - w / 2), c * (r + w / 2), 0, s * (r + w / 2)); nrm.push(0, 1, 0, 0, 1, 0);
    if (i < RING_SEGMENTS) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const m = new Mesh(name, scene), vd = new VertexData();
  vd.positions = pos; vd.normals = nrm; vd.indices = idx; vd.applyToMesh(m);
  return m;
}

export interface ZoneTownView {
  root: TransformNode;
  ready: Promise<void>;
  /** Show the "!" over the townsfolk whose quest is on offer (by townsperson id). */
  setOffers(ids: ReadonlySet<string>): void;
  update(dt: number): void;
  readonly townsfolk: number;
  /** When the town's heavy parts started and landed (performance.now, ms): for the probes' hitch reading. */
  readonly events: Array<{ what: string; at: number }>;
  dispose(): void;
}

const paint = (m: Mesh, hex: string): Mesh => {
  const c = Color4.FromHexString(`${hex}FF`), n = m.getTotalVertices(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
  m.setVerticesData(VertexBuffer.ColorKind, a, false);
  return m;
};

/** `heavyAfterSec`: the market kit and the townsfolk's bodies (the town's two downloads) start this long after the zone's first
 *  frame, not during its load (coast-d d1: loading them with the zone made it playable about 5 s later on the rig). */
export function mountZoneTownView(scene: Scene, o: { townsfolk: number; sports: boolean; heavyAfterSec?: number; prewarm?: boolean; /** coast.assetDetail */ detail?: boolean }): ZoneTownView { return throughSteps(zoneTownSteps(scene, o)); }

/** lane/travel (world.seams): the same build, able to stop between its steps. */
export function* zoneTownSteps(scene: Scene, o: { townsfolk: number; sports: boolean; heavyAfterSec?: number; prewarm?: boolean; /** coast.assetDetail */ detail?: boolean; /** lane/world-integrate: draws these ahead, out of sight (core/firstDraw); absent = the stalls and the people show the moment they land */ ahead?: (meshes: AbstractMesh[]) => Promise<void> }): Generator<void, ZoneTownView> {
  const root = new TransformNode('coast_town', scene);
  const mats: StandardMaterial[] = [], texs: DynamicTexture[] = [];
  const vcMat = new StandardMaterial('coast_town_mat', scene); vcMat.specularColor = new Color3(0.1, 0.1, 0.1); mats.push(vcMat);

  // the houses: walls, a gable roof (a box turned 45° about its ridge), a door on the street side
  const parts: Mesh[] = [];
  for (const h of HOUSES) {
    const w = h.maxX - h.minX, d = h.maxZ - h.minZ, base = houseBase(h), cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
    const body = paint(MeshBuilder.CreateBox(`${h.id}_body`, { width: w, height: h.h + 1, depth: d }, scene), h.color);
    body.position.set(cx, base + (h.h - 1) / 2, cz); parts.push(body);
    const s = d / Math.SQRT2 + 0.25;
    const roof = paint(MeshBuilder.CreateBox(`${h.id}_roof`, { width: w + 0.6, height: s, depth: s }, scene), h.roof);
    roof.rotation.x = Math.PI / 4; roof.position.set(cx, base + h.h, cz); parts.push(roof);
    const door = paint(MeshBuilder.CreateBox(`${h.id}_door`, { width: 1.2, height: 2.1, depth: 0.12 }, scene), '#5B3A29');
    door.position.set(cx, terrainY(cx, h.minZ) + 1.05, h.minZ - 0.05); parts.push(door);
    yield;
  }
  // the sports markers
  const markerAt = (s: SportSpot): [number, number, number] => [s.at[0], terrainY(s.at[0], s.at[1]), s.at[1]];
  let startStrip: Mesh | null = null;
  if (o.sports) for (const s of SPORT_SPOTS) {
    const [x, y, z] = markerAt(s);
    if (s.marker === 'surfboard') {
      const b = paint(MeshBuilder.CreateSphere(`${s.id}_board`, { diameter: 1, segments: 10 }, scene), '#F4D35E');
      b.scaling.set(0.55, 2.2, 0.14); b.position.set(x - 2.5, y + 0.9, z - 1); b.rotation.z = 0.12; parts.push(b);
    } else if (s.marker === 'net') {
      for (const dz of [-4.5, 4.5]) { const p = paint(MeshBuilder.CreateBox(`${s.id}_post${dz}`, { width: 0.12, height: 2.5, depth: 0.12 }, scene), '#E8E8E8'); p.position.set(x - 3, y + 1.25, z + dz); parts.push(p); }
      // two tapes, not a solid band: from behind the player (the camera's side) a solid 9 m band read as a white wall
      for (const [ty, th] of [[2.38, 0.12], [1.62, 0.06]] as const) { const t = paint(MeshBuilder.CreateBox(`${s.id}_tape${ty}`, { width: 0.05, height: th, depth: 9 }, scene), '#F7F7F2'); t.position.set(x - 3, y + ty, z); parts.push(t); }
    } else if (s.marker === 'flag') {
      const pole = paint(MeshBuilder.CreateBox(`${s.id}_pole`, { width: 0.07, height: 2.6, depth: 0.07 }, scene), '#EDEDED'); pole.position.set(x - 2, y + 1.3, z - 2); parts.push(pole);
      const flag = paint(MeshBuilder.CreateBox(`${s.id}_flag`, { width: 0.03, height: 0.5, depth: 0.8 }, scene), '#E63946'); flag.position.set(x - 2, y + 2.35, z - 1.6); parts.push(flag);
      const tee = paint(MeshBuilder.CreateBox(`${s.id}_teebox`, { width: 3, height: 0.06, depth: 3 }, scene), '#4F9A52'); tee.position.set(x, y + 0.03, z); parts.push(tee);
    } else {
      // a gantry high enough that, back from a race, the camera looks under it down the street (at 3 m it filled the screen)
      for (const dz of [-4, 4]) { const p = paint(MeshBuilder.CreateBox(`${s.id}_gate${dz}`, { width: 0.25, height: 5.2, depth: 0.25 }, scene), '#222222'); p.position.set(x + 2, y + 2.6, z + dz); parts.push(p); }
      const banner = paint(MeshBuilder.CreateBox(`${s.id}_banner`, { width: 0.2, height: 0.5, depth: 8.2 }, scene), '#E63946'); banner.position.set(x + 2, y + 5.0, z); parts.push(banner);
      const t = new DynamicTexture('coast_checker', 128, scene, false); texs.push(t);
      const g = t.getContext() as CanvasRenderingContext2D;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 16, j * 16, 16, 16); }
      t.update(); t.uScale = 6; t.vScale = 1;
      const cm = new StandardMaterial('coast_checker_mat', scene); cm.diffuseTexture = t; cm.specularColor = Color3.Black(); mats.push(cm);
      startStrip = MeshBuilder.CreateGround(`${s.id}_strip`, { width: 1.4, height: 8 }, scene);
      startStrip.position.set(x + 2, y + 0.04, z); startStrip.material = cm; startStrip.isPickable = false; startStrip.parent = root;
    }
  }
  if (o.detail) for (const b of townDetails({ sports: o.sports })) parts.push(buildDetailBox(scene, b));
  yield;
  const town = Mesh.MergeMeshes(parts, true, true)!;
  yield;
  town.name = 'coast_town_built'; town.material = vcMat; town.isPickable = false; town.receiveShadows = true; town.parent = root;
  town.freezeWorldMatrix();

  // the street: one strip on the terrain
  const len = STREET.x1 - STREET.x0, n = Math.ceil(len / 4);
  const street = MeshBuilder.CreateGround('coast_street', { width: len, height: STREET.halfWidth * 2, subdivisionsX: n, subdivisionsY: 2, updatable: true }, scene);
  const cxs = (STREET.x0 + STREET.x1) / 2;
  street.updateMeshPositions((pos) => { for (let i = 0; i < pos.length; i += 3) pos[i + 1] = terrainY(cxs + pos[i], STREET.z + pos[i + 2]) + 0.04; }, true);
  street.position.set(cxs, 0, STREET.z);
  const tile = groundTextureFor(scene, 'concrete', len / TILE_M.concrete, (STREET.halfWidth * 2) / TILE_M.concrete); texs.push(tile);
  yield;
  const sm = new StandardMaterial('coast_street_mat', scene); sm.diffuseTexture = tile; sm.diffuseColor = Color3.FromHexString('#D9D2C3'); sm.specularColor = Color3.Black(); mats.push(sm);
  street.material = sm; street.isPickable = false; street.receiveShadows = true; street.parent = root;

  // the rings and the signs at the sports spots (one ring mesh, instances; one atlas for the four signs)
  if (o.sports) {
    const ringMat = new StandardMaterial('coast_sport_ring_mat', scene); ringMat.backFaceCulling = false;
    ringMat.diffuseColor = Color3.FromHexString('#7DD3FC'); ringMat.emissiveColor = Color3.FromHexString('#7DD3FC').scale(0.5); ringMat.specularColor = Color3.Black(); mats.push(ringMat);
    const atlas = new DynamicTexture('coast_sport_signs', { width: 512, height: 512 }, scene, false); texs.push(atlas);
    const g = atlas.getContext() as CanvasRenderingContext2D;
    g.fillStyle = 'rgba(8,10,16,0.92)'; g.fillRect(0, 0, 512, 512);
    const signMat = new StandardMaterial('coast_sport_sign_mat', scene); signMat.disableLighting = true; signMat.emissiveTexture = atlas; mats.push(signMat);
    let ringMaster: Mesh | null = null;
    SPORT_SPOTS.forEach((s, k) => {
      const [x, y, z] = markerAt(s);
      if (!ringMaster) {
        ringMaster = groundRing('coast_sport_ring', 1, 0.05, scene); ringMaster.scaling.setAll(s.radius);
        ringMaster.material = ringMat; ringMaster.isPickable = false; ringMaster.parent = root; ringMaster.position.set(x, y + 0.1, z);
      } else { const r = ringMaster.createInstance(`coast_sport_ring_${s.id}`); r.parent = root; r.isPickable = false; r.scaling.setAll(s.radius); r.position.set(x, y + 0.1, z); }
      g.fillStyle = '#7DD3FC'; g.font = 'bold 54px sans-serif'; g.textBaseline = 'middle';
      g.fillText(s.game.slice(0, 18), 20, k * 128 + 66);
      const v0 = 1 - (k + 1) / 4, v1 = 1 - k / 4;
      // high over the spot: seen from the beach, and above the camera's view once you stand in the ring (at 3.6 m it filled the screen)
      const sign = MeshBuilder.CreatePlane(`coast_sport_sign_${s.id}`, { width: 3.6, height: 0.9, sideOrientation: Mesh.DOUBLESIDE, frontUVs: new Vector4(0, v0, 1, v1), backUVs: new Vector4(1, v0, 0, v1) }, scene);
      sign.parent = root; sign.position.set(x, y + 6.5, z); sign.billboardMode = Mesh.BILLBOARDMODE_Y; sign.isPickable = false; sign.material = signMat;
    });
    atlas.update();
  }

  yield;
  // the market strip: the shipped boardwalk kit, once
  const kitAt = new TransformNode('coast_market', scene); kitAt.parent = root;
  kitAt.position.set(MARKET.x, terrainY(MARKET.x, MARKET.z) - 0.05, MARKET.z);
  const slash = MARKET_KIT_URL.lastIndexOf('/');
  let disposed = false;
  const events: Array<{ what: string; at: number }> = [];
  const mark = (what: string) => { if (events.length < 20) events.push({ what, at: Math.round(performance.now()) }); };
  let kitDone!: () => void;
  const kit = new Promise<void>((r) => { kitDone = r; });
  const loadKit = () => SceneLoader.ImportMeshAsync('', MARKET_KIT_URL.slice(0, slash + 1), MARKET_KIT_URL.slice(slash + 1), scene).then((r) => {
    if (disposed) { for (const m of r.meshes) m.dispose(false, true); return; }
    if (o.ahead) { kitAt.setEnabled(false); void o.ahead(r.meshes).then(() => { if (!disposed) kitAt.setEnabled(true); }); }
    for (const m of r.meshes) { if (!m.parent) m.parent = kitAt; m.isPickable = false; m.receiveShadows = true; }
    mark('kit');
    if (o.prewarm) void prewarmMeshes(scene, r.meshes).then(() => mark('kit warm'));
  }).catch((e) => console.warn('[COAST] market kit', e)).finally(() => kitDone());

  // the townsfolk: the Venice watchers' bodies, idling, facing the street; paused while off screen
  const folk = TOWNSFOLK.slice(0, Math.max(0, Math.min(TOWNSFOLK.length, Math.round(o.townsfolk))));
  let crowd: Onlookers | null = null;
  // lane/world-integrate: a townsperson waits under the ground (there, so that the body merge goes on with it) until it is one body and drawn once
  const below = new Set<TransformNode>(), up = new WeakMap<TransformNode, Promise<void>>();
  /** One at a time, and a breath between: the next is asked for once the last one stands. */
  const nextOne = async (b: TransformNode): Promise<void> => {
    await up.get(b);
    for (const from = t; !disposed && t - from < FOLK_PAUSE_SEC;) await new Promise<void>((r) => { scene.onBeforeRenderObservable.addOnce(() => r()); });
  };
  const rise = (b: TransformNode): void => {
    below.add(b);
    const unseen = keepUnseen(b);
    const next = inTurn(b.getChildMeshes().filter((m) => m.material && m.isVisible && m.isEnabled()), (m) => m.isDisposed());
    setBodyMergePace(scene, b, FOLK_ASK_EVERY);
    up.set(b, comeUp(b, {
      part: () => {
        unseen.more();
        const m = next(), e = scene.getEngine(), was = e.currentRenderPassId;
        if (!m) return;
        e.currentRenderPassId = scene.activeCamera?.renderPassId ?? was;   // the picture's own pass: a shader is kept by pass
        try { m.isReady(true); } catch { /* left to fail where it always did */ } finally { e.currentRenderPassId = was; }
      },
      joining: () => bodyMergeState(scene, b) === 'pending', ahead: () => o.ahead!(b.getChildMeshes().filter((m) => m.layerMask !== 0)),
      gone: () => disposed || b.isDisposed(), next: (fn) => { scene.onBeforeRenderObservable.addOnce(fn); }, now: () => t,
    }).finally(() => { below.delete(b); unseen.end(); }));
  };
  // lane/world-on: the four are nine draws each; from your home on the Coast (110 m) they broke the phone's row and were a dozen pixels tall
  const stood: TransformNode[] = [], phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';
  const far = farFolk(() => stood.filter((b) => !below.has(b)), () => scene.activeCamera?.globalPosition ?? null);
  const loadCrowd = () => folk.length ? new Onlookers(scene, folk.map((p) => new Vector3(p.at[0], terrainY(p.at[0], p.at[1]), p.at[1])), '#2b3550',
    new Vector3((STREET.x0 + STREET.x1) / 2, terrainY((STREET.x0 + STREET.x1) / 2, STREET.z), STREET.z), { pauseOffscreen: true, restBetweenCheers: true, idleBobStepSec: 0.2, oneBodyPerFrame: true, phoneLod: feel('coast.townsfolkLod', COAST_TOWNSFOLK_LOD) >= 0.5, nextAfterMergeSec: feel('coast.townsfolkWaitMerge', COAST_TOWNSFOLK_WAIT_MERGE), ...(o.ahead ? { nextAfter: nextOne } : {}), onSpawn: (b) => { mark('body'); stood.push(b); if (o.ahead) rise(b); if (o.prewarm) void prewarmMeshes(scene, b.getChildMeshes()).then(() => mark('body warm')); } }) : null;

  // "!" over a townsperson whose quest is on offer
  const bang = new DynamicTexture('coast_bang', 64, scene, false); texs.push(bang);
  const bg = bang.getContext() as CanvasRenderingContext2D;
  bg.clearRect(0, 0, 64, 64); bg.fillStyle = '#FACC15'; bg.beginPath(); bg.arc(32, 32, 30, 0, Math.PI * 2); bg.fill();
  bg.fillStyle = '#111'; bg.font = 'bold 46px sans-serif'; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText('!', 32, 35);
  bang.hasAlpha = true; bang.update();
  const bm = new StandardMaterial('coast_bang_mat', scene); bm.disableLighting = true; bm.emissiveTexture = bang; bm.opacityTexture = bang; mats.push(bm);
  const marks = new Map<string, Mesh>();
  for (const p of folk) {
    const m = MeshBuilder.CreatePlane(`coast_bang_${p.id}`, { size: 0.7 }, scene);
    m.material = bm; m.billboardMode = Mesh.BILLBOARDMODE_ALL; m.isPickable = false; m.parent = root;
    m.position.set(p.at[0], terrainY(p.at[0], p.at[1]) + 2.45, p.at[1]); m.setEnabled(false);
    marks.set(p.id, m);
  }

  let t = 0, heavy = false;
  const startHeavy = () => { heavy = true; mark('start'); void loadKit(); crowd = loadCrowd(); };
  if (!(o.heavyAfterSec! > 0)) startHeavy();
  return {
    root,
    ready: Promise.allSettled([kit]).then(() => undefined),
    townsfolk: folk.length,
    events,
    setOffers(ids) { for (const [id, m] of marks) m.setEnabled(ids.has(id)); },
    update(dt) {
      t += dt;
      if (!heavy && !disposed && t >= o.heavyAfterSec!) startHeavy();
      if (phone) far(dt);
      if (!below.size) crowd?.update(dt);   // its breathing writes the height
      for (const m of marks.values()) if (m.isEnabled()) m.position.y += Math.sin(t * 3) * 0.002;
    },
    dispose() { disposed = true; crowd?.dispose(); for (const x of texs) x.dispose(); for (const m of mats) m.dispose(); root.dispose(false, true); },
  };
}
