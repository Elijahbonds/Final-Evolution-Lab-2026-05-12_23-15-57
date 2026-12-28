// THE DUNK CONTEST'S GYM (owner 2026-12-26; `dunk.gym`, nexus/dunkGym.ts has the plan, the light and the pick). A hall round a full 28 x 15 m
// hardwood court: dark, four full banks of people, one spotlight on the rim.
//
// The volleyball Gym (GymHall.ts) is a bright hall round a beach-size court: this keeps its way of building (planes facing in, so the intro's
// crane outside the room sees through them; the shared painted crowd, visual/PlacePack paintCrowdStand) and none of its light. Everything that
// is one colour is ONE mesh with the colours on its corners, so the hall is five draws on a phone:
//   the court floor · the shell (walls, ceiling, the floor round the court, the seats' steps, the roof trusses) · the crowd · the lamps · the beam.
// The walls carry no lettering (assumption: the name Evolution Rec is kept for the 5-on-5 home, coordinator 2026-12-26).
// Visual only: no collider, no rule, nothing read by the dunk.
import { Color3, DynamicTexture, FresnelParameters, Matrix, Mesh, MeshBuilder, PBRMaterial, SpotLight, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { Material, Scene } from '@babylonjs/core';
import { FULL_COURT } from '../hoops/fullcourt/court';
import { gymPlan, type GymPlan } from './dunkGym';
import { paintCrowdStand } from '../visual/PlacePack';
import { makeTexture } from '../court/texture';

/** The hall's paint. The wood is a dark walnut: the ball is orange, and on a pale maple it goes missing. */
export const GYM_PAINT = {
  wood: '#54321e', grain: '#2f1a0e', key: '#16304f', apron: '#101a2b', line: '#f4efe4',
  round: '#14151b', wall: '#121826', rail: '#6e4818', ceiling: '#08090c', truss: '#3a3f4c', step: '#14161d', board: '#23283a',
} as const;
/** The painted crowd: people per metre of bench, metres one texture spans, and how much of their own colour shows with the house lights down
 *  (front row -> back row). */
export const GYM_CROWD = { perM: 1.75, spanM: 14, front: 1, back: 0.34 } as const;
/** The spotlight: light on the rim (PBR illuminance at the rim, × distance² = the lamp's intensity), its cone, the beam's look. */
export const GYM_SPOT = { atRim: 6, angle: 0.62, exponent: 10, color: '#fff4e0', beam: 0.42, beamR0: 0.32, beamR1: 1.7, soft: 2.2 } as const;
/** The floor's canvas: px across the court's width plus its apron. */
const FLOOR = { apronX: 1.6, apronZ: 1.6, pxW: 1024, pxH: 1664 } as const;

/** Pure drawing: the full court, in metres from its centre (the plan's), planks along the length, light falling off from the near rim. */
export function drawGymFloor(g: CanvasRenderingContext2D, W: number, H: number, wM: number, hM: number, rimFromMid: number): void {
  const F = FULL_COURT, P = GYM_PAINT, sx = W / wM, sy = H / hM, X = (m: number): number => W / 2 + m * sx, Y = (m: number): number => H / 2 + m * sy;
  const hw = F.WIDTH_M / 2, hl = F.LENGTH_M / 2;
  g.globalAlpha = 1; g.fillStyle = P.apron; g.fillRect(0, 0, W, H);
  g.fillStyle = P.wood; g.fillRect(X(-hw), Y(-hl), F.WIDTH_M * sx, F.LENGTH_M * sy);
  // planks: thin strips, each a shade off, with their joints
  let seed = 77; const rnd = (): number => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const strips = 75;
  for (let i = 0; i < strips; i++) {
    const x0 = X(-hw) + (i / strips) * F.WIDTH_M * sx, w = (F.WIDTH_M * sx) / strips;
    g.fillStyle = rnd() < 0.5 ? '#ffd9a8' : P.grain; g.globalAlpha = 0.03 + rnd() * 0.07; g.fillRect(x0, Y(-hl), w, F.LENGTH_M * sy);
    g.globalAlpha = 0.35; g.fillStyle = P.grain; for (let k = 0; k < 6; k++) g.fillRect(x0, Y(-hl) + rnd() * F.LENGTH_M * sy, w, 1.5);
  }
  g.globalAlpha = 1;
  g.strokeStyle = P.line; g.lineCap = 'butt'; g.lineWidth = Math.max(3, 0.05 * sx);
  const ring = (cx: number, cz: number, r: number, a0: number, a1: number, fill = false): void => { g.beginPath(); g.ellipse(X(cx), Y(cz), r * sx, r * sy, 0, a0, a1); if (fill) g.fill(); else g.stroke(); };
  for (const end of [-1, 1] as const) {   // −1: the near end (the rim the Dunk plays to), 1: the far one
    const base = end * hl, ft = base - end * F.LANE_DEPTH_M, rim = end * rimFromMid;
    g.fillStyle = P.key; g.fillRect(X(-F.LANE_HALF_W_M), Math.min(Y(base), Y(ft)), 2 * F.LANE_HALF_W_M * sx, F.LANE_DEPTH_M * sy);
    g.strokeRect(X(-F.LANE_HALF_W_M), Math.min(Y(base), Y(ft)), 2 * F.LANE_HALF_W_M * sx, F.LANE_DEPTH_M * sy);
    const [a0, a1] = end < 0 ? [0, Math.PI] : [Math.PI, 2 * Math.PI];
    ring(0, ft, F.CENTRE_CIRCLE_R_M, a0, a1);
    // the three-point line: 6.75 m from the ring, straight 0.9 m inside the sidelines (FIBA art. 2.4.4)
    const cx = hw - 0.9, dz = Math.sqrt(6.75 ** 2 - cx ** 2), t = Math.atan2(dz, cx);
    ring(0, rim, 6.75, end < 0 ? t : Math.PI + t, end < 0 ? Math.PI - t : 2 * Math.PI - t);
    g.beginPath(); for (const s of [-1, 1]) { g.moveTo(X(s * cx), Y(base)); g.lineTo(X(s * cx), Y(rim - end * dz)); } g.stroke();
  }
  g.strokeRect(X(-hw), Y(-hl), F.WIDTH_M * sx, F.LENGTH_M * sy);
  g.beginPath(); g.moveTo(X(-hw), Y(0)); g.lineTo(X(hw), Y(0)); g.stroke();
  ring(0, 0, F.CENTRE_CIRCLE_R_M, 0, 2 * Math.PI);
  // the light lies on the near end: the rim's pool, falling to a third at the far baseline (the lines dim with the wood)
  const cy = Y(-rimFromMid + 1.4), f = g.createRadialGradient(W / 2, cy, 2.6 * sx, W / 2, cy, 13 * sx);
  f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,0.84)'); g.fillStyle = f; g.fillRect(0, 0, W, H);
}

