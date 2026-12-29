/**
 * Chapter 2's view (lane/story-ch2): what World 2 draws on top of the story view's merged pieces. No new art (the brief): boxes,
 * a torus and a capsule in one vertex-coloured mesh, thin instances for what repeats, the Venice court dressing round both courts,
 * A2's placeholder bodies in storm colours. Every part reads the director (world/ch2/storm.ts) and the map; nothing here writes the sim.
 *
 *   static      ONE mesh: both courts' painted floors, the four hoops (pole, board, rim; the park's rim bent), the yellow doors and the
 *               bus stop's sign.
 *   the wall    ONE box, thin-instanced per storm-wall section, scaled to the section's live height (world2.ts ringPieces).
 *   the storm   ONE open cylinder round the active court at the storm's radius (br/zone.ts's circle, turned inside out), and in the
 *               shadow's third phase a low lid at the flight ceiling.
 *   callers     ONE sphere, thin-instanced: each caller's light (calling: at its door, bobbing; carried: over your head; answered: a
 *               steady light at its door), and the drop's marker while you carry.
 *   the friend  ONE capsule figure outside the fence.
 *   furniture   the Venice courts' fence (gapped where the storm wall's gaps are), posts, benches and light poles (5 draws).
 * Draws while World 2 is in view: about 11. Every colour [PLACEHOLDER]; every size [TUNE].
 */

import {
  Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, VertexBuffer,
  type AbstractMesh, type Scene,
} from '@babylonjs/core';
import { mountCourtsDressing, FENCE, type CourtsDressing } from '@/lib/adventure/venice/courtsDressing';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { StoryMap } from '../story/storyMap';
import type { BlockPiece } from '../pieces';
import type { PlaceholderBody } from '../view';
import { RING_ID, W2_COURTS, W2_ID, type CourtSpec } from './world2';
import { feel } from '@/lib/feel-panel/feel';
import { isStormBornId } from './bestiary';
import { STORY_CH2_FIGHT_LIGHT, innerFaceOnly, mountFightLight, stormRim } from './fightLight';
import { FENCE_HALF, FENCE_NEAR, STORY_SEE_THROUGH, seeThrough, type Thing } from '../../host/seeThrough';
import { keepOutOfCornerDark } from '../../../creatures/cornerDark';
import type { Ch2Director } from './storm';
import { RIM_RADIUS } from '../../../core/courtDims';
import { distToArea, farHubHidden } from '../storyPhonePerf';

/** Past this many metres (camera to a world's area, on the ground) World 1 and World 2 are not drawn while Chapter 2 is on: from
 *  World 1 (260 m and more) World 2 is a speck behind the hub that cost ~17 draws on a phone, and from World 2 World 1 cost ~17 more
 *  (measured, ch2-rig.mts). The hub never is (its floor always draws, storyPhonePerf.ts), and from the hub both worlds stay in view
 *  across the void (146 m and 186 m at most). The hub's far-dressing rule, the same hysteresis. [TUNE] */
export const FAR_WORLD_M = 200;
/** A world's own meshes: the story view's merged pieces, the dressing's, its gates; World 1's Stonerise art; all this view mounts. */
const WORLD_MESH: Record<'w1' | 'w2' | 'hub', RegExp> = {
  w1: /^(story_w1_|dress_w1_|w1art_|story_gate_gate\.w1\.)/,
  w2: /^(story_w2_|dress_w2_|story_gate_gate\.w2\.)/,
  // the hub only from deep inside World 2 (its far end is 376 m from the hub, which cost ~9 draws there with its shadows); from World 1
  // and the void it always draws, as storyPhonePerf.ts keeps it
  hub: /^(story_hub_|dress_hub_|spp_hub_|story_gate_gate\.w[0-9]$)/,
};
/** What of World 2 casts no shadow on a phone or anywhere: the furniture and the dressing's trim (phoneNeverCasts' rule, kept for
 *  what lands after its sweep). */
const W2_NO_CAST = /^(venice_|dress_w2_|story_gate_gate\.w2\.|story_w2_friend$)/;

