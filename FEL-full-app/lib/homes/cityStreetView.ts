/**
 * HOMES AND BUILDINGS: the street of templates, living in the city (lane/homes-cities; `homes.city`). Every block's outside is one set of
 * meshes (three draws). The building you walk up to is taken over by walkIn.ts: its room stands inside its own walls, its door opens as you
 * come, and you walk in and out without a card, a cut or another scene. People: the city's own crowd (its baked bodies), a keeper and a few
 * regulars, each here at their own hours; the city's phone cap for people holds (their number is handed to it). Nothing here is loaded,
 * drawn or asked for with the switch at 0.
 */
import { Camera, StandardMaterial, Color3, type Scene, type TransformNode } from '@babylonjs/core';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { block, segmentHitsBlock, type BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import { dayPartOf, type DayPart } from '@/lib/adventure/city/cityLifePeople';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { mountCrowd, type CrowdHandle } from '@/lib/babylon/visual/crowd/crowdStands';
import type { Seat } from '@/lib/babylon/visual/crowd/crowdLayout';
import { edgePoint, floorCells, frontDoor, type BuildDoc } from './doc';
import { turnXZ } from './plan';
import { ON_ROOF, STOREY, roofY } from './upstairs';
import { homesNight } from './knobs';
import { Layer, buildHome, type HomeGeometry } from './build';
import { pieceRect } from '@/lib/adventure/city/cityLayout';
import type { PieceContent } from '@/lib/adventure/city/cityBlocks';
import { GARDEN_PIECE, gardenDress } from './gardenDress';
import { dressBuilding, markedSides, plainBlock, roofThings, type Mark } from './blockDress';
import { DRESS_DISTRICTS } from './dressLooks';
import { STREET_BLOCKS, STREET_SITES } from './streetSites';
import { STREET, streetBoxes, type StreetBuilding } from './cityStreet';
import type { Folk } from './cityTemplates';
import { WALK, camShare, indoorsAt, mountWalkIn, walkPieces, type WalkIn } from './walkIn';
import { homeSkin, layersView, loadHomeKit, rowView, type HomeSkin, type LayersView, type RowView } from './view';
import type { Kit } from './kitFile';
import { lighterKit } from './lighter';
import { Row, awayFrom, boundsOf, gazeHalf, sided, type Gaze, type Standing } from './sides';

/** Drawn within these many metres (phone, desktop), let go past the second; the people outside nearer still. [TUNE] */
export const STREET_SHOW_M = { phone: [115, 135], desktop: [230, 260] } as const;
export const STREET_LOAD_M = 300, STREET_FOLK_M = { phone: 45, desktop: 90 } as const, STREET_PHONE_FOLK = 3;
/** Past each of these from its walls a building is drawn with the next lighter copy of the kit (lighter.ts), and how light those are (phone, desktop). [TUNE] */
export const STREET_PAST_M = { phone: [26, 55], desktop: [55, 110] } as const;
export const STREET_LIGHTER = { phone: [{ cell: 0.12, drop: 0.25 }, { cell: 0.3, drop: 0.9, thin: 0.11 }], desktop: [{ cell: 0.08, drop: 0.15 }, { cell: 0.15, drop: 0.4 }] } as const;
/** The soft shade under what stands on the pavement is not drawn further off than this from the block's nearest wall (m). [TUNE] */
export const STREET_SHADE_M = { phone: 45, desktop: 120 } as const;
/** The people of a room come out once you are this near its door (you see them through it). [TUNE] */
export const STREET_ROOM_FOLK_M = 8;
/** How far you are from the nearest block of the street (m): the kit is asked for, and its people come out, by this. */
export const streetFar = (x: number, z: number): number => Math.min(...STREET_BLOCKS.map((b) => Math.hypot(x - b.mid[0], z - b.mid[1])));

/** A document's point in the city. */
export const onStreet = (b: Pick<StreetBuilding, 'x' | 'z' | 't'>, x: number, z: number): [number, number] => { const [a, c] = turnXZ(x, z, b.t); return [b.x + a, b.z + c]; };
export function streetDoor(b: StreetBuilding, d: BuildDoc = b.make()): { ring: [number, number]; back: [number, number]; face: [number, number]; step: [number, number] } {
  const f = frontDoor(d)!;
  return { step: onStreet(b, ...edgePoint(d, f.c, f.t, 0)), ring: onStreet(b, ...edgePoint(d, f.c, f.t, 1.5)), back: onStreet(b, ...edgePoint(d, f.c, f.t, 3.6)), face: onStreet(b, ...edgePoint(d, f.c, f.t, -1)) };
}
/** Who is here now: the seats the crowd draws (pure). `phone`: one body, and never more than three. */
export function folkSeats(list: ReadonlyArray<{ f: Folk; at: readonly [number, number]; turn: number }>, part: DayPart, phone: boolean, stand: string): Seat[] {
  const here = list.filter((q) => q.f.when.includes(part)).sort((a, b) => Number(b.f.who === 'keeper') - Number(a.f.who === 'keeper'));
  return (phone ? here.slice(0, STREET_PHONE_FOLK) : here).map((q, i) => ({ stand, pos: [q.at[0], q.f.sit ? 0.02 : 0, q.at[1]], yaw: q.f.yaw + (q.turn * Math.PI) / 2, posture: q.f.sit ? 'seated' : 'standing', row: 0, along: i / Math.max(1, here.length), body: phone ? 0 : (i * 2 + q.at[0]) & 3, phase: ((i * 37 + 11) * 0.618) % 1, dist: 0 }));
}

/** `over`: you are above the street, so its buildings are their roofs, not their rooms (upstairs.ts does the same for a home). */
export interface StreetWorldHook { over: boolean }
/** The street's roofs, a building at a time: how high the roof is over a point of the city (null: no roof there). */
export function streetRoofs(): (x: number, z: number) => number | null {
  const all = STREET.map((b) => ({ d: b.make(), b }));
  return (x, z) => { for (const e of all) { const [px, pz] = turnXZ(x - e.b.x, z - e.b.z, -e.b.t); if (Math.abs(px) > 12 || Math.abs(pz) > 12) continue; const y = roofY(e.d, px, pz); if (y !== null) return y; } return null; };
}
/** The street's real walls and things in the city's walkable world: one list a building, looked at only near it. */
export function withStreetWorld<W extends HubWorld>(world: W, plain: readonly PieceContent[] = []): W & { street: StreetWorldHook } {
  const roofs = plain.flatMap((q) => q.buildings.filter(plainBlock).map((b) => roofThings(b).map((r, i) => block(`${b.id}.roof.${i}`, r.minX, r.maxX, r.minZ, r.maxZ, r.y1, r.y0)))).filter((p) => p.length);   // what blockDress stands on their roofs
  const src = world.source, all = [...STREET.map((b) => walkPieces(b.make(), b, b.spot)), ...roofs].map((p, i) => { return { p, roof: i >= STREET.length, minX: Math.min(...p.map((q) => q.minX)), maxX: Math.max(...p.map((q) => q.maxX)), minZ: Math.min(...p.map((q) => q.minZ)), maxZ: Math.max(...p.map((q) => q.maxZ)) }; });
  const hook: StreetWorldHook = { over: false }, roof = streetRoofs();
  const source: WorldSource = {
    groundY: (x, z) => { let y = src.groundY(x, z); const under = y; if (hook.over) { const r = roof(x, z); if (r !== null && (y === null || r > y)) return r; } for (const b of all) if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) for (const p of b.p) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && (y === null || p.top > y) && !(b.roof && (under ?? 0) < (p.y0 ?? 0) - 1)) y = p.top; return y; },   // what stands on a roof is only there where the roof is: a building you walked into (hollow.ts) has none over its floor
    clear: (a, c) => {
      if (!src.clear(a, c)) return false;
      const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), z0 = Math.min(a.z, c.z), z1 = Math.max(a.z, c.z);
      for (const b of all) if (x1 >= b.minX && x0 <= b.maxX && z1 >= b.minZ && z0 <= b.maxZ) for (const p of b.p as BlockPiece[]) if (segmentHitsBlock(a, c, p)) return false;
      return true;
    },
    rails: src.rails, walls: src.walls, bounds: src.bounds,
  };
  return { ...world, source, street: hook };
}