export interface HoopsGymHandle { readonly draws: number; dispose(): void }

/** One mesh out of many, a colour on every corner. */
class Tinted {
  private parts: Mesh[] = [];
  constructor(private scene: Scene) {}
  add(m: Mesh, hex: string, top?: string): Mesh {
    const c = Color3.FromHexString(hex).toLinearSpace(), t = top ? Color3.FromHexString(top).toLinearSpace() : c;
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!, col: number[] = [];
    let lo = Infinity, hi = -Infinity; for (let i = 1; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]); }
    for (let i = 1; i < pos.length; i += 3) { const k = hi > lo ? (pos[i] - lo) / (hi - lo) : 0, q = Color3.Lerp(c, t, k); col.push(q.r, q.g, q.b, 1); }
    m.setVerticesData(VertexBuffer.ColorKind, col); this.parts.push(m);
    return m;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, hex: string, yaw = 0): Mesh {
    const m = MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, this.scene); m.position.set(x, y, z); m.rotation.y = yaw;
    return this.add(m, hex);
  }
  done(name: string, mat: Material, parent: TransformNode): Mesh | null {
    const one = Mesh.MergeMeshes(this.parts, true, true); this.parts = [];
    if (!one) return null;
    one.name = name; one.material = mat; one.parent = parent; one.isPickable = false;
    return one;
  }
}

