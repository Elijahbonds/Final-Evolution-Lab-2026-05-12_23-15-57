/**
 * LANTERNSIDE, PHASE 10 "TOGETHER" — your party's figures in the city, and this page's place sent to them (lane/city-c10; the rules:
 * cityPresence.ts; the connection: lib/party/social/together.ts). Mounted by CityMode only while `city.presence` is on.
 *
 *   one mesh   every friend drawn is ONE small mesh (vertex colour, no texture, no file, no skinned body): a figure of eleven boxes in
 *              their look's colours (skin, hair, top, bottom, shoes; the default look for a teen, whose look never leaves their
 *              device), its vertices moved on the CPU each frame (about 220 a figure): legs and arms swing with the distance walked.
 *              Made on the first friend drawn, hidden with none: zero draws alone. Not solid, not pickable, no shadow.
 *   names      the page draws each figure's name as a chip over the canvas (togetherUi): no texture, no draw.
 *   phones     the nearest PHONE_FRIENDS_MAX within PHONE_NEAR_M, each taking one of city-c8's six people (cityPeopleReserve); none in
 *              Venice's park (the quiet rule) or inside a room. A desktop draws five within DESKTOP_NEAR_M.
 *   sending    the player's place (and, for an adult, their look's colours) through Together.publish, which keeps the pace; inside a
 *              room the page says it left (Together.leaveCity) and says again where it is on the way out.
 */