/** The plain blocks near you, dressed (blockDress.ts), a city piece at a time: shown within this many metres of the piece (phone, desktop). [TUNE] */
export const DRESS_M = { phone: 36, desktop: 150 } as const;
export const dressedPieces = (pieces: readonly PieceContent[]): PieceContent[] => pieces.filter((p) => DRESS_DISTRICTS.has(p.district));

export interface CityStreet {
  /** The building you are in (its door's spot id), or null. */
  indoors(): string | null;
  /** Where to save you while you are in one: outside its door. */
  savePos(): { x: number; z: number; yaw: number } | null;
  /** `y`: your feet (absent: on the ground). */
  frame(dt: number, x: number, z: number, y?: number): void;
  spots(): Spot[];
  spot(x: number, z: number, dt: number): Spot | null;
  setOn(on: boolean): void;
  /** People drawn now (the city's phone cap counts them). */
  people(): number;
  stats(): { ready: boolean; drawn: boolean; tris: number; people: number; near: string | null; indoors: string | null };
  dispose(): void;
}
/** Where the camera looks as it stands now (its picture is drawn after this). */
function gazeOf(c: Camera): Gaze {
  const v = c.getViewMatrix(true).m, x = v[2], y = v[6], z = v[10], t = Math.tan(c.fov / 2), wide = c.getEngine().getAspectRatio(c), flat = c.fovMode === Camera.FOVMODE_HORIZONTAL_FIXED;
  return { yaw: Math.atan2(x, z), half: gazeHalf(Math.asin(Math.max(-1, Math.min(1, y))), flat ? t / wide : t, flat ? t : t * wide) };
}
type Sort = 'solid' | 'glow' | 'shade';
const SORTS: readonly Sort[] = ['solid', 'glow', 'shade'];
const empty = (): HomeGeometry => ({ solid: new Layer(), glow: new Layer(), shade: new Layer() });