/** The storm's look. [PLACEHOLDER] */
const STORM = { color: '#1f2937', alpha: 0.38, heightM: 44, belowM: 6 } as const;
const COL = {
  parkFloor: '#3d6b5a', eventFloor: '#8f3a3a', pole: '#4b5563', board: '#e5e7eb', rim: '#f97316', door: '#facc15', sign: '#38bdf8',
  wall: '#3b4250', caller: '#fde68a', friend: '#38bdf8', hood: '#1e3a5f', stormBody: '#64748b',
} as const;

export interface Ch2Mount {
  sync(dt: number): void;
  /** A2's body for this id should not be drawn (a rim: the hoop is its body). */
  skipBody(id: string): boolean;
  /** Storm colours for the storm-born (call before a phone merges the body's parts). */
  tint(id: string, ph: PlaceholderBody): void;
  /** The materials the creeping grey drains (world/ch2/grey.ts). */
  readonly materials: StandardMaterial[];
  readonly meshes: AbstractMesh[];
  dispose(): void;
}

/** Paint every vertex of `m` one colour (the merged mesh keeps them). */
function paint(m: Mesh, hex: string): Mesh {
  const c = Color3.FromHexString(hex), n = m.getTotalVertices(), data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { data[i * 4] = c.r; data[i * 4 + 1] = c.g; data[i * 4 + 2] = c.b; data[i * 4 + 3] = 1; }
  m.setVerticesData(VertexBuffer.ColorKind, data);
  return m;
}

function matte(scene: Scene, name: string, hex: string, emissive = 0): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.05, 0.05, 0.05);
  if (emissive > 0) m.emissiveColor = Color3.FromHexString(hex).scale(emissive);
  return m;
}

/** The fence round a Chapter 2 court: Venice's three sides, with the storm wall's entrance gaps left open at both ends. */
export function ch2FenceRuns(c: CourtSpec): (cx: number, cz: number) => Array<[number, number, number, number]> {
  const g = c.ring.gap;
  return (cx, cz) => {
    const w = FENCE.halfW, l = FENCE.halfL;
    return [
      [cx - w, cz - l, cx - w, cz + l],
      [cx - w, cz - l, cx - g, cz - l], [cx + g, cz - l, cx + w, cz - l],
      [cx - w, cz + l, cx - g, cz + l], [cx + g, cz + l, cx + w, cz + l],
    ];
  };
}

/** A court as the dressing's Spot (it reads `id`, `label` and `at` only; the rest is Venice's door data and means nothing here). */
const spotOf = (c: CourtSpec): Spot => ({ id: `ch2.${c.id}`, label: c.id, district: 'ch2', at: [c.x, c.z], radius: 0, modes: [], route: '' } as unknown as Spot);