import { Color3, Matrix, Mesh, StandardMaterial, Vector3, VertexBuffer, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { actOf, friendsDrawn, setCityPeopleReserve, togetherUi, lookToSend, type Chip } from './cityPresence';
import { cityTogether } from './cityTogether';
import type { Remote } from '@/lib/party/social/together';
import type { AirWay, CityAct, CityLook } from '@/server/netd/src/togetherRules';
import { bankOf, lieOf, SEAT_UP } from './cityPresenceAir';   // lane/travel (travel.friendsAir)
import { mountCrafts, type Carried, type CraftView } from './cityPresenceCraft';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { cachedIdentity } from '@/lib/babylon/core/playerIdentity';
import { partyClient } from '@/lib/party/social/client';

/** The default look (a teen's, or before a look's colours arrive): the hero's fallback palette. */
export const DEFAULT_LOOK: Required<CityLook> = { skin: '#c68642', hair: '#2b1a10', top: '#00e5ff', bottom: '#0b1220', shoes: '#a855f7' };
type Part = { box: [number, number, number, number, number, number]; c: keyof CityLook; swing: 'legL' | 'legR' | 'armL' | 'armR' | null };
/** The figure (metres, facing +z, feet at 0): x0, x1, y0, y1, z0, z1. [TUNE] a first-cut figure, not a body. */
export const FIGURE: readonly Part[] = [
  { box: [-0.2, -0.04, 0, 0.08, -0.08, 0.15], c: 'shoes', swing: 'legL' },
  { box: [0.04, 0.2, 0, 0.08, -0.08, 0.15], c: 'shoes', swing: 'legR' },
  { box: [-0.19, -0.05, 0.08, 0.9, -0.07, 0.07], c: 'bottom', swing: 'legL' },
  { box: [0.05, 0.19, 0.08, 0.9, -0.07, 0.07], c: 'bottom', swing: 'legR' },
  { box: [-0.24, 0.24, 0.88, 1.45, -0.12, 0.12], c: 'top', swing: null },
  { box: [-0.33, -0.25, 0.92, 1.42, -0.06, 0.06], c: 'skin', swing: 'armL' },
  { box: [0.25, 0.33, 0.92, 1.42, -0.06, 0.06], c: 'skin', swing: 'armR' },
  { box: [-0.05, 0.05, 1.44, 1.5, -0.05, 0.05], c: 'skin', swing: null },
  { box: [-0.12, 0.12, 1.49, 1.75, -0.12, 0.12], c: 'skin', swing: null },
  { box: [-0.13, 0.13, 1.73, 1.81, -0.13, 0.13], c: 'hair', swing: null },
  { box: [-0.13, 0.13, 1.55, 1.74, -0.13, -0.08], c: 'hair', swing: null },
];
const HIP_Y = 0.9, SHOULDER_Y = 1.42;
/** Five faces a box (the bottom is never seen), four corners each. */
export const VERTS_PER_FIGURE = FIGURE.length * 20;
export const TRIS_PER_FIGURE = FIGURE.length * 10;

/** One figure's rest geometry (local), with each vertex's swing group: pure, tested. */
export function figureGeometry(): { pos: number[]; nrm: number[]; part: number[]; idx: number[] } {
  const pos: number[] = [], nrm: number[] = [], part: number[] = [], idx: number[] = [];
  FIGURE.forEach((p, k) => {
    const [x0, x1, y0, y1, z0, z1] = p.box;
    const quads: Array<[number[][], number[]]> = [
      [[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]],
      [[[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]],
      [[[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]],
      [[[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1]],
      [[[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0]],
    ];
    for (const [q, n] of quads) {
      const base = pos.length / 3;
      for (const c of q) { pos.push(c[0], c[1], c[2]); nrm.push(n[0], n[1], n[2]); part.push(k); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });
  return { pos, nrm, part, idx };
}

/** How far a limb swings (radians) at this act and walk phase: legs and arms opposite. Pure. [TUNE] */
export function swingOf(act: CityAct, phase: number, group: Part['swing']): number {
  if (!group || act === 'idle' || act === 'bike' || act === 'board') return 0;
  const amp = act === 'run' ? 0.75 : 0.45;
  const s = Math.sin(phase) * amp;
  return group === 'legL' || group === 'armR' ? s : -s;
}

const MAX_FIGURES = 5;
/** lane/travel: a limb's still angle in the air: arms back along a flyer, legs forward in a seat and hands on the stick. Pure. [TUNE] */
export function airSwing(air: AirWay, group: Part['swing']): number {
  if (!group) return 0;
  const leg = group === 'legL' || group === 'legR';
  return air === 'fly' ? (leg ? 0 : 0.35) : leg ? -1.35 : -0.8;
}
/** How often the name chips are re-placed (s). */
const CHIP_EVERY_S = 0.1;

interface Shown { peer: string; name: string; x: number; z: number; yaw: number; act: CityAct; phase: number; look: string; /** lane/travel: off the ground: how, how high, lying and banked how far */ air?: AirWay; y: number; lie: number; bank: number }

export interface TogetherView {
  frame(dt: number): void;
  stats(): { friends: number; drawn: number; tris: number; reserve: number; sent: number };
  dispose(): void;
}

export interface TogetherViewOpts {
  tier: string;
  player: { pos: { x: number; y?: number; z: number }; facingYaw: number };
  groundY(x: number, z: number): number;
  /** Inside a room (at the bay): say you left, draw nobody. */
  inRoom(): boolean;
  /** A phone in Venice's park (city.phoneParkQuiet): draw nobody there (still send). */
  quiet(): boolean;
  /** The ride ('none', 'bike', 'board'). */
  ride(): string;
  /** lane/travel (travel.friendsAir): how you are off the ground, or null; and it says that friends who are, are drawn there. Absent = as before. */
  air?: () => { air: AirWay; y: number } | null;
}

/** PROBES ONLY (dev, or an agent run on a loopback host): friends handed in by the rig, drawn as if they were in the party. */
let probeFriends: Remote[] = [];
export function setProbeFriends(list: Remote[]): void { if (devOrAgentHooks()) probeFriends = list; }

export function mountCityTogether(scene: Scene, parent: TransformNode, o: TogetherViewOpts): TogetherView {
  const phone = o.tier === 'mobile';
  const geo = figureGeometry();
  let crafts: CraftView | null = null;
  let mesh: Mesh | null = null, mat: StandardMaterial | null = null;
  let pos = new Float32Array(0), nrm = new Float32Array(0), col = new Float32Array(0);
  let shown: Shown[] = [], drawnN = 0, sent = 0, chipSec = 0, last = { x: o.player.pos.x, z: o.player.pos.z }, wasInRoom = false;
  const smooth = new Map<string, Shown>();

  const ensureMesh = (): Mesh => {
    if (mesh) return mesh;
    const n = MAX_FIGURES, V = geo.pos.length / 3;
    pos = new Float32Array(n * V * 3); nrm = new Float32Array(n * V * 3); col = new Float32Array(n * V * 4).fill(1);
    const idx: number[] = [];
    for (let f = 0; f < n; f++) for (const i of geo.idx) idx.push(i + f * V);
    const vd = new VertexData();
    vd.positions = pos; vd.normals = nrm; vd.colors = col; vd.indices = idx;
    const m = new Mesh('city_friends', scene);
    vd.applyToMesh(m, true);
    m.parent = parent; m.isPickable = false; m.doNotSyncBoundingInfo = false;
    mat = new StandardMaterial('city_friends_mat', scene);
    mat.specularColor = new Color3(0.04, 0.04, 0.04);
    m.material = mat;
    m.setEnabled(false);
    mesh = m;
    return m;
  };

  const paint = (slot: number, look: CityLook | undefined): void => {
    const V = geo.pos.length / 3, L = { ...DEFAULT_LOOK, ...(look ?? {}) };
    const cols = FIGURE.map((p) => Color3.FromHexString(L[p.c]!).toLinearSpace());
    for (let v = 0; v < V; v++) {
      const c = cols[geo.part[v]], i = (slot * V + v) * 4;
      col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; col[i + 3] = 1;
    }
  };

  const pose = (slot: number, s: Shown): void => {
    const V = geo.pos.length / 3, y = s.air ? s.y + SEAT_UP[s.air] : o.groundY(s.x, s.z);
    const cl = Math.cos(s.lie), sl = Math.sin(s.lie), cb = Math.cos(s.bank), sb = Math.sin(s.bank);
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    for (let v = 0; v < V; v++) {
      const k = geo.part[v], part = FIGURE[k];
      let lx = geo.pos[v * 3], ly = geo.pos[v * 3 + 1], lz = geo.pos[v * 3 + 2];
      let nx = geo.nrm[v * 3], ny = geo.nrm[v * 3 + 1], nz = geo.nrm[v * 3 + 2];
      const a = s.air ? airSwing(s.air, part.swing) : swingOf(s.act, s.phase, part.swing);
      if (a) {
        const py = part.swing === 'legL' || part.swing === 'legR' ? HIP_Y : SHOULDER_Y;
        const ca = Math.cos(a), sa = Math.sin(a), dy = ly - py;
        ly = py + dy * ca - lz * sa; lz = dy * sa + lz * ca;
        const ny2 = ny * ca - nz * sa; nz = ny * sa + nz * ca; ny = ny2;
      }
      if (s.lie || s.bank) {   // lying along the flight and banked, about the hips
        const dy = ly - HIP_Y, py = dy * cl - lz * sl; lz = dy * sl + lz * cl;
        const ny1 = ny * cl - nz * sl; nz = ny * sl + nz * cl;
        const qx = lx * cb + py * sb; ly = HIP_Y + py * cb - lx * sb; lx = qx;
        const nqx = nx * cb + ny1 * sb; ny = ny1 * cb - nx * sb; nx = nqx;
      }
      // facing: local +z turns to (sin yaw, cos yaw), the city's yaw rule
      const i = (slot * V + v) * 3;
      pos[i] = s.x + lx * cy + lz * sy; pos[i + 1] = y + ly; pos[i + 2] = s.z - lx * sy + lz * cy;
      nrm[i] = nx * cy + nz * sy; nrm[i + 1] = ny; nrm[i + 2] = -nx * sy + nz * cy;
    }
  };

  const chips = (): void => {
    const cam = scene.activeCamera, eng = scene.getEngine();
    if (!cam || !shown.length) { togetherUi.set([]); return; }
    const w = eng.getRenderWidth(), h = eng.getRenderHeight();
    const css = (eng.getRenderingCanvas()?.clientWidth ?? w) / Math.max(1, w);
    const vp = cam.viewport.toGlobal(w, h), tm = scene.getTransformMatrix();
    const out: Chip[] = [];
    for (const s of shown) {
      const p = Vector3.Project(new Vector3(s.x, (s.air ? s.y : o.groundY(s.x, s.z)) + 2.05, s.z), Matrix.Identity(), tm, vp);
      if (p.z < 0 || p.z > 1 || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
      out.push({ peer: s.peer, name: s.name, x: Math.round(p.x * css), y: Math.round(p.y * css) });
    }
    togetherUi.set(out);
  };

  /** Where a friend says they are, off the ground; on it (or with the switch off) nothing. */
  const airAt = (r: Remote): { air?: AirWay; y: number } => (o.air && r.air ? { air: r.air, y: Math.max(r.y ?? 0, o.groundY(r.x, r.z)) } : { air: undefined, y: 0 });
  const hide = (): void => { if (mesh) mesh.setEnabled(false); crafts?.hide(); shown = []; drawnN = 0; setCityPeopleReserve(0); togetherUi.set([]); };

  return {
    frame(dt) {
      const t = cityTogether();
      const p = o.player.pos;
      if (o.inRoom()) { if (!wasInRoom) { wasInRoom = true; t?.leaveCity(); hide(); } last = { x: p.x, z: p.z }; return; }
      wasInRoom = false;
      // this page's place (Together keeps the pace: 10 a second while it changes, one a second at rest)
      const speed = dt > 0 ? Math.hypot(p.x - last.x, p.z - last.z) / dt : 0;
      last = { x: p.x, z: p.z };
      if (t) {
        const ps = partyClient().getState();
        const look = lookToSend(cachedIdentity(), ps.rights.text);
        const up = o.air?.() ?? null;   // a server from before heights keeps `act`: a run
        if (t.publish({ x: p.x, z: p.z, yaw: o.player.facingYaw, act: up ? 'run' : actOf(speed, o.ride()), ...(up ?? {}) }, look)) sent++;
      }
      const remotes = [...(t?.list() ?? []), ...(devOrAgentHooks() ? probeFriends : [])];
      const want = o.quiet() ? [] : friendsDrawn(remotes, p.x, p.z, phone);
      setCityPeopleReserve(phone ? want.length : 0);   // each friend drawn on a phone takes one of city-c8's six
      if (!want.length) { if (shown.length) hide(); return; }
      const m = ensureMesh();
      const k = 1 - Math.exp(-dt * 10);
      const next: Shown[] = [];
      let repaint = want.length !== shown.length;
      want.forEach((r, slot) => {
        const prev = smooth.get(r.peer);
        const lookKey = JSON.stringify(r.look ?? {});
        let s: Shown;
        if (!prev || Math.hypot(prev.x - r.x, prev.z - r.z) > 25) s = { ...airAt(r), lie: 0, bank: 0, peer: r.peer, name: r.name, x: r.x, z: r.z, yaw: r.yaw, act: r.act, phase: 0, look: lookKey };
        else {
          const nx = prev.x + (r.x - prev.x) * k, nz = prev.z + (r.z - prev.z) * k;
          let dy = r.yaw - prev.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          const a = airAt(r), mps = dt > 0 ? Math.hypot(nx - prev.x, nz - prev.z) / dt : 0, e = 1 - Math.exp(-dt * 5);
          s = { ...prev, air: a.air, y: a.air && prev.air ? prev.y + (a.y - prev.y) * k : a.y, lie: a.air ? prev.lie + (lieOf(a.air, mps) - prev.lie) * e : 0, bank: a.air && dt > 0 ? prev.bank + (bankOf((dy * k) / dt) - prev.bank) * e : 0, name: r.name, x: nx, z: nz, yaw: prev.yaw + dy * k, act: r.act, phase: prev.phase + Math.hypot(nx - prev.x, nz - prev.z) * 2.6, look: lookKey };
        }
        if (shown[slot]?.peer !== s.peer || shown[slot]?.look !== lookKey) { repaint = true; }
        smooth.set(r.peer, s);
        if (repaint) paint(slot, r.look);
        pose(slot, s);
        next.push(s);
      });
      for (const key of [...smooth.keys()]) if (!want.some((r) => r.peer === key)) smooth.delete(key);
      if (want.length !== drawnN) {
        const V = geo.pos.length / 3, idx: number[] = [];
        for (let f = 0; f < want.length; f++) for (const i of geo.idx) idx.push(i + f * V);
        m.setIndices(idx);
        drawnN = want.length;
      }
      // the figures not drawn sit on the first one (no stray bounds)
      const V3 = (geo.pos.length / 3) * 3;
      for (let f = want.length; f < MAX_FIGURES; f++) pos.copyWithin(f * V3, 0, V3);
      m.updateVerticesData(VertexBuffer.PositionKind, pos);
      m.updateVerticesData(VertexBuffer.NormalKind, nrm);
      if (repaint) m.updateVerticesData(VertexBuffer.ColorKind, col);
      m.refreshBoundingInfo();
      m.setEnabled(true);
      shown = next;
      const carried = next.filter((q): q is Shown & Carried => q.air === 'plane' || q.air === 'partner');
      if (carried.length || crafts) (crafts ??= mountCrafts(scene, parent, mat!)).draw(carried);
      chipSec += dt;
      if (chipSec >= CHIP_EVERY_S) { chipSec = 0; chips(); }
    },
    stats: () => ({ friends: (cityTogether()?.list().length ?? 0) + probeFriends.length, drawn: drawnN, tris: drawnN * TRIS_PER_FIGURE, reserve: drawnN && phone ? drawnN : 0, sent }),
    dispose() {
      cityTogether()?.leaveCity();
      hide();
      mesh?.dispose(); crafts?.dispose(); mat?.dispose(); mesh = null; crafts = null; mat = null;
      smooth.clear();
    },
  };
}