/** People in one place at a time, changed only when who is here changes. */
export function folk(scene: Scene, tier: string): { set(seats: Seat[], key: string): void; n(): number; dispose(): void } {
  let crowd: CrowdHandle | null = null, was = '', n = 0;
  return {
    set(seats, key) {
      if (key === was) return;
      crowd?.dispose(); crowd = null; was = key; n = seats.length;
      if (!n) return;
      const [cx, , cz] = seats[0].pos;
      crowd = mountCrowd(scene, { stands: [], focus: [cx, 1, cz + 3], camera: { at: [cx, 0, cz], into: [0, 1], margin: -1e4 }, eye: [cx, 1.7, cz] }, { tier: tier === 'mobile' ? 'desktop' : tier, seed: 23, seats, shareVat: true });
      void crowd.ready.then(() => {}, () => {});
    },
    n: () => n, dispose() { crowd?.dispose(); crowd = null; n = 0; was = ''; },
  };
}

export function mountCityStreet(o: { scene: Scene; pieces?: readonly PieceContent[]; /** what hangs on the city's walls */ marks?: readonly Mark[]; parent: TransformNode; tier: string; /** the street's solids, which are its roofs while you are over it */ world?: StreetWorldHook; /** in another room of the city: nothing here is asked for */ away(): boolean }): CityStreet {
  const phone = o.tier === 'mobile', T = phone ? 'phone' : 'desktop';
  const all = STREET.map((b) => { const d = b.make(); return { b, d, cells: floorCells(d), at: streetDoor(b, d), full: null as HomeGeometry | null, rest: null as HomeGeometry | null, stand: null as Standing | null }; });
  type One = (typeof all)[number];
  const blocks = STREET_BLOCKS.map((b) => ({ b, view: null as LayersView | null, row: null as RowView | null, whole: false, shade: true, far: null as LayersView | null, shown: false, less: null as One | null, list: all.filter((q) => b.sites.some((s) => s.spot === q.b.spot)) }));
  type Block = (typeof blocks)[number];
  let kit: Kit | null = null, light: ReadonlyArray<Kit & { next(): boolean }> = [], eyeAt: readonly [number, number, number] = [0, 2, 0], out: HomeSkin | null = null, inn: HomeSkin | null = null, asked = false, retry = 0, on = true, dead = false;
  let one: One | null = null, walk: WalkIn | null = null, inside: One | null = null, part: DayPart = 'midday', partIn = 0, last = { x: 0, z: 0 };
  let near: Spot | null = null, dwell = 0;
  const street = folk(o.scene, o.tier), room = folk(o.scene, o.tier);
  let night = 0;
  const now = (): DayPart => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date());
  part = now(); night = homesNight(part);

  // ── the plain blocks round it, a piece at a time, one made a frame; those near you are drawn as one, so walking on puts the few that stand together anew
  const plainPieces = dressedPieces(o.pieces ?? []).map((p) => ({ list: p.buildings.filter(plainBlock), r: pieceRect(p.k, p.r), made: null as { g: HomeGeometry; row: Standing[] } | null, shown: false, garden: p.k === GARDEN_PIECE[0] && p.r === GARDEN_PIECE[1] })).filter((p) => p.list.length || p.garden);
  let dressed: LayersView | null = null, dressedRow: RowView | null = null;
  const undress = (): void => { dressedRow?.dispose(); dressedRow = null; dressed?.dispose(); dressed = null; for (const p of plainPieces) { p.made = null; p.shown = false; } };
  const dress = (x: number, z: number, live: boolean): void => {
    let making = false, changed = false;
    for (const p of plainPieces) {
      const d = awayFrom(p.r, x, z), w = live && !!out && d < DRESS_M[T] + (p.shown ? 12 : 0);
      if (w && !p.made && !making) {
        making = true;
        const g = p.garden && kit ? gardenDress(kit) : empty(), row: Standing[] = [], stand = (L: Layer): void => { if (L.idx.length) row.push({ looks: [sided(L)], at: boundsOf(L) }); };
        stand(g.solid); for (const b of p.list) { const L = new Layer(); dressBuilding(L, g.glow, b, (o.marks ?? []).filter((q) => markedSides(b, [q]).size), night); stand(L); }
        p.made = { g: { ...g, solid: new Layer() }, row };
      }
      const show = w && !!p.made; if (show !== p.shown) { p.shown = show; changed = true; }
    }
    if (!changed || !out) return;
    const near = plainPieces.filter((p) => p.shown), g = empty(), row = near.flatMap((p) => p.made!.row);
    for (const p of near) for (const n of ['glow', 'shade'] as const) g[n].add(p.made!.g[n], 0, 0, 0);
    if (!dressed) { dressed = layersView(o.scene, out, phone, 'home_block'); dressed.root.parent = o.parent; }
    dressed.draw(g); dressedRow?.dispose(); dressedRow = row.length ? rowView(o.scene, out, phone, 'home_block', dressed.root, new Row(row, { sides: phone, past: [] }), ...eyeAt) : null;
  };

  // ── far away: each building as its plain box, one draw a block, until its real walls are near enough to see
  const plain = new StandardMaterial('home_street_far', o.scene); plain.specularColor = Color3.Black(); plain.emissiveColor = new Color3(0.3, 0.3, 0.32);
  const farOf = (q: Block): LayersView => {
    const g = empty(), L = g.solid;
    for (const b of streetBoxes(q.b.sites)) boxInto(L, b.minX, b.maxX, 0, b.h, b.minZ, b.maxZ, Color3.FromHexString(b.wall), Color3.FromHexString(b.roof));
    const v = layersView(o.scene, { solid: plain, glow: plain, shade: plain, dispose() {} }, phone, `home_street_far_${q.b.id}`); v.root.parent = o.parent; v.draw(g); return v;
  };

  const load = (): void => {
    asked = true;
    void loadHomeKit(phone, true).then((k) => { if (dead || o.scene.isDisposed) return; kit = k; light = STREET_LIGHTER[T].map((l) => lighterKit(k, l)); out = homeSkin(o.scene, phone, false); }).catch((e) => { asked = false; retry = 5; console.warn('[HOMES] the street did not load', e); });
  };
  const placed = (e: One, L: Layer): Layer => { const w = new Layer(); w.add(L, e.b.x, e.b.z, e.b.t); return w; };
  const fullOf = (e: One): HomeGeometry => (e.full ??= buildHome(e.d, kit!, { mode: 'yard', night }));
  /** A building's own part of its row: itself, and `n` lighter looks of itself (those already made are kept). */
  const standOf = (e: One, n: number): Standing => {
    if (!e.stand) { const L = placed(e, fullOf(e).solid); e.stand = { looks: [sided(L)], at: boundsOf(L) }; }
    while (e.stand.looks.length <= n) e.stand = { ...e.stand, looks: [...e.stand.looks, sided(placed(e, buildHome(e.d, light[e.stand.looks.length - 1], { mode: 'yard', night }).solid))] };
    return e.stand;
  };
  /** One side of the street: its solid part a row (only what can be seen from here is drawn), its lamps and its soft shade a mesh each; the building you are
   *  at gives up its shell (walkIn draws it). Each building's own part is built once and kept. */
  const raise = (q: Block): void => {
    if (!kit || !out) return;
    const g = empty(), row: Standing[] = [];
    q.whole = q.list.every((e) => (e.stand?.looks.length ?? 0) > light.length);
    for (const e of q.list) {
      const own = e === q.less ? (e.rest ??= buildHome(e.d, kit, { mode: 'yard', part: 'rest', night })) : fullOf(e);
      g.glow.add(own.glow, e.b.x, e.b.z, e.b.t); g.shade.add(own.shade, e.b.x, e.b.z, e.b.t);
      if (e === q.less) { const L = placed(e, own.solid); row.push({ looks: [sided(L)], at: standOf(e, 0).at }); } else row.push(standOf(e, 0));
    }
    if (!q.view) { q.view = layersView(o.scene, out, phone, `home_street_${q.b.id}`); q.view.root.parent = o.parent; }
    q.view.draw(g); q.shade = true; q.row?.dispose();
    q.row = rowView(o.scene, out, phone, `home_street_${q.b.id}`, q.view.root, new Row(row, { sides: phone, past: STREET_PAST_M[T] }), ...eyeAt);
  };
  /** While you are on your way there: one kit piece, or one building, a frame; and a row that was put up before its lighter looks were made gets them. */
  const ahead = (x: number, z: number): void => {
    if (!kit) return;
    const by = blocks.filter((q) => Math.hypot(x - q.b.mid[0], z - q.b.mid[1]) < STREET_SHOW_M[T][1] + 60);
    for (let n = 0; n <= light.length; n++) for (const q of by) { const e = q.list.find((w) => (w.stand?.looks.length ?? 0) <= n); if (e) { if (!n || !light[n - 1].next()) standOf(e, n); return; } }
    for (const q of by) if (q.view && !q.whole) { raise(q); return; }
  };
  const blockAt = (x: number, z: number): Block => blocks.reduce((a, q) => (Math.hypot(x - q.b.mid[0], z - q.b.mid[1]) < Math.hypot(x - a.b.mid[0], z - a.b.mid[1]) ? q : a));
  const doorM = (e: One, x: number, z: number): number => Math.hypot(e.at.step[0] - x, e.at.step[1] - z);
  const letGo = (): void => { walk?.dispose(); walk = null; one = null; room.set([], ''); };
  /** Which door is yours now: the nearest within reach, held until you are well away or clearly nearer another. */
  const choose = (x: number, z: number): void => {
    if (inside) return;
    const best = all.reduce((a, e) => (doorM(e, x, z) < doorM(a, x, z) ? e : a)), d = doorM(best, x, z);
    if (one && (doorM(one, x, z) > WALK.drop || (best !== one && d < doorM(one, x, z) - 1.5 && d < WALK.ready))) letGo();
    if (!one && d < WALK.ready && kit && out) {
      const e = best, q = blocks.find((w) => w.list.includes(e))!;
      one = e;
      walk = mountWalkIn({ scene: o.scene, parent: o.parent, kit, phone, out, inn: () => (inn ??= homeSkin(o.scene, phone, true)), stand: e.b, name: 'street', doc: e.d, look: { night }, onReady: (v) => { q.less = v ? e : null; if (!dead && q.view) raise(q); } });
    }
  };
  const seatsIn = (e: One): Seat[] => folkSeats(e.b.folk.filter((f) => !f.out).map((f) => ({ f, at: onStreet(e.b, f.at[0], f.at[1]), turn: e.b.t })), part, phone, 'home_shop_folk');
  const mk = (id: string, label: string, at: [number, number], radius: number): Spot => ({ id, label, district: 'stormside', at, radius, modes: [], route: '', kind: 'plaza' });
  /** The keeper of the building you are in: the one place in it with a card. */
  const desk = (e: One): Spot => { const k = e.b.folk.find((q) => q.who === 'keeper')!, r = 1.6; return mk(`${e.b.spot}.desk`, e.b.name, onStreet(e.b, k.at[0] + Math.sin(k.yaw) * r, k.at[1] + Math.cos(k.yaw) * r), 1.7); };

  return {
    indoors: () => inside?.b.spot ?? null,
    savePos: () => (inside ? { x: inside.at.back[0], z: inside.at.back[1], yaw: Math.atan2(inside.at.back[0] - inside.at.face[0], inside.at.back[1] - inside.at.face[1]) } : null),
    frame(dt, x, z, y = 0) {
      last = { x, z };
      const over = !inside && (y > STOREY.roof || (!!o.world?.over && y > 1.2)); if (o.world) o.world.over = over;   // you come down on a roof, never through it into a room
      const live = on && !o.away(), far = streetFar(x, z), [show, hide] = STREET_SHOW_M[T];
      retry -= dt;
      const lens = o.scene.activeCamera?.position; eyeAt = [lens?.x ?? x, lens?.y ?? 2, lens?.z ?? z]; if (live) ahead(x, z);
      if (!asked && retry <= 0 && live && far < STREET_LOAD_M) load();
      for (const q of blocks) {   // each block by its own distance: a phone draws the far one only from its near end
        const d = Math.hypot(x - q.b.mid[0], z - q.b.mid[1]), close = live && !!kit && d < (q.shown ? hide : show);
        if (close && !q.view && (d < show - 25 || q.list.every((e) => e.stand))) raise(q);
        const w = close && !!q.view;   // its plain boxes stand until it does
        if (w !== q.shown) { q.shown = w; q.view?.root.setEnabled(w); }
        if (live && !w && !q.far) q.far = farOf(q);
        q.far?.root.setEnabled(live && !w);
        if (w) { const near = q.list.some((e) => e.stand && awayFrom(e.stand.at, x, z) < STREET_SHADE_M[T]); if (near !== q.shade) { q.shade = near; q.view!.show('shade', near); } }
      }
      if ((partIn += dt) > 30) { partIn = 0; part = now(); const n = homesNight(part); if (n !== night) { night = n; for (const e of all) { e.full = e.rest = null; e.stand = null; } letGo(); for (const q of blocks) if (q.view) raise(q); undress(); } }
      dress(x, z, live);
      if (!live || !kit) { letGo(); inside = null; street.set([], ''); return; }
      choose(x, z);
      const eye = o.scene.activeCamera, k = eye ? camShare([x, z], [eye.position.x, eye.position.z], STREET_SITES.filter((q) => q.spot !== one?.b.spot)) : 1;
      if (eye && k < 1) { eye.position.x = x + (eye.position.x - x) * k; eye.position.z = z + (eye.position.z - z) * k; }   // after the play camera, so it is out of the house next door before anything is drawn
      const cam = eye?.position;
      const gaze = phone && eye ? gazeOf(eye) : null;
      const ex = cam?.x ?? x, ey = cam?.y ?? 2, ez = cam?.z ?? z; dressedRow?.look(ex, ey, ez, gaze);
      for (const q of blocks) if (q.shown) q.row?.look(ex, ey, ez, gaze);   // the camera is where it will be drawn from now
      walk?.frame(dt, x, z, cam?.x ?? x, cam?.z ?? z, over ? ON_ROOF : 0);
      inside = !over && one && walk?.ready && indoorsAt(one.d, one.cells, one.b, x, z) ? one : null;
      if (one && walk?.ready && (inside || doorM(one, x, z) < STREET_ROOM_FOLK_M)) room.set(seatsIn(one), `in.${one.b.spot}.${part}`); else room.set([], '');
      const q = blockAt(x, z);
      if (q.shown && far < STREET_FOLK_M[T] + (street.n() ? 15 : 0)) street.set(folkSeats(q.list.flatMap((e) => e.b.folk.filter((f) => f.out).map((f) => ({ f, at: onStreet(e.b, f.at[0], f.at[1]), turn: e.b.t }))), part, phone, 'home_street_folk'), `out.${q.b.id}.${part}`);
      else street.set([], '');
    },
    spots: () => [...STREET.map((q, i) => mk(q.spot, q.name, all[i].at.ring, 1.3)), ...all.map(desk)],
    spot(x, z, dt) {
      const s = inside ? desk(inside) : null, d = s ? Math.hypot(x - s.at[0], z - s.at[1]) - s.radius : Infinity;
      if (!s || d > (near ? WALKUP_HOLD * 0.5 : 0)) { near = null; dwell = 0; return null; }
      if (!near && (dwell += dt) >= WALKUP_DWELL) { near = s; dwell = 0; }
      return near;
    },
    setOn(v) { if (v === on) return; on = v; if (!v) this.frame(0, last.x, last.z); },
    people: () => street.n() + room.n(),
    stats: () => ({ ready: !!kit, drawn: blocks.some((q) => q.shown), tris: blocks.reduce((n, q) => n + (q.shown ? (q.view?.tris() ?? 0) + (q.row?.tris() ?? 0) : 0), 0) + (dressed?.tris() ?? 0) + (dressedRow?.tris() ?? 0) + (walk?.tris() ?? 0), people: street.n() + room.n(), near: one?.b.spot ?? null, indoors: inside?.b.spot ?? null }),
    dispose() { dead = true; letGo(); street.dispose(); room.dispose(); for (const q of blocks) { q.row?.dispose(); q.view?.dispose(); q.far?.dispose(); } undress(); plain.dispose(); out?.dispose(); inn?.dispose(); },
  };
}
/** A plain box: four sides in one colour, a top in another (the look of a building from far away). */
function boxInto(L: Layer, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Color3, top: Color3): void {
  const q = (p: Array<[number, number, number]>, n: [number, number, number], k: Color3): void => { const b = L.pos.length / 3; for (const v of p) { L.pos.push(...v); L.nrm.push(...n); L.uv.push(0, 0); L.col.push(k.r, k.g, k.b, 1); } L.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  q([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0], top);
  q([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1], c); q([[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]], [0, 0, 1], c);
  q([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], c); q([[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]], [-1, 0, 0], c);
}