/** Build the hall under `root`. The spec's own painted ground goes out of sight (it stays for the bounds and the pick) and its texture is freed. */
export function buildHoopsGym(scene: Scene, root: TransformNode, plan: GymPlan = gymPlan()): HoopsGymHandle {
  const holder = new TransformNode('hoops_gym', scene); holder.parent = root;
  const mats: Material[] = [], texes: Texture[] = [], P = GYM_PAINT, C = plan.court, H = plan.hall;
  for (const m of root.getChildMeshes(false)) if (m.name === 'venue_ground') {
    m.isVisible = false;
    const gm = m.material; if (gm instanceof PBRMaterial && gm.albedoTexture instanceof DynamicTexture) { gm.albedoTexture.dispose(); gm.albedoTexture = null; }
  }
  // ── the court floor ──
  const wM = C.maxX - C.minX + 2 * FLOOR.apronX, hM = C.maxZ - C.minZ + 2 * FLOOR.apronZ;
  const floor = MeshBuilder.CreateGround('hoops_gym_floor', { width: wM, height: hM }, scene); floor.position.set(0, 0, C.midZ); floor.parent = holder;
  const ft = makeTexture(scene, 'hoops_gym_floor_tex', FLOOR.pxW, FLOOR.pxH, (g) => {
    // a ground's v runs up +z and the canvas runs down: draw the near end (−z) at the bottom
    const c = g as CanvasRenderingContext2D; c.save(); c.translate(0, FLOOR.pxH); c.scale(1, -1); drawGymFloor(c, FLOOR.pxW, FLOOR.pxH, wM, hM, C.midZ - C.rimZ); c.restore();
  });
  const fm = new PBRMaterial('hoops_gym_floor_m', scene); fm.metallic = 0; fm.roughness = 0.42; fm.environmentIntensity = 0.3; fm.directIntensity = 1.35; fm.maxSimultaneousLights = 6; mats.push(fm);
  if (ft) { fm.albedoTexture = ft; ft.anisotropicFilteringLevel = 8; texes.push(ft); } else fm.albedoColor = Color3.FromHexString(P.wood);
  floor.material = fm; floor.isPickable = false; floor.receiveShadows = true; floor.freezeWorldMatrix();
  // ── the shell ──
  const T = new Tinted(scene), W = H.maxX - H.minX, D = H.maxZ - H.minZ, mz = (H.minZ + H.maxZ) / 2;
  const round = MeshBuilder.CreateGround('g', { width: W, height: D }, scene); round.position.set(0, -0.03, mz); T.add(round, P.round);
  // a plane's face looks down −z: a wall with inward normal (nx, nz) is yawed by atan2(−nx, −nz)
  const wall = (x: number, z: number, nx: number, nz: number, w: number): void => {
    const p = MeshBuilder.CreatePlane('w', { width: w, height: H.height }, scene); p.position.set(x, H.height / 2, z); p.rotation.y = Math.atan2(-nx, -nz); T.add(p, P.wall, P.ceiling);
    const r = MeshBuilder.CreatePlane('w', { width: w, height: 0.3 }, scene); r.position.set(x + nx * 0.06, 6.6, z + nz * 0.06); r.rotation.y = Math.atan2(-nx, -nz); T.add(r, P.rail);
  };
  wall(0, H.minZ, 0, 1, W); wall(0, H.maxZ, 0, -1, W); wall(H.minX, mz, 1, 0, D); wall(H.maxX, mz, -1, 0, D);
  const roof = MeshBuilder.CreatePlane('w', { width: W, height: D }, scene); roof.position.set(0, H.height, mz); roof.rotation.x = -Math.PI / 2; T.add(roof, P.ceiling);
  for (const z of [C.midZ - 15, C.midZ - 7.5, C.midZ, C.midZ + 7.5, C.midZ + 15]) {   // the roof trusses
    for (const y of [H.height - 0.5, H.height - 1.5]) T.box(W, 0.14, 0.14, 0, y, z, P.truss);
    for (let i = 0; i < 16; i++) { const m = T.box(0.08, 1.35, 0.08, (i / 15 - 0.5) * (W - 2), H.height - 1, z, P.truss); m.rotation.z = i % 2 ? 0.62 : -0.62; }
  }
  // ── the banks: the steps in the shell, the people on one sloped sheet a bank ──
  const people: Mesh[] = [];
  for (const s of plan.stands) {
    const yaw = Math.atan2(s.nx, s.nz), deep = s.rows * plan.step.depth, rise = s.rows * plan.step.rise, face = Math.hypot(deep, rise);
    const at = (along: number, y: number, back: number): Vector3 => Vector3.TransformCoordinates(new Vector3(along, y, -back), Matrix.RotationY(yaw)).add(new Vector3(s.x, 0, s.z));
    const f = at(0, 0.5, 0); T.box(s.width, 1, 0.16, f.x, f.y, f.z, P.board, yaw);
    for (const side of [-1, 1]) { const e = at(side * s.width / 2, (rise + 1) / 2, deep / 2); T.box(0.14, rise + 1, deep, e.x, e.y, e.z, P.step, yaw); }
    const sheet = MeshBuilder.CreatePlane('p', { width: s.width, height: face }, scene), c = at(0, 0.95 + rise / 2, deep / 2);
    const uv = sheet.getVerticesData(VertexBuffer.UVKind)!, pos = sheet.getVerticesData(VertexBuffer.PositionKind)!, col: number[] = [];
    for (let i = 0; i < uv.length / 2; i++) {
      uv[i * 2] = uv[i * 2] * (s.width / GYM_CROWD.spanM) + (s.nx + 1) * 0.37 + (s.nz + 1) * 0.21;
      const k = pos[i * 3 + 1] > 0 ? GYM_CROWD.back : GYM_CROWD.front; col.push(k, k, k, 1);
    }
    sheet.setVerticesData(VertexBuffer.UVKind, uv); sheet.setVerticesData(VertexBuffer.ColorKind, col);
    // the plane's face looks down −z: pitch its top back, then turn it to the court
    sheet.rotationQuaternion = null; sheet.rotation.set(Math.atan2(deep, rise), yaw + Math.PI, 0); sheet.position.copyFrom(c); people.push(sheet);
  }
  const sm = new PBRMaterial('hoops_gym_shell_m', scene); sm.albedoColor = Color3.White(); sm.metallic = 0; sm.roughness = 0.95; sm.environmentIntensity = 0.16; sm.directIntensity = 0.13; mats.push(sm);
  const shell = T.done('hoops_gym_shell', sm, holder);
  const ct = makeTexture(scene, 'hoops_gym_crowd_tex', 1024, 512, (g) => paintCrowdStand(g as unknown as Parameters<typeof paintCrowdStand>[0], 1024, 512, { rows: plan.stands[0].rows, accent: '#ffb347', seed: 31, perRow: Math.round(GYM_CROWD.spanM * GYM_CROWD.perM), bg: '#14161d' }));
  const cm = new StandardMaterial('hoops_gym_crowd_m', scene); cm.disableLighting = true; cm.specularColor = Color3.Black(); cm.emissiveColor = Color3.White(); mats.push(cm);
  if (ct) { ct.wrapU = Texture.WRAP_ADDRESSMODE; cm.diffuseTexture = ct; texes.push(ct); } else cm.emissiveColor = Color3.FromHexString('#2a2c34');
  const crowd = Mesh.MergeMeshes(people, true, true); if (crowd) { crowd.name = 'hoops_gym_crowd'; crowd.material = cm; crowd.parent = holder; crowd.isPickable = false; }
  // ── the lamps: the spotlight's can and a row of dimmed house lights ──
  const from = new Vector3(...plan.spot.from), at = new Vector3(...plan.spot.at), dir = at.subtract(from), len = dir.length(); dir.normalize();
  const L = new Tinted(scene);
  const lens = MeshBuilder.CreateDisc('l', { radius: GYM_SPOT.beamR0, tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene); lens.position.copyFrom(from); lens.lookAt(at); L.add(lens, '#ffffff');
  for (const z of [C.midZ - 7.5, C.midZ + 7.5]) for (const x of [-9, 9]) L.box(2.6, 0.08, 0.34, x, H.height - 1.7, z, '#b8a888');
  const lm = new StandardMaterial('hoops_gym_lamp_m', scene); lm.disableLighting = true; lm.specularColor = Color3.Black(); lm.emissiveColor = Color3.White(); mats.push(lm);
  const lamps = L.done('hoops_gym_lamps', lm, holder);
  // ── the beam: light in the air, brightest at the lamp and gone before the rim (it must never lie over the ball) ──
  const beam = MeshBuilder.CreateCylinder('hoops_gym_beam', { height: len, diameterTop: GYM_SPOT.beamR0 * 2, diameterBottom: GYM_SPOT.beamR1 * 2, tessellation: 40, subdivisions: 4, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const bp = beam.getVerticesData(VertexBuffer.PositionKind)!, bc: number[] = [];
  for (let i = 1; i < bp.length; i += 3) { const k = bp[i] / len + 0.5; bc.push(1, 1, 1, GYM_SPOT.beam * k * k); }
  beam.setVerticesData(VertexBuffer.ColorKind, bc); beam.hasVertexAlpha = true;
  beam.position.copyFrom(from).addInPlace(at).scaleInPlace(0.5);
  beam.rotation.x = Math.acos(Math.max(-1, Math.min(1, -dir.y))) * (dir.z < 0 ? 1 : -1);
  const bm = new StandardMaterial('hoops_gym_beam_m', scene); bm.disableLighting = true; bm.emissiveColor = Color3.FromHexString(GYM_SPOT.color); bm.specularColor = Color3.Black(); bm.alpha = 0.99; bm.alphaMode = 1; bm.disableDepthWrite = true; mats.push(bm);
  // (seen edge-on the cone fades to nothing, so the light has no hard side)
  bm.emissiveFresnelParameters = new FresnelParameters({ bias: 0, power: GYM_SPOT.soft, leftColor: Color3.Black(), rightColor: Color3.White() });
  beam.material = bm; beam.parent = holder; beam.isPickable = false; beam.receiveShadows = false;
  // ── the light itself, on the rim, the board, the lane and whoever is up there ──
  const spot = new SpotLight('hoops_gym_spot', from, dir, GYM_SPOT.angle, GYM_SPOT.exponent, scene);
  spot.diffuse = Color3.FromHexString(GYM_SPOT.color); spot.specular = spot.diffuse.scale(0.4); spot.intensity = GYM_SPOT.atRim * len * len; spot.parent = holder;
  if (shell) spot.excludedMeshes = [shell];
  for (const m of [shell, crowd, lamps, beam]) m?.freezeWorldMatrix();
  holder.onDisposeObservable.addOnce(() => { spot.dispose(); for (const m of mats) m.dispose(); for (const t of texes) t.dispose(); });   // it goes with the venue's root
  return { draws: [floor, shell, crowd, lamps, beam].filter(Boolean).length, dispose() { holder.dispose(); } };
}

/** The spotlight's strength is in physical units, which a StandardMaterial reads raw (the judges' cloth went white): such meshes keep the
 *  hall's other light. Called once the mode's own things stand, and again after the contest set. No spotlight, no work. */
export function spareFromGymSpot(scene: Scene): number {
  const spot = scene.getLightByName('hoops_gym_spot'); if (!spot) return 0;
  const add = scene.meshes.filter((m) => m.material instanceof StandardMaterial && !m.material.disableLighting && !spot.excludedMeshes.includes(m));
  if (add.length) spot.excludedMeshes = [...spot.excludedMeshes, ...add];
  return add.length;
}

// ── THE CORNER PROPS ─────────────────────────────────────────────────────────────────────────────────────────────────
// The two things across the runway's front corners are play surfaces (core/DunkParkour cornerPanes: the wall run and the rebound). A bus and an
// event tent have no business indoors: here a bank of folded bleachers stands where the bus does and a rack of wall pads where the tent does,
// at the same faces and the same lengths.
export type GymProp = 'bleachers' | 'pads';
export function buildGymProp(scene: Scene, kind: GymProp): TransformNode {
  const root = new TransformNode(`dunk_gym_${kind}`, scene), T = new Tinted(scene);
  if (kind === 'bleachers') {
    T.box(6.4, 2.9, 1.2, 0, 1.45, 0, '#4b3322');
    for (let i = 0; i < 9; i++) { T.box(6.36, 0.17, 1.3, 0, 0.42 + i * 0.29, 0, i % 3 === 2 ? '#c98a3c' : '#7a5432'); }
    T.box(6.42, 0.3, 1.32, 0, 0.15, 0, '#1b2a45'); for (const x of [-3.15, 0, 3.15]) T.box(0.12, 2.94, 1.34, x, 1.47, 0, '#20242e');
  } else {
    T.box(4.2, 2.3, 0.5, 0, 1.15, 0, '#141d33');
    for (let i = 0; i < 6; i++) T.box(0.66, 2.16, 0.62, -1.75 + i * 0.7, 1.16, 0, i % 2 ? '#22365e' : '#1b2a4a');
    T.box(4.22, 0.12, 0.64, 0, 1.75, 0, '#b8782c'); T.box(4.26, 0.08, 0.64, 0, 2.32, 0, '#2c3242');
  }
  const m = new PBRMaterial(`dunk_gym_${kind}_m`, scene); m.albedoColor = Color3.White(); m.metallic = 0; m.roughness = 0.7; m.environmentIntensity = 0.4; m.directIntensity = 0.7;
  const one = T.done(`dunk_gym_${kind}_mesh`, m, root); if (one) one.receiveShadows = true;
  root.onDisposeObservable.add(() => m.dispose());
  return root;
}
