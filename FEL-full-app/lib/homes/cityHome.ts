/**
 * HOMES: your home, living in the city (lane/homes-cities). One controller, mounted by CityMode while `homes.on` is 1:
 *   the yard     drawn from the street while you are near, solid under your feet, its things walked up to;
 *   the inside   the city's own room controller (interior/cityRooms) opens it, with this home's floor, walls and things;
 *   the tool     build mode: its own camera over the marker, and one tool (tool.ts) behind a finger, a pad and a keyboard;
 *   the save     every change, on the device (save.ts).
 * Nothing here is loaded, drawn or asked for with the switch at 0.
 */
import { Color3, Matrix, Mesh, MeshBuilder, StandardMaterial, Vector3, type Camera, type InstancedMesh, type Scene, type TransformNode } from '@babylonjs/core';
import type { FelInput } from '../babylon/core/InputBus';
import type { Spot } from '@/lib/adventure/venice/layout';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { readDeviceStory } from '@/lib/worldLife/worlds';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { LEVEL_H, buildName, cloneBuild, edgePoint, floorCells, frontDoor, insideAt, levelOf, type BuildDoc, type Level } from './doc';
import { SHELVES, THINGS, THING_KINDS, type ThingDef, type ThingUse } from './catalog';
import { itemBox, turnXZ } from './plan';
import { WALK, mountWalkIn, type WalkIn } from './walkIn';
import { buildThing } from './build';
import { HOME_ID, USES, useSpotId, usedItemOf } from './uses';
import type { HubRider } from '@/lib/babylon/modes/VeniceHubMode';
import { CITY_PLOT, type HomeWorldHook, type Plot } from './plot';
import { gazeOf, homeSkin, homeView, heldView, loadHomeKit, markerView, type HeldView, type HomeSkin, type HomeView, type MarkerView } from './view';
import { SWITCHED, hasSeat, liveLabel, nameOf, seatAt } from './live';
import { mountSitter, type SeatPlace } from './sit';
import { SEAT_CAM, frameAll, seatView, seatedPoints } from './seatCam';
import { segmentHitsBlock } from '@/lib/babylon/adventure/world/pieces';
import { PAINTS } from './lists';
import { nextStorey, storeys } from './upstairs';
import { loadHome, storeHome, type HomeSave } from './save';
import { homeTemplate } from './templates';
import { homesNight } from './knobs';
import { dayPartOf } from '@/lib/adventure/city/cityLifePeople';
import { BuildTool, type Place } from './tool';
import { homeUi, type HomeAsk, type HomeUiState } from './ui';
import { trophiesOf, type Trophy } from './trophies';
import { HOOP_CAM, RIM_Y, SHOT, ballAt, barAt, hoopCam, shotEnd, type ShotEnd } from './hoopShot';
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import type { Kit } from './kitFile';

/** The yard is drawn within this many metres of the plot's middle, and put away past the second (hysteresis). [TUNE] */
export const HOME_SHOW_M = { phone: [120, 140], desktop: [230, 260] } as const;
/** The kit is loaded within this many metres: before the yard is drawn, after Venice is behind you. [TUNE] */
export const HOME_LOAD_M = 300;
/** How near a thing you must stand to use it (m from its box). [TUNE] */
export const USE_REACH = 1.15;
/** The same for a seat or a lamp: a home is full of them, so you stand right at one. [TUNE] */
export const LIVE_REACH = 0.7;
/** This much nearer (m) and the thing beside it takes over the card. [TUNE] */
export const NEXT_BY = 0.25;
/** Build mode's camera: how far back, how steep (rad). [TUNE] */
export const BUILD_CAM = { in: { dist: 10.5, pitch: 0.92 }, yard: { dist: 16, pitch: 0.86 }, near: 0.45, far: 2.2 } as const;
/** You shoot from anywhere in this circle in front of the ring (m). [TUNE] */
export const HOOP_SPOT = { out: 4.9, r: 2.5 } as const;
const HOME_DOOR_R = 1.5;

interface PlayerLike { pos: { x: number; y: number; z: number }; facingYaw: number; warp?: { x: number; y: number; z: number } | null }
export interface CityHomeOpts {
  scene: Scene; parent: TransformNode; tier: string; player: PlayerLike; world: HomeWorldHook; build: boolean;
  /** In another room of the city (interior/cityRooms): nothing here is asked for. */
  away(): boolean;
  /** The player's body, put away while you build (it would stand in the furniture). */
  body?: TransformNode;
  /** The player's body as a seat may carry it (sit.ts). */
  rider?: HubRider;
  /** Put the play camera back behind the player. */
  recam(): void;
  /** Where it stands and what it is kept under (absent: your plot in Stormside, your first home). */
  plot?: Plot; store?: { key: string; first(): BuildDoc };
}
export interface CityHome {
  /** On your own floor. */
  indoors(): boolean;
  /** Where to save you while you are: outside your door. */
  savePos(): { x: number; z: number; yaw: number } | null;
  frame(dt: number): void;
  /** True: the build tool took it (the player stands still). */
  input(e: FelInput): boolean;
  spots(): Spot[];
  spot(x: number, z: number, dt: number): Spot | null;
  setOn(on: boolean): void;
  stats(): { ready: boolean; yard: boolean; tris: number; building: Place | null; items: number };
  dispose(): void;
}

