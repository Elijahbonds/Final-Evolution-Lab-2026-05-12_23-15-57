/**
 * HOMES AND BUILDINGS: the street of templates, living in the city (lane/homes-cities; `homes.city`). Every building's outside is merged
 * into one set of meshes (three draws for the whole street); the inside of the one you enter is built when you go in, by the same code
 * as your home's. People: the city's own crowd (its baked bodies), a keeper and a few regulars, each here at their own hours; the city's
 * phone cap for people holds (their number is handed to it). Nothing here is loaded, drawn or asked for with the switch at 0.
 */
import { InstancedMesh, Mesh, type Scene, type TransformNode } from '@babylonjs/core';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { RoomDoor } from '@/lib/adventure/city/interior/cityRooms';
import { dayPartOf, type DayPart } from '@/lib/adventure/city/cityLifePeople';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { CITY_RING_R } from '@/lib/adventure/city/cityLayout';
import { mountCrowd, type CrowdHandle } from '@/lib/babylon/visual/crowd/crowdStands';
import type { Seat } from '@/lib/babylon/visual/crowd/crowdLayout';
import { edgePoint, frontDoor, type BuildDoc } from './doc';
import { turnXZ } from './plan';
import { Layer, buildHome, type HomeGeometry } from './build';
import { STREET_BLOCKS } from './streetSites';
import { STREET, type StreetBuilding } from './cityStreet';
import type { Folk } from './cityTemplates';
import { houseMid, roomEntry, roomPieces, toBay } from './room';
import { homeSkin, homeView, layersView, loadHomeKit, type HomeSkin, type HomeView, type LayersView } from './view';
import type { Kit } from './kitFile';

/** Drawn within these many metres (phone, desktop), let go past the second; the people outside nearer still. [TUNE] */
export const STREET_SHOW_M = { phone: [115, 135], desktop: [230, 260] } as const;
export const STREET_LOAD_M = 300, STREET_FOLK_M = { phone: 45, desktop: 90 } as const, STREET_PHONE_FOLK = 3;
const RING_R = 1.3, RING_SHOW_M = 20;
/** How far you are from the nearest block of the street (m): the kit is asked for, and its people come out, by this. */
export const streetFar = (x: number, z: number): number => Math.min(...STREET_BLOCKS.map((b) => Math.hypot(x - b.mid[0], z - b.mid[1])));

/** A document's point in the city. */
export const onStreet = (b: Pick<StreetBuilding, 'x' | 'z' | 't'>, x: number, z: number): [number, number] => { const [a, c] = turnXZ(x, z, b.t); return [b.x + a, b.z + c]; };
export function streetDoor(b: StreetBuilding, d: BuildDoc = b.make()): { ring: [number, number]; back: [number, number]; face: [number, number] } {
  const f = frontDoor(d)!;
  return { ring: onStreet(b, ...edgePoint(d, f.c, f.t, 1.5)), back: onStreet(b, ...edgePoint(d, f.c, f.t, 3.6)), face: onStreet(b, ...edgePoint(d, f.c, f.t, -1)) };
}
/** Who is here now: the seats the crowd draws (pure). `phone`: one body, and never more than three. */
export function folkSeats(list: ReadonlyArray<{ f: Folk; at: readonly [number, number]; turn: number }>, part: DayPart, phone: boolean, stand: string): Seat[] {
  const here = list.filter((q) => q.f.when.includes(part)).sort((a, b) => Number(b.f.who === 'keeper') - Number(a.f.who === 'keeper'));
  return (phone ? here.slice(0, STREET_PHONE_FOLK) : here).map((q, i) => ({ stand, pos: [q.at[0], q.f.sit ? 0.02 : 0, q.at[1]], yaw: q.f.yaw + (q.turn * Math.PI) / 2, posture: q.f.sit ? 'seated' : 'standing', row: 0, along: i / Math.max(1, here.length), body: phone ? 0 : (i * 2 + q.at[0]) & 3, phase: ((i * 37 + 11) * 0.618) % 1, dist: 0 }));
}

export interface CityStreet {
  doors: RoomDoor[];
  frame(dt: number, x: number, z: number): void;
  spots(): Spot[];
  spot(x: number, z: number, dt: number): Spot | null;
  setOn(on: boolean): void;
  /** People drawn outside now (the city's phone cap counts them). */
  people(): number;
  stats(): { ready: boolean; drawn: boolean; tris: number; people: number };
  dispose(): void;
}