export function mountCh2View(scene: Scene, map: StoryMap, dir: Ch2Director, phone = false): Ch2Mount | null {
  const w2 = map.worlds.get(W2_ID);
  if (!w2) return null;
  const owned: { dispose(): void }[] = [];
  const materials: StandardMaterial[] = [];
  const meshes: AbstractMesh[] = [];
  const keepMat = (m: StandardMaterial) => { owned.push(m); materials.push(m); return m; };
  const keepMesh = <T extends AbstractMesh>(m: T): T => { owned.push(m); meshes.push(m); m.isPickable = false; return m; };
  const root = new TransformNode('ch2_root', scene);
  owned.push(root);

  // ── the static mesh ──
  const parts: Mesh[] = [], hoops: Thing[] = [];   // lane/monster-bar: where each hoop stands, so it can fade when it hides you
  for (const c of [W2_COURTS.park, W2_COURTS.event]) {
    const f = MeshBuilder.CreateGround('ch2_floor', { width: c.halfW * 2, height: c.halfL * 2 }, scene);
    f.position.set(c.x, 0.015, c.z);
    parts.push(paint(f, c.id === 'park' ? COL.parkFloor : COL.eventFloor));
    for (const s of [-1, 1]) {
      const rimZ = c.z + s * (c.halfL - 1.2), baseZ = c.z + s * (c.halfL + 0.4);
      hoops.push({ x: c.x, z: (rimZ + baseZ) / 2, w: 1, d: Math.abs(baseZ - rimZ) / 2 + 0.4 });
      const pole = MeshBuilder.CreateBox('ch2_pole', { width: 0.18, height: c.rimY + 0.6, depth: 0.18 }, scene);
      pole.position.set(c.x, (c.rimY + 0.6) / 2, baseZ);
      const arm = MeshBuilder.CreateBox('ch2_arm', { width: 0.12, height: 0.12, depth: Math.abs(baseZ - rimZ) - 0.3 }, scene);
      arm.position.set(c.x, c.rimY + 0.45, (baseZ + rimZ) / 2 + s * 0.15);
      const board = MeshBuilder.CreateBox('ch2_board', { width: 1.8, height: 1.05, depth: 0.06 }, scene);
      board.position.set(c.x, c.rimY + 0.45, rimZ + s * 0.35);
      const rim = MeshBuilder.CreateTorus('ch2_rim', { diameter: RIM_RADIUS * 2, thickness: 0.04, tessellation: 16 }, scene);
      rim.position.set(c.x, c.rimY, rimZ);
      if (c.id === 'park' && s < 0) rim.rotation.x = 0.2;   // the bent rim (SET-01)
      parts.push(paint(pole, COL.pole), paint(arm, COL.pole), paint(board, COL.board), paint(rim, COL.rim));
    }
  }
  for (const [x, z, w, d, h, hex] of [
    [-29.7, 334, 0.4, 2.2, 2.6, COL.door], [29.7, 330, 0.4, 2.2, 2.6, COL.door], [-40, 401.7, 2.2, 0.4, 2.6, COL.door], [33, 409.6, 0.2, 0.2, 3.2, COL.sign],
  ] as const) {
    const b = MeshBuilder.CreateBox('ch2_door', { width: w, height: h, depth: d }, scene);
    b.position.set(x, h / 2, z);
    parts.push(paint(b, hex));
  }
  const stat = keepMesh(Mesh.MergeMeshes(parts, true, true)!);
  stat.name = 'story_w2_ch2'; stat.parent = root;
  const statMat = keepMat(matte(scene, 'story_w2_ch2_mat', '#ffffff', 0.12));
  const see = feel('story.seeThrough', STORY_SEE_THROUGH) >= 0.5 ? seeThrough(stat, statMat, hoops) : null;   // lane/monster-bar
  const gone = new Map<AbstractMesh, ReturnType<typeof seeThrough>>(); if (see) gone.set(stat, see);
  const seeDark = see ? keepOutOfCornerDark(scene, (m) => !!gone.get(m)?.hidden()) : null;   // a computer's corner-darkening would still draw the faded hoop's edges
  if (seeDark) owned.push(seeDark);
  stat.material = statMat; stat.receiveShadows = true; stat.freezeWorldMatrix();

  // ── the storm wall: one box, a thin instance per section ──
  const ring = map.pieces.filter((p): p is BlockPiece => p.kind === 'block' && RING_ID.test(p.id));
  const wall = keepMesh(MeshBuilder.CreateBox('story_w2_stormwall', { size: 1 }, scene));
  wall.parent = root;
  wall.material = keepMat(matte(scene, 'story_w2_stormwall_mat', COL.wall, 0.25));
  const wallM = new Float32Array(ring.length * 16);
  const lastTop = new Float32Array(ring.length).fill(-1);
  const mtx = new Matrix(), sc = new Vector3(), pos = new Vector3(), rot = Quaternion.Identity();
  const writeWall = (): boolean => {
    let changed = false;
    ring.forEach((p, i) => {
      const top = p.off ? 0 : p.top;
      if (Math.abs(top - lastTop[i]) < 0.01) return;
      lastTop[i] = top; changed = true;
      sc.set(p.maxX - p.minX, Math.max(top, 0.0001), p.maxZ - p.minZ);
      pos.set((p.minX + p.maxX) / 2, top / 2, (p.minZ + p.maxZ) / 2);
      if (top < 0.05) sc.setAll(0);
      Matrix.ComposeToRef(sc, rot, pos, mtx);
      mtx.copyToArray(wallM, i * 16);
    });
    return changed;
  };
  writeWall();
  wall.thinInstanceSetBuffer('matrix', wallM, 16, false);
  wall.alwaysSelectAsActiveMesh = false;

  // ── the storm: an open cylinder, and the lid of phase 3 ──
  const storm = keepMesh(MeshBuilder.CreateCylinder('ch2_storm', { diameter: 2, height: 1, tessellation: 40, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene));
  const sm = keepMat(matte(scene, 'ch2_storm_mat', STORM.color, 0.2));
  sm.alpha = STORM.alpha; sm.backFaceCulling = false; sm.disableLighting = true; sm.emissiveColor = Color3.FromHexString(STORM.color);
  storm.material = sm; storm.parent = root;
  const lit = feel('story.ch2FightLight', STORY_CH2_FIGHT_LIGHT) >= 0.5 ? mountFightLight(scene, statMat, phone) : null;   // lane/monster-bar: the storm lights its fights
  if (lit) { innerFaceOnly(storm); owned.push(lit); }
  const lid = keepMesh(MeshBuilder.CreateDisc('ch2_storm_lid', { radius: 1, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE }, scene));
  lid.rotation.x = Math.PI / 2; lid.material = sm; lid.parent = root; lid.setEnabled(false);

  // ── the callers' lights: one sphere, thin instances (three lights, three drop marks) ──
  const orb = keepMesh(MeshBuilder.CreateSphere('ch2_caller', { diameter: 0.8, segments: 8 }, scene));
  const om = keepMat(matte(scene, 'ch2_caller_mat', COL.caller, 1));
  om.disableLighting = true; orb.material = om; orb.parent = root;
  const nCallers = dir.view().callers.length;
  const orbM = new Float32Array(nCallers * 2 * 16);
  orb.thinInstanceSetBuffer('matrix', orbM, 16, false);

  // ── the friend ──
  const body = paint(MeshBuilder.CreateCapsule('ch2_friend_body', { height: 1.45, radius: 0.28 }, scene), COL.friend);
  body.position.y = 0.73;
  const head = paint(MeshBuilder.CreateSphere('ch2_friend_head', { diameter: 0.42, segments: 8 }, scene), COL.hood);
  head.position.y = 1.62;
  const friend = keepMesh(Mesh.MergeMeshes([body, head], true, true)!);
  friend.name = 'story_w2_friend'; friend.parent = root;
  friend.material = keepMat(matte(scene, 'story_w2_friend_mat', '#ffffff', 0.15));

  // ── the courts' furniture (Venice's, gapped for the storm wall): ONE mount for both courts, so five draws, not ten (the two rings'
  //    gaps are the same width, so one run rule serves both) ──
  const furniture: CourtsDressing[] = [
    mountCourtsDressing(scene, root, { spots: [spotOf(W2_COURTS.park), spotOf(W2_COURTS.event)], boards: false, runs: ch2FenceRuns(W2_COURTS.park) }),
  ];
  for (const f of furniture) owned.push(f);
  // lane/ch2-light: the fences round both courts give way too, a run and its posts at a time (this mount's own two materials, no draw added)
  if (see) {
    const runs: Thing[] = [W2_COURTS.park, W2_COURTS.event].flatMap((c) => ch2FenceRuns(c)(c.x, c.z)).map(([x0, z0, x1, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0) / 2 + FENCE_HALF, d: Math.abs(z1 - z0) / 2 + FENCE_HALF }));
    for (const m of root.getChildMeshes(false)) if (/^venice_(fences|posts)$/.test(m.name) && m.material) gone.set(m, seeThrough(m, m.material, runs, FENCE_NEAR));
  }

  // storm colours for the storm-born (A2's bodies, one shared material)
  let stormMat: StandardMaterial | null = null;
  const stormBody = () => { if (!stormMat) { stormMat = keepMat(matte(scene, 'ch2_stormborn_mat', COL.stormBody, 0.25)); if (lit) stormRim(stormMat); } return stormMat; };

  // A world out of sight past FAR_WORLD_M: its meshes switched off (out of the picture AND the shadow map: a layer mask kept them in
  // the map, measured). Only what this switched off is switched back on, so a mesh another view hid stays hidden.
  const far = (['w1', 'w2', 'hub'] as const).flatMap((id) => {
    const w = map.worlds.get(id);
    return w ? [{ id, area: w.area, re: WORLD_MESH[id], hidden: false, off: new Set<AbstractMesh>() }] : [];
  });
  const inW2 = (x: number, z: number) => distToArea(x, z, w2.area) === 0;
  const showFar = (f: (typeof far)[number], hide: boolean) => {
    if (hide) {
      for (const m of scene.meshes) {
        if (m.isDisposed() || f.off.has(m) || !m.isEnabled(false) || !(f.re.test(m.name) || (f.id === 'w2' && m.isDescendantOf(root)))) continue;
        m.setEnabled(false); f.off.add(m);
      }
    } else { for (const m of f.off) if (!m.isDisposed()) m.setEnabled(true); f.off.clear(); }
  };
  owned.push({ dispose: () => { for (const f of far) showFar(f, false); } });
  const uncast = () => {
    const g = scene.lights.map((l) => (l as { getShadowGenerator?: () => unknown }).getShadowGenerator?.()).find(Boolean) as
      { getShadowMap(): { renderList: AbstractMesh[] | null } | null; removeShadowCaster(m: AbstractMesh, kids?: boolean): unknown } | undefined;
    const list = g?.getShadowMap()?.renderList;
    if (!g || !list) return;
    for (const m of list.slice()) if ((lit && m.name.startsWith('ch2_storm')) || W2_NO_CAST.test(m.name) && (!m.name.startsWith('venice_') || m.isDescendantOf(root))) g.removeShadowCaster(m, false);
  };
  let frame = 0;

  let t = 0;
  return {
    materials, meshes,
    skipBody: (id) => id.startsWith('rim.'),
    tint(id, ph) { if (!isStormBornId(id)) return; const m = stormBody(); for (const x of ph.meshes) x.material = m; },
    sync(dt) {
      for (const g of gone.values()) g.sync(dt); seeDark?.sync();   // lane/monster-bar
      t += dt;
      const cam = scene.activeCamera;
      const again = ++frame % 60 === 0;   // re-asserted: the dressing and the art land late
      if (again) uncast();
      if (cam) {
        for (const f of far) {
          const x = cam.globalPosition.x, z = cam.globalPosition.z;
          const hide = (f.id !== 'hub' || inW2(x, z)) && farHubHidden(distToArea(x, z, f.area), FAR_WORLD_M, f.hidden);
          if (hide !== f.hidden || again) { f.hidden = hide; showFar(f, hide); }
        }
        if (far.find((f) => f.id === 'w2')?.hidden) return;
      }
      const v = dir.view();
      // the wall
      if (writeWall()) wall.thinInstanceBufferUpdated('matrix');
      // the storm round the active court
      const st = v.storm;
      storm.setEnabled(!!st);
      lit?.sync(st, dir.foePos(), dt);
      if (st) {
        storm.position.set(st.x, STORM.heightM / 2 - STORM.belowM, st.z);
        storm.scaling.set(st.r, STORM.heightM, st.r);
      }
      const lidOn = !!st && v.shadowPhase === 3;
      lid.setEnabled(lidOn);
      if (lidOn && st) { lid.position.set(st.x, st.ceilingY, st.z); lid.scaling.set(st.r, st.r, 1); }
      // the callers
      v.callers.forEach((c, i) => {
        const bob = Math.sin(t * 3 + i) * 0.25;
        let s = 0, x = c.pos.x, y = 1.6 + bob, z = c.pos.z;
        if (c.state === 'calling') s = 1 + 0.25 * Math.sin(t * 6);
        else if (c.state === 'carrying') { s = 0.6; x = NaN; }
        else if (c.state === 'returning') { s = 0.5; x = c.drop.x; z = c.drop.z; y = 0.4; }
        else if (c.state === 'answered') { s = 1.4; y = 3.2; }
        if (Number.isNaN(x)) { const p = dir.playerPos(); x = p.x; y = p.y + 2.3; z = p.z; }
        sc.setAll(s); pos.set(x, y, z);
        Matrix.ComposeToRef(sc, rot, pos, mtx); mtx.copyToArray(orbM, i * 16);
        // the drop's mark while you carry
        sc.set(c.state === 'carrying' ? 2.2 : 0, 0.08, c.state === 'carrying' ? 2.2 : 0); pos.set(c.drop.x, 0.05, c.drop.z);
        Matrix.ComposeToRef(sc, rot, pos, mtx); mtx.copyToArray(orbM, (nCallers + i) * 16);
      });
      orb.thinInstanceBufferUpdated('matrix');
      // the friend: facing the court
      friend.position.set(v.friend.pos.x, v.friend.pos.y, v.friend.pos.z);
      friend.setEnabled(!!v.court || v.friend.onCourt);   // quality pass 23: on the court after the chapter too (advStory.chapter2Polish)
    },
    dispose() { for (const o of owned.reverse()) o.dispose(); },
  };
}