const spotOf = (id: string, label: string, at: [number, number], radius: number): Spot => ({ id, label, district: 'stormside', at, radius, modes: [], route: '', kind: 'plaza' });

export function mountCityHome(o: CityHomeOpts): CityHome {
  const phone = o.tier === 'mobile', save: HomeSave = o.store ? loadHome(undefined, o.store.key, o.store.first) : loadHome();
  const { site: PLOT, rect: PLOT_RECT, homeDoorSpot, homeFloor, sightPieces, storeyPieces, toPlot, toWorld } = o.plot ?? CITY_PLOT, Y = PLOT.y;   // Y: its floor over the world's zero
  let kit: Kit | null = null, out: HomeSkin | null = null, inn: HomeSkin | null = null, yard: HomeView | null = null, house: HomeView | null = null, walk: WalkIn | null = null, held: HeldView | null = null, marker: MarkerView | null = null;
  let tool: BuildTool | null = null, on = true, shown = false, dead = false, kept = true, trophies: Trophy[] = [], heldKey = '', dirty = true, dirtyIn = true;
  let retry = 0, yaw = 0, dist = 1, camX = 0, camZ = 0, grabbed = false, storeIn = 0;
  const pad = { lx: 0, ly: 0, rx: 0 };
  /** A party member's home, while you visit it (homes.visits): it stands here instead of yours, and nothing you do there is kept. */
  let guest: BuildDoc | null = null;
  const home = (): BuildDoc => tool?.doc ?? guest ?? save.home;
  /** You are on your own floor: the room stands inside its own walls (walkIn.ts), so inside and yard are one place. */
  const isIn = (): boolean => !!walk?.indoors;
  const place2world = (_p: Place, x: number, z: number): [number, number] => toWorld(x, z);
  const world2place = (_p: Place, x: number, z: number): [number, number] => toPlot(x, z);

  /** What you used this visit, and the seat you are on. */
  const used = new Set<string>(), sitter = mountSitter(o.scene, o.rider);

  // ── what stands in the way ──
  /** The floor you are on (upstairs.ts): what is solid, what is drawn and what you can use are that floor's. */
  let storey = 0, cellsNow = floorCells(save.home), cellsOf = save.home;
  const solidNow = (): void => { const d = home(), q = storeyPieces(d, storey); o.world.set(q.feet, homeFloor(d, storey), q.sight); };
  const climb = (): void => {
    const d = home(), p = o.player.pos, [x, z] = toPlot(p.x, p.z); if (d !== cellsOf) { cellsOf = d; cellsNow = floorCells(d); }
    const n = Math.hypot(p.x - PLOT.x, p.z - PLOT.z) > 40 ? 0 : nextStorey(d, cellsNow, storey, x, p.y - Y, z);
    if (n !== storey) { storey = n; solidNow(); }
  };
  solidNow();

  // ── drawing ──
  const findTrophies = (): void => { trophies = guest ? [] : trophiesOf({ flags: readDeviceStory()?.flags ?? null, mastery: homeUi.mastery }); };
  findTrophies();
  let lastMastery = homeUi.mastery;
  /** The evening's light in the windows (homes.night), by the clock the city's people keep. */
  const hour = (): number => homesNight(dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date()));
  let night = hour(), nightIn = 0;
  const look = () => ({ trophies, night, live: used, skip: tool ? tool.hidden : undefined });
  const drawYard = (): void => { if (!yard || !house || !shown) return; const l = look(), d = home(); yard.draw(d, { mode: 'yard', part: 'rest', ...l }); if (walk) walk.draw(d, l); if (!walk?.ready) house.draw(d, { mode: 'yard', part: 'shell', ...l }); dirty = dirtyIn = false; };
  const drawRoom = (): void => { walk?.draw(home(), look(), 'room'); dirtyIn = false; };
  /** Near your door the house is walkIn's (its shell can melt, its door can open); from the street it is one plain set of meshes. */
  const doorM = (): number => { const p = o.player.pos; return Math.hypot(p.x - door.step[0], p.z - door.step[1]); };
  const nearDoor = (): void => {
    const far = doorM();
    if (walk && !shown || (walk && !walk.indoors && !tool && far > WALK.drop)) { walk.dispose(); walk = null; }
    else if (!walk && shown && kit && out && far < WALK.ready) { findTrophies(); walk = mountWalkIn({ scene: o.scene, parent: o.parent, kit, phone, out, inn: () => (inn ??= homeSkin(o.scene, phone, true)), stand: PLOT, name: 'home', doc: home(), look: look(), onReady: (v) => { if (!dead) { house?.root.setEnabled(!v); if (!v) dirty = true; } } }); }
  };
  /** The kit is asked for the first time you come near (a walk in Venice never pays for it). */
  let asked = false;
  const load = (): void => { asked = true; void loadHomeKit(phone).then((k) => {
    if (dead || o.scene.isDisposed) return;
    kit = k; out = homeSkin(o.scene, phone, false);
    yard = homeView(o.scene, k, out, phone, 'home'); house = homeView(o.scene, k, out, phone, 'home_house');
    for (const v of [yard, house]) { v.root.parent = o.parent; v.root.position.set(PLOT.x, Y, PLOT.z); v.root.rotation.y = (PLOT.t * Math.PI) / 2; v.root.computeWorldMatrix(true); v.root.setEnabled(false); }
    publish();
  }).catch((e) => { asked = false; retry = 5; console.warn('[HOMES] the kit did not load', e); }); };

  // ── the door ──
  let door = homeDoorSpot(save.home);
  const setDoor = (): void => { door = homeDoorSpot(home()); };

  const inYard = (): boolean => { const p = o.player.pos, m = 3; return p.x > PLOT_RECT.minX - m && p.x < PLOT_RECT.maxX + m && p.z > PLOT_RECT.minZ - m && p.z < PLOT_RECT.maxZ + m; };

  // ── walk-ups ──
  let near: Spot | null = null, dwell = 0, useHere: ThingUse | null = null;
  const list = (): Spot[] => {
    const d = home(), inside = isIn(), cells = floorCells(d), out: Spot[] = [];
    for (const i of d.items) {
      const def: ThingDef = THINGS[i.k];
      if (!def.use || insideAt(d, cells, i.at[0], i.at[2], 0) !== inside || (inside && levelOf(i.at[1]) !== storey)) continue;
      if (def.use === 'hoop') { const [ox, oz] = turnXZ(0, HOOP_SPOT.out, i.t); out.push(spotOf(useSpotId(i.id), USES.hoop.title, toWorld(i.at[0] + ox, i.at[2] + oz), HOOP_SPOT.r)); continue; }   // anywhere you would shoot from
      const b = itemBox(i, true), at = toWorld((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2);
      out.push(spotOf(useSpotId(i.id), def.use === 'seat' || def.use === 'lamp' ? nameOf(i.k) : USES[def.use].title, at, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + (SWITCHED.has(i.k) || hasSeat(i.k) ? LIVE_REACH : USE_REACH)));
    }
    return out;
  };

  const walkUp = (x: number, z: number, dt: number): Spot | null => {
    const within = (s: Spot, g: number) => Math.hypot(x - s.at[0], z - s.at[1]) <= s.radius + g;
    if (!isIn() && Math.hypot(x - PLOT.x, z - PLOT.z) > 30) { near = null; dwell = 0; return null; }
    const all = list(), edge = (q: Spot) => Math.hypot(x - q.at[0], z - q.at[1]) - q.radius;
    const s = all.filter((q) => within(q, 0)).sort((a, b) => edge(a) - edge(b))[0];
    // what you stand at holds, until you leave it or stand clearly nearer to the thing beside it (a stove and a fridge touch)
    if (near) { const h = all.find((q) => q.id === near!.id); if (h && within(h, WALKUP_HOLD * 0.5) && (sitter.seated() || !s || s.id === h.id || edge(s) > edge(h) - NEXT_BY)) { dwell = 0; return (near = h); } if (!h || !within(h, WALKUP_HOLD * 0.5)) near = null; }
    if (!s) { dwell = 0; return null; }
    dwell += dt;
    if (dwell >= WALKUP_DWELL) { near = s; dwell = 0; }
    return near;
  };

  // ── the tool ──
  const inputs: Array<() => void> = [];
  const shelfOrder = SHELVES.filter((s) => s.id !== 'shops').flatMap((s) => THING_KINDS.filter((k) => THINGS[k].shelf === s.id && !THINGS[k].fixed));
  const nextThing = (by: number): void => {
    if (!tool) return;
    const ok = shelfOrder.filter((k) => { const w = (THINGS[k] as ThingDef).where; return !w || (w === 'in') === (tool!.place === 'in'); }), i = tool.held && tool.fresh ? ok.indexOf(tool.held.k) : by > 0 ? -1 : 0;
    tool.hold(ok[(i + by + ok.length) % ok.length]);
  };
  const open = (p: Place): void => {
    if (tool || guest || !o.build || !yard || !walk && p === 'in' || (p === 'in') !== isIn()) return;
    sitter.up(); used.clear(); tool = new BuildTool(save.home, p, p === 'in' ? (storey as Level) : 0);
    o.body?.setEnabled(false);
    const [x, z] = world2place(p, o.player.pos.x, o.player.pos.z);
    tool.aim(p === 'in' ? x : Math.max(-10, Math.min(10, x)), p === 'in' ? z - 3 : Math.max(-8, Math.min(10, z)));
    camX = tool.aimX; camZ = tool.aimZ; dist = 1;
    yaw = Math.PI + (PLOT.t * Math.PI) / 2;   // look at the back wall, or at the house from its street
    const skin = p === 'in' ? (inn ??= homeSkin(o.scene, phone, true)) : out, root = yard.root;
    if (skin) { held = heldView(o.scene, skin, root); marker = markerView(o.scene, root); }
    heldKey = '';
  };
  const commit = (): void => { storeIn = 0; if (tool) { save.home = tool.doc; save.rev++; } kept = o.store ? storeHome(save, undefined, o.store.key) : storeHome(save); };
  function close(): void {
    if (!tool) return;
    tool.drop(); save.home = tool.doc; commit(); o.body?.setEnabled(true);
    held?.dispose(); marker?.dispose(); held = null; marker = null; tool = null; pad.lx = pad.ly = pad.rx = 0;
    settle(); o.recam();
  }
  /** The home just changed as a whole: draw it, stand its walls, and never leave you inside something. */
  function settle(): void {
    dirty = dirtyIn = true; setDoor(); solidNow();
    // never left standing inside something you just put down
    const p = o.player.pos, stuck = (storey > 0 && storey < 4 && storeys(home()) <= storey) || (o.plot ?? CITY_PLOT).shutIn(home(), storey, p.x, p.z, p.y);
    if (stuck) storey = 0;
    if (stuck) o.player.warp = { x: door.back[0], y: Y, z: door.back[1] };
  }
  /** A point of the picture (0..1) on the floor, in the plot's metres. */
  const groundAt = (sx: number, sy: number): { x: number; z: number; id: string | null } | null => {
    const cam = o.scene.activeCamera, e = o.scene.getEngine();
    if (!cam || !tool) return null;
    const w = e.getRenderWidth(), h = e.getRenderHeight(), ray = o.scene.createPickingRay(sx * w, sy * h, Matrix.Identity(), cam as Camera), y = Y + tool.level * LEVEL_H;
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const k = (y - ray.origin.y) / ray.direction.y, [x, z] = world2place(tool.place, ray.origin.x + ray.direction.x * k, ray.origin.z + ray.direction.z * k);
    // the thing the finger is on: the first box the line of sight meets, walking down it
    let id: string | null = null;
    for (let i = 60; i >= 0 && !id; i--) { const q = (y + (i / 60) * 2.4 - ray.origin.y) / ray.direction.y, [a, b] = world2place(tool.place, ray.origin.x + ray.direction.x * q, ray.origin.z + ray.direction.z * q), t = tool.thingAt(a, b); if (t && (i / 60) * 2.4 <= Math.max(0.15, THINGS[t.k].h) + 0.05) id = t.id; }
    return k > 0 ? { x, z, id } : null;
  };
  const run = (a: HomeAsk): void => {
    if (a.do === 'open') { open(a.place); return; }
    if (a.do === 'shoot') { shoot(); return; }
    if (a.do === 'use') { use(); return; }
    if (a.do === 'visit') {   // whoever is inside comes out to the path first: the walls round them are about to be other walls
      if (tool) close();
      const inside = isIn(); sitter.up(); used.clear(); guest = a.doc ? cloneBuild(a.doc) : null; findTrophies(); settle(); if (inside) { storey = 0; solidNow(); o.player.warp = { x: door.back[0], y: Y, z: door.back[1] }; } return;
    }
    if (a.do === 'bring' && !tool && !guest) {   // from the card at the door
      if (isIn()) return;
      if (save.rev > 0) save.spare = cloneBuild(save.home);
      save.home = cloneBuild(a.doc); commit(); settle(); return;
    }
    if (!tool) return;
    const t = tool, was = t.doc;
    switch (a.do) {
      case 'close': close(); return;
      case 'hold': t.hold(a.k); break;
      case 'brush': t.useBrush(a.b); break;
      case 'press': t.press(); break;
      case 'turn': t.turn(); break;
      case 'paint': t.paint(a.col); break;
      case 'take': t.take(); break;
      case 'lift': if (t.chosen) t.lift(t.chosen); break;
      case 'drop': t.drop(); t.useBrush(null); break;
      case 'undo': t.undo(); break;
      case 'redo': t.redo(); break;
      case 'edit': t.apply(a.e); break;
      case 'wall': t.chooseWall(); break;
      case 'floor': if (t.place === 'in' && t.goTo(a.to)) { t.aim(t.aimX, t.aimZ); dirtyIn = true; } break;
      case 'template': { const n = homeTemplate(a.id).make(); save.spare = cloneBuild(t.doc); t.apply({ do: 'all', doc: n }); t.aim(t.aimX, t.aimZ); break; }
      case 'bring': save.spare = cloneBuild(t.doc); t.apply({ do: 'all', doc: cloneBuild(a.doc) }); t.aim(t.aimX, t.aimZ); break;
      case 'spare': if (save.spare) { const s = save.spare; save.spare = cloneBuild(t.doc); t.apply({ do: 'all', doc: s }); } break;
      case 'down': { grabbed = false; if (!t.held && !t.brush && t.chosen) { const g = groundAt(a.x, a.y); if (g?.id && g.id === t.chosen) { t.lift(g.id); grabbed = true; } } break; }
      case 'drag': {   // the finger moves what you hold; with an empty hand it moves the ground
        const base = BUILD_CAM[t.place], m = 2 * base.dist * dist * Math.tan((o.scene.activeCamera?.fov ?? 0.9) / 2), s = t.held ? 1 : -1, c = Math.cos(yaw), q = Math.sin(yaw);
        const across = a.dx * m * s, away = (-a.dy * m * s) / Math.sin(base.pitch), wx = c * across + q * away, wz = -q * across + c * away, [ox, oz] = world2place(t.place, ...place2world(t.place, t.aimX, t.aimZ).map((v, i) => v + (i ? wz : wx)) as [number, number]);
        t.aim(ox, oz); break;
      }
      case 'up': if (grabbed && t.held && t.mark().ok) t.press(); grabbed = false; break;
      case 'tap': { const g = groundAt(a.x, a.y); if (!g) break; if (t.held) t.aim(g.x, g.z); else if (t.brush) { t.aim(g.x, g.z); t.press(); } else { if (g.id) { const i = t.doc.items.find((q) => q.id === g.id)!; t.aim(i.at[0], i.at[2]); t.choose(g.id); } else { t.aim(g.x, g.z); t.choose(null); } } break; }
      case 'spin': yaw += a.by; break;
      case 'zoom': dist = Math.min(BUILD_CAM.far, Math.max(BUILD_CAM.near, dist * a.by)); break;
    }
    if (t.doc !== was) { dirty = dirtyIn = true; storeIn = 0.4; setDoor(); solidNow(); }
    if (a.do === 'hold' || a.do === 'lift' || a.do === 'drop' || a.do === 'press' || a.do === 'take' || a.do === 'up' || a.do === 'down' || a.do === 'undo' || a.do === 'redo' || a.do === 'brush') { if (t.place === 'in') dirtyIn = true; else dirty = true; }
  };

  function publish(): void {
    const t = tool, d = home(), m = t?.mark(), c = t?.chosen ?? null, it = c ? d.items.find((i) => i.id === c) : undefined, pt = c && !it ? d.parts.find((p) => p.id === c) : undefined;
    const s: HomeUiState = {
      ready: !!kit, building: t?.place ?? null, visiting: !!guest, level: t?.level ?? 0, floors: storeys(d), held: t?.held ? { k: t.held.k, col: t.held.col, fresh: t.fresh } : null,
      chosen: it ? { id: it.id, k: it.k, thing: true, col: it.col, m: 0 } : pt ? { id: pt.id, k: pt.p, thing: false, col: pt.col, m: pt.m } : null,
      brush: t?.brush ?? null, ok: m?.ok ?? true, why: m?.why ?? null, said: t?.said ?? null, used: Math.round((t?.used ?? 0) * 100) / 100, canUndo: !!t?.h.canUndo, canRedo: !!t?.h.canRedo, spare: !!save.spare, kept, name: buildName(d), trophies, useAt: useHere, at: isIn() ? 'in' : shown && inYard() ? 'yard' : null, live: hereLive(), shots: { ...shots, flying: !!fly },
    };
    homeUi.set(s);
  }

  const camera = (dt: number): void => {
    const t = tool!, cam = o.scene.activeCamera as (Camera & { setTarget?(v: Vector3): void }) | null;
    if (!cam?.setTarget) return;
    const k = 1 - Math.exp(-dt * 9), b = BUILD_CAM[t.place], tall = o.scene.getEngine().getAspectRatio(cam) < 1, D = b.dist * dist * (tall ? 1.15 : 1);
    camX += (t.aimX - camX) * k; camZ += (t.aimZ - camZ) * k;
    // the marker sits above the middle on a tall phone: the shelf is under it
    const [wx, wz] = place2world(t.place, camX, camZ), y = Y + t.level * LEVEL_H, back = Math.cos(b.pitch) * D, low = tall ? D * 0.2 : D * 0.09, fx = Math.sin(yaw), fz = Math.cos(yaw);
    cam.position.set(wx - fx * (back + low), y + Math.sin(b.pitch) * D, wz - fz * (back + low)); cam.setTarget(new Vector3(wx - fx * low, y, wz - fz * low));
  };

  // ── the things that answer on the spot ──
  const here = () => { const id = usedItemOf(near?.id); return id ? home().items.find((q) => q.id === id) : undefined; };
  function hereLive(): HomeUiState['live'] { const i = here(); if (!i || !(SWITCHED.has(i.k) || hasSeat(i.k))) return null; return { name: nameOf(i.k), label: liveLabel(i.k, hasSeat(i.k) ? sitter.seated() : used.has(i.id)), seated: hasSeat(i.k) && sitter.seated() }; }
  const use = (): void => {
    const i = here();
    if (!i || tool) return;
    if (hasSeat(i.k)) {
      if (sitter.seated()) { sitter.up(); return; }
      const p: Place = isIn() ? 'in' : 'yard', [px, pz] = world2place(p, o.player.pos.x, o.player.pos.z), s = seatAt(i, px, pz);
      if (s) { const [x, z] = place2world(p, s.x, s.z), at: SeatPlace = { x, y: Y + s.y, z, yaw: ((s.t + PLOT.t) * Math.PI) / 2, pose: s.pose, ...(s.pose === 'lie' ? { cover: PAINTS[i.col]?.hex ?? PAINTS[11].hex } : {}) }; if (sitter.sit(at)) faceSeat(at); }
      return;
    }
    if (!SWITCHED.has(i.k)) return;
    if (!used.delete(i.id)) used.add(i.id);
    SoundKit.play('uiTick', { volume: 0.5, tag: `home.${i.k}` });
    dirtyIn = true; if (!isIn()) dirty = true;
  };

  // ── the camera while you sit or lie: all of you in the picture (seatCam.ts) ──
  type Pose = { pos: Vector3; look: Vector3 };
  const eye2 = { x: 0, y: 0 };   // LOOK, while you are on a seat: it goes round you, and the play camera waits
  let seatAtNow: SeatPlace | null = null, gazeFrom: Pose | null = null, gazeT = 1, turn = 0, steep = 0, gazing = false, lastPose: Pose | null = null;
  const camNow = (): (Camera & { setTarget?(v: Vector3): void; fov: number }) | null => o.scene.activeCamera as never;
  const poseOf = (cam: Camera): Pose => ({ pos: cam.position.clone(), look: cam.position.add(cam.getDirection(Vector3.Forward()).scale(3)) });
  const faceSeat = (at: SeatPlace): void => {
    const cam = camNow(); if (!cam?.setTarget) return;
    const aspect = o.scene.getEngine().getAspectRatio(cam), pts = seatedPoints(at), solid = sightPieces(home(), (storey < 4 ? storey : 0) as Level).filter((p) => !(at.x > p.minX && at.x < p.maxX && at.z > p.minZ && at.z < p.maxZ));   // all but the seat itself
    const v = seatView(at.pose, at.yaw, aspect < 1, (yaw, pitch) => { const c = frameAll(pts, yaw, pitch, cam.fov, aspect), eye = { x: c.pos[0], y: c.pos[1], z: c.pos[2] }; let n = 0; for (const [i, p] of pts.entries()) if (solid.some((w) => segmentHitsBlock({ x: p[0], y: p[1], z: p[2] }, eye, w))) n += i < 2 ? 3 : i < 4 ? 0.4 : 1; return n; });   // the head first, then the feet; hands may be behind a table
    gazeFrom = lastPose ?? poseOf(cam); gazeT = 0; seatAtNow = at; turn = v.yaw; steep = v.pitch; gazing = true; eye2.x = eye2.y = 0;
  };
  const gaze = (dt: number): void => {
    const cam = camNow(); if (!gazing || !cam?.setTarget) { lastPose = null; return; }
    const sat = sitter.seated();
    if (!sat && seatAtNow) { seatAtNow = null; gazeFrom = lastPose; gazeT = 0; eye2.x = eye2.y = 0; }
    let to = poseOf(cam);
    if (seatAtNow) { turn += eye2.x * dt * SEAT_CAM.look; steep = Math.max(0.02, Math.min(1.3, steep + eye2.y * dt * SEAT_CAM.look * 0.6)); const c = frameAll(seatedPoints(seatAtNow), turn, steep, cam.fov, o.scene.getEngine().getAspectRatio(cam)); to = { pos: new Vector3(...c.pos), look: new Vector3(...c.look) }; }
    gazeT = Math.min(1, gazeT + dt / SEAT_CAM.ease); const e = gazeT * gazeT * (3 - 2 * gazeT), a = gazeFrom ?? to;
    lastPose = { pos: Vector3.Lerp(a.pos, to.pos, e), look: Vector3.Lerp(a.look, to.look, e) };
    cam.position.copyFrom(lastPose.pos); cam.setTarget(lastPose.look);
    if (!seatAtNow && gazeT >= 1) { gazing = false; lastPose = null; }
  };

  // the record on the platter: one small disc, drawn only while you are in the room and music plays
  let disc: Mesh | null = null, discMat: StandardMaterial | null = null;
  const spin = (dt: number, inside: boolean): void => {
    const i = inside && homeUi.record && !tool ? home().items.find((q) => q.k === 'music') : undefined;
    if (!i) { disc?.setEnabled(false); return; }
    if (!disc) {
      disc = MeshBuilder.CreateCylinder('venue_props_home_record', { diameter: 0.27, height: 0.008, tessellation: 20 }, o.scene); const label = MeshBuilder.CreateBox('venue_props_home_record_label', { width: 0.09, depth: 0.05, height: 0.01 }, o.scene);
      discMat = new StandardMaterial('home_record_mat', o.scene); discMat.diffuseColor = Color3.FromHexString('#E3B341'); discMat.emissiveColor = Color3.FromHexString('#8A5A18'); discMat.specularColor = Color3.Black(); disc.material = discMat; label.material = discMat; label.parent = disc; label.position.y = 0.004; disc.isPickable = label.isPickable = false;
      const dark = new StandardMaterial('home_record_disc', o.scene); dark.diffuseColor = Color3.FromHexString('#1B1B20'); dark.specularColor = new Color3(0.3, 0.3, 0.3); disc.material = dark;
    }
    const [dx, dz] = turnXZ(-0.04, 0, i.t), [x, z] = toWorld(i.at[0] + dx, i.at[2] + dz);
    disc.setEnabled(true); disc.position.set(x, Y + i.at[1] + 0.742, z); disc.rotation.y += dt * 3.49;   // 33 turns a minute
  };

  // ── the hoop in the yard ──
  const shots: { made: number; taken: number; row: number; last: ShotEnd | null } = { made: 0, taken: 0, row: 0, last: null };
  let fly: { from: [number, number, number]; rim: [number, number, number]; end: ShotEnd; t: number; rang: boolean } | null = null, clock = 0, ball: Mesh | null = null, ballMat: StandardMaterial | null = null;
  const ringOf = (i: { at: readonly number[]; t: 0 | 1 | 2 | 3 }): [number, number] => { const [ox, oz] = turnXZ(0, SHOT.rimAhead, i.t); return toWorld(i.at[0] + ox, i.at[2] + oz); };
  /** Standing at the hoop, the camera steps back so you see the ring you shoot at (the play camera has you in front of it, and the card on top). */
  let still = 0, camIn = 0, wasX = 0, wasZ = 0;
  const watch = (dt: number): void => {
    const p = o.player.pos, moved = Math.hypot(p.x - wasX, p.z - wasZ) > 0.35 * dt; wasX = p.x; wasZ = p.z;
    const i = useHere === 'hoop' && !tool ? home().items.find((q) => q.id === usedItemOf(near?.id)) : undefined, cam = o.scene.activeCamera as (Camera & { setTarget?(v: Vector3): void; getTarget?(): Vector3 }) | null;
    still = i && !moved ? still + dt : 0;
    if (!i || !cam?.setTarget) { camIn = 0; return; }
    camIn += ((still > HOOP_CAM.still || fly ? 1 : 0) - camIn) * (1 - Math.exp(-dt * HOOP_CAM.ease));
    if (camIn < 0.01) return;
    const [rx, rz] = ringOf(i), c = hoopCam([p.x, p.y, p.z], [rx, Y + RIM_Y, rz], o.scene.getEngine().getAspectRatio(cam) < 1), D = Math.hypot(c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]);
    // the play camera wrote its own turn this frame: look from there toward ours
    const from = cam.position.add(cam.getDirection(Vector3.Forward()).scale(D));
    Vector3.LerpToRef(cam.position, new Vector3(...c.pos), camIn, cam.position); cam.setTarget(Vector3.Lerp(from, new Vector3(...c.look), camIn));
  };
  const shoot = (): void => {
    const i = useHere === 'hoop' ? home().items.find((q) => q.id === usedItemOf(near?.id)) : undefined;
    if (!i || fly || tool) return;
    const [rx, rz] = ringOf(i), p = o.player.pos, y = Math.atan2(rx - p.x, rz - p.z);
    o.player.facingYaw = y;
    if (!ball) { ball = MeshBuilder.CreateSphere('venue_props_home_ball', { diameter: 0.24, segments: phone ? 8 : 14 }, o.scene); ballMat = new StandardMaterial('home_ball_mat', o.scene); ballMat.diffuseColor = Color3.FromHexString('#D9692E'); ballMat.emissiveColor = new Color3(0.2, 0.08, 0.03); ballMat.specularColor = Color3.Black(); ball.material = ballMat; ball.isPickable = false; }
    fly = { from: [p.x + Math.sin(y) * 0.3, p.y + 2.05, p.z + Math.cos(y) * 0.3], rim: [rx, Y + RIM_Y, rz], end: shotEnd(barAt(clock)), t: 0, rang: false };
    ball.setEnabled(true); shots.last = null;
  };
  const court = (dt: number): void => {
    if (useHere === 'hoop' && !fly) { clock += dt; homeUi.bar = barAt(clock); }
    if (!fly || !ball) return;
    fly.t += dt;
    if (!fly.rang && fly.t >= SHOT.flight) { fly.rang = true; shots.taken++; shots.last = fly.end; if (fly.end === 'swish') { shots.made++; shots.row++; } else shots.row = 0; SoundKit.play(fly.end === 'swish' ? 'swish' : 'clang', { volume: 0.55, tag: 'home.hoop' }); }
    const at = ballAt(fly.from, fly.rim, fly.end, fly.t);
    if (at) { ball.position.set(at[0], at[1], at[2]); ball.rotation.x -= dt * 9; } else { ball.setEnabled(false); fly = null; clock = 0; }
  };

  // PROBES ONLY (dev, or an agent run on a loopback host)
  const seam = devOrAgentHooks() && typeof window !== 'undefined' ? { ask: (a: HomeAsk) => homeUi.ask(a), ui: () => homeUi.getSnapshot(), doc: () => home(), scene: () => o.scene, warp: (x: number, z: number, y: number) => { o.player.warp = { x, y: Y, z }; o.player.facingYaw = y; o.recam(); }, air: (x: number, y: number, z: number) => { const p = o.player.pos; p.x = x; p.y = y; p.z = z; const a = o.player as { grounded?: boolean; state?: string }; a.grounded = false; a.state = 'air'; }, spots: () => list().map((s) => ({ id: s.id, x: s.at[0], z: s.at[1] })) } : null;
  if (seam) (window as unknown as { __HOME__?: unknown }).__HOME__ = seam;

  return {
    indoors: isIn,
    savePos: () => (isIn() ? { x: door.back[0], z: door.back[1], yaw: Math.atan2(door.back[0] - door.face[0], door.back[1] - door.face[1]) } : null),
    frame(dt) {
      for (const f of inputs.splice(0)) f();
      for (const a of homeUi.take()) run(a);
      if (homeUi.mastery !== lastMastery) { lastMastery = homeUi.mastery; findTrophies(); dirtyIn = true; }
      const p = o.player.pos, inside = isIn(), [show, hide] = HOME_SHOW_M[phone ? 'phone' : 'desktop'], far = Math.hypot(p.x - PLOT.x, p.z - PLOT.z), want = on && !o.away() && far < (shown ? hide : show);
      retry -= dt;
      if (!asked && retry <= 0 && on && (far < HOME_LOAD_M || inside)) load();
      if (yard && want !== shown) { shown = want; yard.root.setEnabled(want); house?.root.setEnabled(want && !walk?.ready); if (want) dirty = true; }
      if ((nightIn += dt) > 30) { nightIn = 0; const n = hour(); if (n !== night) { night = n; dirty = dirtyIn = true; } }
      climb(); nearDoor();
      if (walk) { const c = o.scene.activeCamera?.globalPosition, own = tool?.place === 'yard' || !c; walk.frame(dt, p.x, p.z, own ? p.x : c!.x, own ? p.z : c!.z, tool?.place === 'in' ? tool.level : storey); }   // building outside, the camera hangs over the roof: the house stays whole
      if (tool) {
        const t = tool;
        if ((t.place === 'in') !== inside) { close(); }
        else {
          if (pad.lx || pad.ly || pad.rx) {   // the pad and the arrows: the marker goes where the stick points, at a walking pace
            yaw += pad.rx * dt * 1.9; const v = (t.held ? 4.2 : 6.5) * dt, c = Math.cos(yaw), s = Math.sin(yaw), wx = (c * pad.lx - s * pad.ly) * v, wz = (-s * pad.lx - c * pad.ly) * v, w = place2world(t.place, t.aimX, t.aimZ);
            t.aim(...world2place(t.place, w[0] + wx, w[1] + wz));
          }
          if (storeIn > 0 && (storeIn -= dt) <= 0) commit();
        }
      }
      court(dt); watch(dt); sitter.frame(dt, p); gaze(dt); spin(dt, inside);
      if (dirty && shown) drawYard();
      if (dirtyIn && walk) drawRoom();
      if (tool && held && marker && kit) {
        const h = tool.held, key = h ? `${h.k}.${h.col}.${h.t}` : '';
        if (key !== heldKey) { heldKey = key; if (h) held.draw(buildThing(kit, h, tool.doc.trim, trophies)); else held.clear(); }
        if (h) held.root.position.set(h.at[0], h.at[1] + 0.05, h.at[2]);
        marker.set(tool.mark());
        camera(dt);
      }
      const cam = o.scene.activeCamera, lens = cam?.position; if (phone && cam && lens && shown) { const g = gazeOf(cam); yard?.look(lens.x, lens.y, lens.z, g); if (walk?.ready) walk.look(lens.x, lens.y, lens.z, g); else house?.look(lens.x, lens.y, lens.z, g); }   // last: the build tool's camera too
      publish();
    },
    input(e) {
      if (!tool) {
        if (e.t === 'stick' && e.side === 'R' && sitter.seated()) { eye2.x = Math.abs(e.x) > 0.12 ? e.x : 0; eye2.y = Math.abs(e.y) > 0.12 ? e.y : 0; return true; }
        return false;
      }
      if (e.t === 'stick') { if (e.side === 'L') { pad.lx = e.x; pad.ly = e.y; } else pad.rx = Math.abs(e.x) > 0.2 ? e.x : 0; return true; }
      if (e.t === 'dpad') { if (e.pressed && e.src !== 'key') inputs.push(() => { if (e.dir === 'left') nextThing(-1); else if (e.dir === 'right') nextThing(1); else if (e.dir === 'up') run({ do: 'redo' }); else run({ do: 'undo' }); dirty = dirtyIn = true; }); return true; }
      if (e.t !== 'button' || !e.pressed) return true;
      const a: HomeAsk | null = e.btn === 'A' ? { do: 'press' } : e.btn === 'R1' || e.btn === 'L1' ? { do: 'turn' } : e.btn === 'X' ? { do: 'lift' } : e.btn === 'Y' ? { do: 'paint', col: ((tool.held?.col ?? tool.doc.items.find((i) => i.id === tool!.chosen)?.col ?? -1) + 1) % 24 } : e.btn === 'B' ? (tool.held || tool.brush ? { do: 'drop' } : tool.chosen ? { do: 'take' } : { do: 'close' }) : e.btn === 'SELECT' ? { do: 'undo' } : null;
      if (a && e.src !== 'space') inputs.push(() => run(a));
      return true;
    },
    spots: () => [spotOf(HOME_ID, `Your Place: ${buildName(home())}`, door.ring, HOME_DOOR_R), ...list()],
    spot(x, z, dt) {
      const s = tool ? null : walkUp(x, z, dt), id = usedItemOf(s?.id), use = id ? (THINGS[home().items.find((i) => i.id === id)?.k ?? 'rug'] as ThingDef).use ?? null : null;
      if (use !== useHere) { useHere = use; publish(); }
      return s;
    },
    setOn(v) { on = v; },
    stats: () => ({ ready: !!kit, yard: shown, tris: (yard?.tris() ?? 0) + (walk?.tris() ?? house?.tris() ?? 0), indoors: isIn(), building: tool?.place ?? null, items: home().items.length }),
    dispose() {
      dead = true; sitter.dispose();
      if (tool) { save.home = tool.doc; commit(); tool = null; o.body?.setEnabled(true); }
      ball?.dispose(); ballMat?.dispose(); disc?.dispose(false, true); discMat?.dispose();
      held?.dispose(); marker?.dispose(); walk?.dispose(); house?.dispose(); yard?.dispose(); out?.dispose(); inn?.dispose(); o.world.set(null);
      if (seam && (window as unknown as { __HOME__?: unknown }).__HOME__ === seam) delete (window as unknown as { __HOME__?: unknown }).__HOME__;
      homeUi.reset();
    },
  };
}