export function mountCityStreet(o: { scene: Scene; parent: TransformNode; tier: string; inside(): string | null }): CityStreet {
  const phone = o.tier === 'mobile', docs = new Map<string, BuildDoc>(STREET.map((b) => [b.spot, b.make()])), doorsAt = new Map(STREET.map((b) => [b.spot, streetDoor(b, docs.get(b.spot))]));
  let kit: Kit | null = null, out: HomeSkin | null = null, inn: HomeSkin | null = null, room: HomeView | null = null, asked = false, retry = 0, on = true, shown = false, dead = false;
  const blocks = STREET_BLOCKS.map((b) => ({ b, view: null as LayersView | null, shown: false, list: STREET.filter((q) => b.sites.some((s) => s.spot === q.spot)) }));
  /** The block whose people are out: the nearer one. */
  const blockAt = (x: number, z: number): number => { let n = 0, bd = Infinity; blocks.forEach((q, i) => { const d = Math.hypot(x - q.b.mid[0], z - q.b.mid[1]); if (d < bd) { bd = d; n = i; } }); return n; };
  let crowd: CrowdHandle | null = null, crowdKey = '', crowdN = 0, part: DayPart = 'midday', partIn = 0, last = { x: 0, z: 0 };
  let ring: InstancedMesh | null = null, near: Spot | null = null, dwell = 0;
  const now = (): DayPart => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date());
  part = now();

  const load = (): void => {
    asked = true;
    void loadHomeKit(phone, true).then((k) => {
      if (dead || o.scene.isDisposed) return;
      kit = k; out = homeSkin(o.scene, phone, false);
      const master = o.scene.getMeshByName('venice_ring');
      if (master instanceof Mesh) { ring = master.createInstance('venice_ring_street'); ring.parent = o.parent; ring.isPickable = false; ring.scaling.setAll(RING_R / CITY_RING_R); ring.setEnabled(false); }
    }).catch((e) => { asked = false; retry = 5; console.warn('[HOMES] the street did not load', e); });
  };
  /** One side of the street as three meshes, made when you first come near it. */
  const raise = (q: (typeof blocks)[number]): void => {
    if (!kit || !out) return;
    const all: HomeGeometry = { solid: new Layer(), glow: new Layer(), shade: new Layer() };
    for (const b of q.list) { const g = buildHome(docs.get(b.spot)!, kit, { mode: 'yard' }); for (const n of ['solid', 'glow', 'shade'] as const) all[n].add(g[n], b.x, b.z, b.t); }
    q.view = layersView(o.scene, out, phone, `home_street_${q.b.id}`); q.view.root.parent = o.parent; q.view.draw(all);
  };

  const people = (seats: Seat[], key: string): void => {
    if (key === crowdKey) return;
    crowd?.dispose(); crowd = null; crowdKey = key; crowdN = seats.length;
    if (!seats.length) return;
    const [cx, , cz] = seats[0].pos;
    crowd = mountCrowd(o.scene, { stands: [], focus: [cx, 1, cz + 3], camera: { at: [cx, 0, cz], into: [0, 1], margin: -1e4 }, eye: [cx, 1.7, cz] }, { tier: phone ? 'desktop' : o.tier, seed: 23, seats, shareVat: true });
    void crowd.ready.then(() => {}, () => {});
  };

  const doors: RoomDoor[] = STREET.map((b) => {
    const at = doorsAt.get(b.spot)!, d = docs.get(b.spot)!, mid = houseMid(d);
    return {
      id: b.spot, name: b.name, district: 'stormside', back: at.back, face: at.face, spec: { id: b.spot, w: 1, d: 1, palette: { floor: '#000000', wall: '#000000', trim: '#000000', accent: '#000000', lit: '#000000' }, items: [], desk: [0, 0] },
      own: {
        enter: () => {
          if (kit) { inn ??= homeSkin(o.scene, phone, true); room = homeView(o.scene, kit, inn, phone, 'home_shop'); const [x, z] = toBay(mid, 0, 0); room.root.position.set(x, 0, z); room.root.computeWorldMatrix(true); room.draw(d, { mode: 'inside' }); }
          return { solids: roomPieces(d, mid, 'home.shop'), ...roomEntry(d, mid) };
        },
        leave: () => { room?.dispose(); room = null; people([], ''); },
      },
    };
  });

  const inRoom = (): StreetBuilding | undefined => { const id = o.inside(); return id ? STREET.find((b) => b.spot === id) : undefined; };
  const mk = (id: string, label: string, at: [number, number], radius: number): Spot => ({ id, label, district: 'stormside', at, radius, modes: [], route: '', kind: 'plaza' });
  const list = (): Spot[] => {
    const b = inRoom();
    if (!b) return STREET.map((q) => mk(q.spot, q.name, doorsAt.get(q.spot)!.ring, RING_R));
    const d = docs.get(b.spot)!, mid = houseMid(d), f = frontDoor(d)!, k = b.folk.find((q) => q.who === 'keeper')!, front = [Math.sin(k.yaw), Math.cos(k.yaw)];
    return [mk(`room.${b.spot}.out`, 'The way out', toBay(mid, ...edgePoint(d, f.c, f.t, -1)), 1.1), mk(`${b.spot}.desk`, b.name, toBay(mid, k.at[0] + front[0] * 1.6, k.at[1] + front[1] * 1.6), 1.7)];
  };

  return {
    doors,
    frame(dt, x, z) {
      last = { x, z };
      const b = inRoom(), far = streetFar(x, z), [show, hide] = STREET_SHOW_M[phone ? 'phone' : 'desktop'], out1 = on && !b;
      retry -= dt;
      if (!asked && retry <= 0 && on && (far < STREET_LOAD_M || b)) load();
      for (const q of blocks) {   // each block by its own distance: a phone draws the far one only from its near end
        const d = Math.hypot(x - q.b.mid[0], z - q.b.mid[1]), w = out1 && !!kit && d < (q.shown ? hide : show);
        if (w && !q.view) raise(q);
        if (w !== q.shown) { q.shown = w; q.view?.root.setEnabled(w); }
      }
      const want = shown = blocks.some((q) => q.shown);
      if ((partIn += dt) > 30) { partIn = 0; part = now(); }
      if (b && kit) {
        if (!room) { doors.find((q) => q.id === b.spot)!.own!.enter(); }
        const mid = houseMid(docs.get(b.spot)!);
        people(folkSeats(b.folk.filter((f) => !f.out).map((f) => ({ f, at: toBay(mid, f.at[0], f.at[1]), turn: 0 })), part, phone, 'home_shop_folk'), `in.${b.spot}.${part}`);
      } else if (kit && want && far < STREET_FOLK_M[phone ? 'phone' : 'desktop'] + (crowdN ? 15 : 0)) {
        people(folkSeats(blocks[blockAt(x, z)].list.flatMap((q) => q.folk.filter((f) => f.out).map((f) => ({ f, at: onStreet(q, f.at[0], f.at[1]), turn: q.t }))), part, phone, 'home_street_folk'), `out.${blockAt(x, z)}.${part}`);
      } else people([], '');
      if (ring) {   // one ring at a time: the nearest door's
        let best: [number, number] | null = null, bd = RING_SHOW_M;
        if (want) for (const d of doorsAt.values()) { const q = Math.hypot(d.ring[0] - x, d.ring[1] - z); if (q < bd) { bd = q; best = d.ring; } }
        ring.setEnabled(!!best); if (best) ring.position.set(best[0], 0.09, best[1]);
      }
    },
    spots: list,
    spot(x, z, dt) {
      if (!inRoom() && streetFar(x, z) > 60) { near = null; dwell = 0; return null; }
      const all = list(), within = (s: Spot, g: number) => Math.hypot(x - s.at[0], z - s.at[1]) <= s.radius + g;
      if (near) { const s = all.find((q) => q.id === near!.id); if (s && within(s, WALKUP_HOLD * 0.5)) return near; near = null; }
      const s = all.find((q) => within(q, 0));
      if (!s) { dwell = 0; return null; }
      dwell += dt;
      if (dwell >= WALKUP_DWELL) { near = s; dwell = 0; }
      return near;
    },
    setOn(v) { on = v; if (!v) this.frame(0, last.x, last.z); },
    people: () => (inRoom() ? 0 : crowdN),
    stats: () => ({ ready: !!kit, drawn: shown, tris: blocks.reduce((n, q) => n + (q.shown ? q.view?.tris() ?? 0 : 0), 0), people: crowdN }),
    dispose() { dead = true; crowd?.dispose(); ring?.dispose(); room?.dispose(); for (const q of blocks) q.view?.dispose(); out?.dispose(); inn?.dispose(); },
  };
}
