// CityMode — Lanternside, the city shell (lane/city-shell, phase C1 of docs/WORLD-LOCATIONS-SPEC.md; owner card 2026-12-08).
//
// "One city mode, grown from Venice" (§5.1): the Venice hub itself (VeniceHubMode's load, update and teardown, through its
// HubExtension seam), with the city round it. Venice keeps everything it is — its coordinates, courts, watchers, court life, solids,
// boat, Lamplit Gate, sound and art, all unchanged and all still Venice's code — and the city adds (lib/adventure/city):
//   world    cityWorld.wrapCityWorld: the city's floor, buildings and edges round Venice's world; Venice's park opens east on the
//            seam street.
//   arrive   cityReturn.arrivalFrom: back from a game beside its place (Venice's rule for its own spots), `?at=<stop>`, the last
//            position (checked: only where you can stand), else the square.
//   view     cityView: the far city (one mesh), the landmarks (one), the near rings streamed by distance.
//   walk-up  the Stonerise gate (the story, its own route, unchanged) and the Map Stone (the city map), Venice's dwell-and-hold rule.
//   travel   the page's map asks for a stop (cityUi.travel): the player is put there on the next frame (the movement sim's own
//            warp) and the rings follow.
//   save     the last position, every few seconds while it changes and when the city closes (cityReturn.writeSavedPos).
// HIDDEN from the pickers like venice_hub: registered in MODES and NOT in ENABLED_BABYLON_MODES; its page is /play/city (unlisted,
// noindex, `city.shellOn`).

import { TransformNode, Vector3 } from '@babylonjs/core';
import { makeHubMode, type HubExtension, type HubRider } from './VeniceHubMode';
import type { ModeContext } from '../core/ModeHarness';
import type { AdventureHost } from '../adventure/host/AdventureHost';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import {
  CITY_RING_R, CITY_STOPS, CITY_WALKUPS, FIRST_STOP, STONERISE_ROUTE, cityDistrictAt, stopById, type CityWalkup,
} from '@/lib/adventure/city/cityLayout';
import { standable, wrapCityWorld, type CityWorld } from '@/lib/adventure/city/cityWorld';
import { mountCityView, type CityView } from '@/lib/adventure/city/cityView';
import { arrivalFrom, CITY_SAVE_EVERY_S, isVeniceSpot, nearestStop, readSavedPos, writeSavedPos } from '@/lib/adventure/city/cityReturn';
import { cityDoorsOn, cityPhoneParkQuiet, cityStreamOn, cityUi } from '@/lib/adventure/city/cityUi';
import { cityDoorsLive } from '@/lib/adventure/city/cityLife';   // lane/city-c2: drained doors through world.lifeOn (env-restore's level)
// lane/city-c2 (phase C2): the doors (hoops first, the Garden Gate) and the dark arches; their switches are read once per load
import { cityDoorById, doorsOnList, type CityDoor, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { cityDarkArches, type DarkArch } from '@/lib/adventure/city/cityArches';
import { v1Area } from '@/lib/adventure/venice/hubWorld';
// lane/city-c3 (phase C3, the real services): their doors on the dark arches' slots, walk-ups, rings and ways back
import { cityServiceDoors, serviceDoorById, type ServiceDoor } from '@/lib/adventure/city/cityServices';
// lane/city-c4a (phase 4 part A, the arts and the party): their doors (city.arts) and their rooms from the shared interior kit (city.artsRooms)
import { ARTS_RING_SHOW_M, artsDoorById, artsRoomDoors, cityArtsDoors, type ArtsDoor } from '@/lib/adventure/city/cityArts';
import { mountRooms, withRoomWorld, type RoomDoor, type RoomWorldHook, type RoomsMount } from '@/lib/adventure/city/interior/cityRooms';
import { cityHouseRoomsOn, houseRoomDoors } from '@/lib/adventure/city/cityHouseRooms';   // lane/city-finish: Evolution Hall's wings, the Nexus Classroom and Help Desk
import { cityArtsRoomsOn } from '@/lib/adventure/city/cityUi';
// lane/city-cull (city.veniceCull): from the city, Venice's pieces the haze has taken are drawn by no camera
import { cityVeniceFarOn } from '@/lib/adventure/city/cityVeniceFar';
import { cityVeniceBatchOn, cityVeniceCullOn, mountVeniceCull } from '@/lib/adventure/city/cityVeniceCull';
// lane/city-c5 (phase 5, sports grounds and the fighting quarter): their doors (city.sports), their near-only mesh and rings, their rooms
import { citySportsDoors, sportsDoorById, sportsRoomDoors, type SportsDoor } from '@/lib/adventure/city/citySports';
import { mountSportsView } from '@/lib/adventure/city/citySportsView';
import { mountDressKitLater } from '@/lib/adventure/city/cityDressLater';   // quality pass 10
import { mountRichCityLater } from '@/lib/adventure/city/richCity';   // lane/rich-city

import { citySportsRoomsOn } from '@/lib/adventure/city/cityUi';
// lane/city-c6 (phase 6, wheels and edges): their doors and start grids (city.edges), their near-only mesh and rings, their rooms
import { cityEdgesDoors, edgesDoorById, edgesRoomDoors, type EdgesDoor } from '@/lib/adventure/city/cityEdges';
import { mountEdgesView } from '@/lib/adventure/city/cityEdgesView';
import { cityEdgesRoomsOn } from '@/lib/adventure/city/cityUi';
// lane/city-c7 (phase 7, city.restore / city.stormside): Stormside's six (near only), the light fountain, the grey grade per place
import { cityStormDoors, stormDoorById, stormRoomDoors, type StormDoor } from '@/lib/adventure/city/cityStormside';
import { mountRestoreView, type RestoreView } from '@/lib/adventure/city/cityRestoreView';
import { cityDrainSources, cityLifeSpec, coreSpots, restoreDrawn, restoreRule, type CityLifeInput } from '@/lib/adventure/city/cityRestore';
import { lifeSwitches } from '@/lib/worldLife/level';
import { lifeWanted, mountLife, readDeviceStory, unmountLife } from '@/lib/worldLife/worlds';
import type { WorldLife } from '@/lib/worldLife/mount';
// lane/city-c8 (phase 8, Life I: people; city.lifeNpcs): the five life places' doors, their near mesh and rings, the people
import { cityLifeDoors, lifeDoorById, lifeFixtures, withLifeDrained, type LifeDoor } from '@/lib/adventure/city/cityLifePlaces';
import { mountLifeView } from '@/lib/adventure/city/cityLifeView';
import { mountCityReact } from '@/lib/adventure/city/cityReactView';   // quality pass 13 (city.peopleReact, ships 0: not mounted)
import { mountCityEvents } from '@/lib/adventure/city/cityEventsView';   // quality pass 15 (city.worldEvents, ships 0: not mounted)
import { connectCityLivingWorld } from '@/lib/adventure/city/cityRepLink';   // quality pass 15 (city.peopleReputation, rep.hype; 0 = nothing connected)
import { mountWorldAudio } from '@/lib/audio/world/worldAudio';   // quality pass 28 (audio.districtAmbienceOn, audio.weatherSoundOn, audio.cityRadioOn, all 0: not mounted)
import { cityLifePhonePeopleOn } from '@/lib/adventure/city/cityUi';
// lane/city-c9 (phase 9, life II: the clock and weather, the routines, the bike and board, three small places): one plan, one mount
import { cityLifeTwoPlan, mountLifeTwo, routineDoorsOf, type LifeTwo } from '@/lib/adventure/city/cityLifeTwo';
import { clearAt } from '@/lib/adventure/city/cityServices';
import { errandById } from '@/lib/adventure/city/cityErrands';
// lane/city-c10 (phase 10, Together; city.presence, ships 0): your party's figures, this page's place sent to them
import { cityPeopleReserve, cityPresenceOn } from '@/lib/adventure/city/cityPresence';
import { mountCityTogether } from '@/lib/adventure/city/cityPresenceView';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
// lane/homes-cities (homes.on, ships 0 = nothing constructed): your home on its plot in Stormside, its inside, its build tool
import { homesBuildOn, homesCornerDoorOn, homesDoorsFolkOn, homesDoorsOn } from '@/lib/homes/knobs';
import { hollowOf, hollowSouthOf } from '@/lib/homes/hollow';
import { mountHollows, type CityHollows } from '@/lib/homes/hollowView';
import { mountCityHome, type CityHome } from '@/lib/homes/cityHome';
import { STORE_DOOR, isStoreSpot } from '@/lib/adventure/city/storeDoor';   // lane/homes-cities (city.storeDoor, ships 0)
import { cityStoreDoorOn, mountStoreDoorView, type StoreDoorView } from '@/lib/adventure/city/storeDoorView';
import { homeDoorSpot, withHomeWorld, type HomeWorldHook } from '@/lib/homes/plot';
import { HOME_ID } from '@/lib/homes/uses';
import { loadHome } from '@/lib/homes/save';
// lane/homes-cities (homes.city, ships 0): the first street made of building templates, its insides and its people
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { wallMarks } from '@/lib/homes/wallMarks';
import { dressedPieces, mountCityStreet, streetDoor, withStreetWorld, type CityStreet, type StreetWorldHook } from '@/lib/homes/cityStreetView';
import { streetBuilding } from '@/lib/homes/cityStreet';
// lane/travel (travel.flow, 0 = none of it): the kickers near the racks, ground and picture
import { boatReturnSpawn } from '@/lib/adventure/venice/coastDoor';
import { firstDrawsOf } from '../core/firstDraw';   // lane/world-integrate
import { traverseOf } from '@/lib/adventure/traverse/traverseMount';   // lane/world-integrate
import { WorldBudget, type GuestId } from '@/lib/adventure/world/budget';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';
import { Seam, worldSeamsOn } from '@/lib/adventure/world/seam';   // lane/travel (world.seams, ships 0 = nothing mounted)
import { twoGrounds, type TwoGrounds } from '@/lib/adventure/world/twoGrounds';
import type { CoastGuest } from './CoastZoneMode';
import type { GardenGuest } from './SanctuaryMode';
import { openPlaces, type WorldPlace } from '@/lib/adventure/world/islands';
import { sanctuaryDoorOn } from '@/lib/sanctuary/door';
import { cityRamps, SKYFIELD_STRIP } from '@/lib/adventure/travel/cityRamps';
import { Plane, PLANE } from '@/lib/adventure/travel/plane';
import { atStreetDoor, NOWHERE } from '@/lib/adventure/travel/onGround';
import { straitSteps, type StraitSea } from '@/lib/adventure/world/straitSea';
import { throughSteps } from '@/lib/adventure/coast/steps';
import { oceanLightFor } from '@/lib/babylon/visual/OceanSurface';
import { MOODS } from '../scene/moods';
import { mountPlaneView } from '@/lib/adventure/travel/planeView';
import { rampGround } from '@/lib/adventure/travel/templates';
import { Wing, WING } from '@/lib/adventure/travel/wing';
import { mountWingView } from '@/lib/adventure/travel/wingView';
import { airOf, friendsAirOn } from '@/lib/adventure/city/cityPresenceAir';
import { travelUi } from '@/lib/adventure/travel/travel';
import { COAST_STRIP } from '@/lib/adventure/travel/coastStrip';
import { openSides } from '@/lib/adventure/world/cloudBase';
import { SoundKit } from '../audio/SoundKit';
import { mountPlaceSleep } from '../core/placeSleep';
import { deviceStore, Finds, travelFinds } from '@/lib/adventure/travel/finds';
import { leanPictures } from '@/lib/adventure/city/cityPictures';
import { mountFindsView } from '@/lib/adventure/travel/findsView';
import { travelCoastStripOn, travelFindsOn, travelFlowOn, travelPlaneOn, travelWhistleOn } from '@/lib/adventure/travel/travelTune';

export const CITY_MODE_ID = 'city';

/** Venice streams too (city.streamOn): past this distance (m) from Venice's park its scene (the courts, the dressing, the sea, the
 *  life, all under the hub's root) is not drawn — through Venice's haze it is ~97 % haze colour there, and measured from the square
 *  in a sideways frame it was still ~150 k vertices and a dozen draws — and it comes back inside VENICE_SHOW_M (hysteresis). [TUNE] */
export const VENICE_HIDE_M = 360;
export const VENICE_SHOW_M = 320;
/** Pure: the distance from (x, z) to a rectangle (0 inside). */
export function distToRect(x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }): number {
  const dx = Math.max(r.minX - x, 0, x - r.maxX), dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return Math.hypot(dx, dz);
}

/** A city walk-up as a hub spot (the page's card reads its id and label). */
export function walkupSpot(w: CityWalkup): Spot {
  return { id: w.id, label: w.name, district: 'crossroads', at: [w.x, w.z], radius: CITY_RING_R, modes: [], route: w.kind === 'gate' ? STONERISE_ROUTE : '', kind: w.kind === 'gate' ? 'wilds' : 'plaza' };
}

/** lane/city-c2: a door as a hub spot (the page's card reads the door by its id). */
export function doorSpot(d: CityDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: d.opens[0]?.href ?? '', kind: d.id.startsWith('com.') ? 'court' : d.id === 'fh.lanterngym' ? 'gym' : 'plaza' };
}
/** lane/city-c2: a dark arch as a hub spot (its card names it; it opens nothing). */
export function archSpot(a: DarkArch): Spot {
  return { id: a.id, label: a.name, district: a.district, at: a.ring, radius: CITY_RING_R, modes: [], route: '', kind: a.kind === 'gate' ? 'wilds' : 'plaza' };
}
/** lane/city-c3: a service door as a hub spot (the page's card reads it by its id). */
export function serviceSpot(d: ServiceDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: d.opens[0]?.href ?? '', kind: 'plaza' };
}
/** lane/city-c4a: an arts door as a hub spot (the page's card reads it by its id). */
export function artsSpot(d: ArtsDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: d.opens[0]?.href ?? '', kind: 'plaza' };
}
/** lane/city-c5: a sports door as a hub spot (the page's card reads it by its id). */
export function sportsSpot(d: SportsDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: d.opens[0]?.href ?? '', kind: 'plaza' };
}
/** lane/city-c6: an edges door or start grid as a hub spot (the page's card reads it by its id). */
export function edgesSpot(d: EdgesDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: d.opens[0]?.href ?? '', kind: 'plaza' };
}
/** lane/city-c7: a Stormside place as a hub spot (the page's card reads it by its id). */
export const stormSpot = (d: StormDoor): Spot => ({ ...artsSpot(d), kind: d.kind === 'firstcourt' || d.kind === 'schoolyard' || d.kind === 'blockcourt' ? 'court' : 'plaza' });
/** lane/city-c8: a life place as a hub spot (the page's card reads it by its id). */
export function lifeSpot(d: LifeDoor): Spot {
  return { id: d.id, label: d.name, district: d.district, at: d.ring, radius: CITY_RING_R, modes: [], route: '', kind: 'plaza' };
}
/** Every city walk-up with C2's switches: C1's (the Stonerise gate, the Map Stone), the open doors, the dark arches; lane/city-c3:
 *  the real services' doors; lane/city-c4a: the arts'; lane/city-c7: Stormside's six (city.stormside). */
export function citySpots(o: DoorsOn): Spot[] {
  return [...CITY_WALKUPS.map(walkupSpot), ...doorsOnList(o).map(doorSpot), ...cityDarkArches(o).map(archSpot), ...cityServiceDoors(o).map(serviceSpot), ...cityArtsDoors(o).map(artsSpot), ...citySportsDoors(o).map(sportsSpot), ...cityEdgesDoors(o).map(edgesSpot), ...cityStormDoors(o).map(stormSpot), ...cityLifeDoors(o).map(lifeSpot)];   // lane/city-c5: sports (their rings: citySportsView); lane/city-c6: edges (cityEdgesView)   // lane/city-c7: Stormside   // lane/city-c8: life (cityLifeView)
}
/** The gold rings the view draws: C1's two, the open doors' and (lane/city-c3) the services'. */
export function cityRings(o: DoorsOn): Array<{ id: string; x: number; z: number }> {
  // lane/city-c4b: a closed room that opens soon gets no gold ring (like a dark arch; its card still shows on the walk-up): the
  // Nexus's six closed rooms measured +5 active meshes sideways at the campus with their rings drawn
  return [...CITY_WALKUPS, ...doorsOnList(o).map((d) => ({ id: d.id, x: d.ring[0], z: d.ring[1] })), ...cityServiceDoors(o).filter((d) => d.look !== 'soon').map((d) => ({ id: d.id, x: d.ring[0], z: d.ring[1] })),
    ...cityArtsDoors(o).map((d) => ({ id: d.id, x: d.ring[0], z: d.ring[1] }))];   // lane/city-c4a
}

/** Venice's walk-up rule (hubSolids Walkup, storyDoor StoryWalkup) for the city's rings: dwell to show, hold a metre past to keep. */
export class CityWalkups {
  private shown: Spot | null = null;
  private dwell = 0;
  constructor(private readonly spots: readonly Spot[] = CITY_WALKUPS.map(walkupSpot)) {}
  step(dt: number, x: number, z: number): Spot | null {
    const inside = (s: Spot, grow: number) => Math.hypot(x - s.at[0], z - s.at[1]) <= s.radius + grow;
    if (this.shown && inside(this.shown, WALKUP_HOLD)) return this.shown;
    this.shown = null;
    const s = this.spots.find((q) => inside(q, 0));
    if (!s) { this.dwell = 0; return null; }
    this.dwell += dt;
    if (this.dwell >= WALKUP_DWELL) { this.shown = s; this.dwell = 0; }
    return this.shown;
  }
}

const faceYaw = (from: readonly [number, number], to: readonly [number, number]): number => Math.atan2(to[0] - from[0], to[1] - from[1]);
const tierOf = (ctx: ModeContext): string => (ctx.scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop';
const search = (): string => (typeof window !== 'undefined' ? window.location.search : '');

/** Where the player arrives (null: Venice's own rule for its own spots). Pure apart from the storage and the URL. */
export function cityArrival(world: CityWorld, q: string = search()): { pos: { x: number; y: number; z: number }; yaw: number; look: readonly [number, number] } | null {
  const a = arrivalFrom(q, readSavedPos());
  const atStop = (id: string) => {
    const s = stopById(id) ?? stopById(FIRST_STOP)!;
    return { pos: { x: s.at[0], y: 0, z: s.at[1] }, yaw: faceYaw(s.at, s.look), look: s.look };
  };
  switch (a.kind) {
    case 'spot': {
      if (isVeniceSpot(a.spot)) return null;   // a Venice court, the boat or the Lamplit Gate: Venice's code places you
      const door = cityDoorById(a.spot);   // lane/city-c2: back beside the door, facing it
      if (door) return { pos: { x: door.back[0], y: 0, z: door.back[1] }, yaw: faceYaw(door.back, door.face), look: door.face };
      // lane/city-c3: back beside a service door, facing it (its slot whatever the switch: a way back is never refused)
      const svc = serviceDoorById(a.spot, { ...cityDoorsOn(), services: true, cards: true, nexus: true, promos: true });   // lane/city-c4b: the house's too
      if (svc) return { pos: { x: svc.back[0], y: 0, z: svc.back[1] }, yaw: faceYaw(svc.back, svc.face), look: svc.face };
      // lane/city-c4a: back beside an arts door, facing it (whatever the switch: a way back is never refused)
      const art = artsDoorById(a.spot, { ...cityDoorsOn(), arts: true });
      if (art) return { pos: { x: art.back[0], y: 0, z: art.back[1] }, yaw: faceYaw(art.back, art.face), look: art.face };
      // lane/city-c5: back beside a sports door, facing it (whatever the switch: a way back is never refused)
      const sp = sportsDoorById(a.spot, { ...cityDoorsOn(), sports: true });
      if (sp) return { pos: { x: sp.back[0], y: 0, z: sp.back[1] }, yaw: faceYaw(sp.back, sp.face), look: sp.face };
      // lane/city-c6: back beside an edges door or start grid, facing it (whatever the switch: a way back is never refused)
      const edge = edgesDoorById(a.spot, { ...cityDoorsOn(), edges: true, edgesHighpine: true });
      if (edge) return { pos: { x: edge.back[0], y: 0, z: edge.back[1] }, yaw: faceYaw(edge.back, edge.face), look: edge.face };
      // lane/city-c7: back beside a Stormside place, facing it (whatever the switch: a way back is never refused)
      const st = stormDoorById(a.spot, { ...cityDoorsOn(), stormside: true });
      if (st) return { pos: { x: st.back[0], y: 0, z: st.back[1] }, yaw: faceYaw(st.back, st.face), look: st.face };
      const lf = lifeDoorById(a.spot, { ...cityDoorsOn(), life: true });   // lane/city-c8: and a life place's
      if (lf) return { pos: { x: lf.back[0], y: 0, z: lf.back[1] }, yaw: faceYaw(lf.back, lf.face), look: lf.face };
      const er = errandById(a.spot);   // lane/city-c9: and an errand place's (the Laundromat, the Photo Booth, the Mailbox)
      if (er) return { pos: { x: er.back[0], y: 0, z: er.back[1] }, yaw: faceYaw(er.back, er.face), look: er.face };
      if (a.spot === HOME_ID) { const h = homeDoorSpot(loadHome().home); return { pos: { x: h.back[0], y: 0, z: h.back[1] }, yaw: faceYaw(h.back, h.face), look: h.face }; }   // lane/homes-cities: your own path, facing your door
      if (isStoreSpot(a.spot)) return { pos: { x: STORE_DOOR.back[0], y: 0, z: STORE_DOOR.back[1] }, yaw: faceYaw([...STORE_DOOR.back], [STORE_DOOR.x, STORE_DOOR.z]), look: [STORE_DOOR.x, STORE_DOOR.z] };   // lane/homes-cities: the Build Store's door
      const sb = streetBuilding(a.spot);   // lane/homes-cities: and a street building's door
      if (sb) { const h = streetDoor(sb); return { pos: { x: h.back[0], y: 0, z: h.back[1] }, yaw: faceYaw(h.back, h.face), look: h.face }; }
      const w = CITY_WALKUPS.find((q) => q.id === a.spot);
      if (!w) return atStop(FIRST_STOP);   // lane/city-c3: a spot with no place under these switches: the square
      // beside the ring on the fountain's side, facing the gate (or the stone)
      const at: [number, number] = [w.x, w.z + CITY_RING_R + 3];
      return { pos: { x: at[0], y: 0, z: at[1] }, yaw: faceYaw(at, [w.x, w.z]), look: [w.x, w.z - 4] };
    }
    case 'stop':
      return a.stop === 'venice' ? null : atStop(a.stop);
    case 'saved': {
      const p = a.pos;
      if (!standable(world, p.x, p.z)) return atStop(nearestStop(p.x, p.z));
      return { pos: { x: p.x, y: 0, z: p.z }, yaw: p.yaw, look: [p.x + Math.sin(p.yaw) * 20, p.z + Math.cos(p.yaw) * 20] };
    }
    case 'first':
      return atStop(FIRST_STOP);
  }
}

interface CityMount {
  view: CityView;
  walkups: CityWalkups;
  saveSec: number;
  lastSaved: { x: number; z: number } | null;
  districtSec: number;
}

/** lane/city-c7: the grey grade's input for env-restore's mount (HubExtension.life is asked after mount; null: Venice's own spec). */
let cityLifeIn: CityLifeInput | null = null;
/** lane/city-c9: the mounted life II (the ride's pace for movement's rideTopOf, CITY_EXTENSION.rideTop); null: the run, today. */
let lifeTwoNow: LifeTwo | null = null;
/** lane/travel: the partner you whistled for (its run with you on its back). */
let wingNow: Wing | null = null;
/** lane/travel (world.seams): the Coast while you are on it (its board's pace, not the city's). */
let guestNow: CoastGuest | GardenGuest | null = null;

/** lane/travel (world.seams): the switch between the city's ground and the Coast's, by the world the host was made with. */
const groundsOf = new WeakMap<object, TwoGrounds>();

/** Every door with a room behind it, by the switches. */
const roomDoorsOf = (doors: DoorsOn): RoomDoor[] => [...(cityArtsRoomsOn() ? artsRoomDoors(doors) : []), ...(citySportsRoomsOn() ? sportsRoomDoors(doors) : []), ...(cityEdgesRoomsOn() ? edgesRoomDoors(doors) : []), ...stormRoomDoors(doors), ...(cityHouseRoomsOn() ? houseRoomDoors(doors) : [])];   // lane/city-finish: the house rooms   // lane/city-c5: and the sports rooms (lane/city-c6: and the edges')   // lane/city-c7: the Corner Store's

/** lane/world-integrate: the longest the city keeps you waiting off its shore while its unseen parts are drawn ahead (s). [TUNE] */
const HOME_WAIT_SEC = 4;
/** A place you were last heading for this long ago goes back to sleep. */
const AWAKE_AHEAD_SEC = 5;

export const CITY_EXTENSION: HubExtension = {
  modeId: CITY_MODE_ID,
  world: (venice) => { const o = cityDoorsLive(cityDoorsOn()), w = wrapCityWorld(venice, o); const q = o.street ? withStreetWorld(w, dressedPieces(cityPieces(o))) : w, all = withRoomWorld(o.home ? withHomeWorld(q) : q); if (!worldSeamsOn()) return all; const g = twoGrounds(all.source), both = { ...all, source: g.source }; groundsOf.set(both, g); return both; },   // lane/homes-cities: and your home's own solids
  //   // lane/city-c2: the doors' solids (drained or not, the same solids); lane/city-c4a: a room takes over while open
  spawn: (world) => cityArrival(world as CityWorld),
  // lane/city-c7 (city.restore with world.lifeOn, or ?city.life=): the grade per place round Venice's spec; else Venice's own
  life: (venice) => (cityLifeIn ? cityLifeSpec(venice, cityLifeIn, lifeSwitches().coreByStory) : venice),
  rideTop: (a) => (a.kind === 'player' ? wingNow?.rideTop() ?? (guestNow ? guestNow.rideTop() : lifeTwoNow?.rideTop()) : undefined),   // lane/city-c9 (city.vehicles): the bike's or board's pace
  mount(ctx: ModeContext, hub: { host: AdventureHost; root: TransformNode; world: HubWorld; rider?: HubRider }) {
    const host = hub.host;
    const tier = tierOf(ctx);
    const streamOn = cityStreamOn();
    // lane/city-c2: the doors' lots and the dark arches join the far mesh; the open doors get gold rings beside C1's two
    const doors = withLifeDrained(cityDoorsLive(cityDoorsOn()));   // lane/city-c2: the switches, and the life level (world.lifeOn) read once; lane/city-c8: the Radio Tower's
    // lane/city-c3: cityRings; the services' rings drawn only on the near pieces (cityView nearRings)
    // lane/homes-cities (homes.doors 0 = none): the rooms that stand in their own buildings; no ring, card or fade of theirs is left
    const cityBuildings = homesDoorsOn() ? cityPieces(doors).flatMap((p) => p.buildings) : [], walkable = cityBuildings.length ? roomDoorsOf(doors).filter((d) => hollowOf(d, cityBuildings) ?? (homesCornerDoorOn() ? hollowSouthOf(d, cityBuildings) : null)) : [], walkedInto = new Set(walkable.map((d) => d.id));
    const view = mountCityView(ctx.scene, null, { tier, streamOn, doors, rings: cityRings(doors), nearRings: new Set(cityServiceDoors(doors).map((d) => d.id)), closeRings: { ids: new Set(cityArtsDoors(doors).map((d) => d.id)), r: ARTS_RING_SHOW_M } });   // lane/city-c4a: the arts' rings only close by
    // a phone inside Venice's park draws Venice's frame exactly (city.phoneParkQuiet): the far city waits for the seam street
    const quiet = tier === 'mobile' && cityPhoneParkQuiet(), park = v1Area();
    const inPark = (x: number, z: number): boolean => x >= park.minX && x <= park.maxX && z >= park.minZ && z <= park.maxZ;
    if (quiet) view.setFar(!inPark(host.player.pos.x, host.player.pos.z));
    // lane/city-cull: outside the park, a piece of Venice whose nearest point is past VENICE_HIDE_M from the camera is not drawn (the
    // shell's own distance, per piece instead of the whole hub; cityVeniceCull). Off with the stream (the measuring control).
    const cull = streamOn && cityVeniceCullOn() ? mountVeniceCull(ctx.scene, hub.root, VENICE_HIDE_M, cityVeniceBatchOn(), cityVeniceFarOn()) : null;   // and its one-mesh sets (city.veniceBatch)
    // lane/city-c5: the sports places' near-only mesh and one-at-a-time rings (none unless city.sports; the far mesh is at its cap)
    const sportsDoors = citySportsDoors(doors);
    const sports = sportsDoors.length ? mountSportsView(ctx.scene, view.root, { tier, streamOn, doors: sportsDoors }) : null;
    if (quiet) sports?.setOn(!inPark(host.player.pos.x, host.player.pos.z));
    // quality pass 7 #68 (city.districtDressed, 0 = not mounted: the city as before): Floodlight Hill's streets, concourses and entrances, near only
    const dressKit = mountDressKitLater(ctx.scene, view.root, { tier, streamOn, doors, at: () => host.player.pos });   // quality pass 10 (city.dressKit, city.dressCrossroads, both 0 = not mounted, not fetched): the kit's three near meshes, following the player by itself

    // lane/city-c6: the edges' near-only mesh and one-at-a-time rings (none unless city.edges; the far mesh is at its cap)
    const edgesDoors = cityEdgesDoors(doors);
    const edges = edgesDoors.length ? mountEdgesView(ctx.scene, view.root, { tier, streamOn, doors: edgesDoors }) : null;
    if (quiet) edges?.setOn(!inPark(host.player.pos.x, host.player.pos.z));
    // lane/city-c8: the life places' near mesh, rings and people (none unless city.lifeNpcs)
    const lifeDoors = cityLifeDoors(doors);
    // lane/city-c9: life II's plan (every knob 0: empty) — the routines' extra stands go to city-c8's people (same caps)
    const two0 = cityLifeTwoPlan({ doors, routineDoors: routineDoorsOf(doors), rings: citySpots(doors).map((q) => q.at), clear: (x, z) => clearAt(x, z, doors) });
    let streetPeople: (() => number) | null = null;   // lane/homes-cities: the street's people count toward a phone's six
    // lane/travel: before anything reads the plan; `clear` knows the solids, the rings keep every walk-up free
    if (travelFlowOn() && two0.vehicles) {
      two0.ramps = cityRamps(two0.racks, (x, z) => clearAt(x, z, doors), [...citySpots(doors), ...two0.spots].map((q) => q.at));
      for (const p of two0.ramps) (hub.world as CityWorld).index.add(rampGround(p));
    }
    const life = lifeDoors.length ? mountLifeView(ctx.scene, view.root, { tier, streamOn, doors: lifeDoors, fixtures: lifeFixtures(doors), phonePeople: cityLifePhonePeopleOn(), ...(two0.extra ? { extra: two0.extra } : {}), reserve: () => cityPeopleReserve() + (streetPeople?.() ?? 0) }) : null;   // lane/city-c9: extra; lane/city-c10: reserve (0 while city.presence is 0)
    let lifePainted: unknown = null;   // lane/city-c8: the page's paint last applied (cityUi.lifePaint)
    cityUi.lifePhone = tier === 'mobile';   // lane/city-c8
    if (quiet) life?.setOn(!inPark(host.player.pos.x, host.player.pos.z));
    const M: CityMount = { view, walkups: new CityWalkups([...citySpots(doors).filter((q) => !walkedInto.has(q.id)), ...two0.spots]), saveSec: 0, lastSaved: null, districtSec: 1 };   // lane/city-c9: and life II's walk-ups
    // lane/city-c4a (city.artsRooms): the rooms behind the arts doors, built at the bay when you go in (the city and Venice not drawn)
    const roomHook = (hub.world as HubWorld & { rooms?: RoomWorldHook }).rooms;
    // lane/homes-cities: your home first (its door is a room's door like any other); nothing with homes.on 0
    const homeWorld = (hub.world as HubWorld & { home?: HomeWorldHook }).home;
    const home: CityHome | null = doors.home && homeWorld ? mountCityHome({
      scene: ctx.scene, parent: view.root, tier, player: host.player, world: homeWorld, build: homesBuildOn(), body: hub.rider?.body, rider: hub.rider, away: () => !!rooms?.inside(),
      recam: () => { const p = host.player.warp ?? host.player.pos, y = host.player.facingYaw; ctx.camDirector.snapTo(new Vector3(p.x, 0, p.z), new Vector3(p.x + Math.sin(y) * 8, 0, p.z + Math.cos(y) * 8)); },
    }) : null;
    const street: CityStreet | null = doors.street ? mountCityStreet({ scene: ctx.scene, pieces: cityPieces(doors), marks: wallMarks(doors), parent: view.root, tier, world: (hub.world as HubWorld & { street?: StreetWorldHook }).street, away: () => !!rooms?.inside() }) : null;   // lane/homes-cities
    /** Under a roof of ours: your home, a street building. The city goes on round you: only the ride, the greetings and the saved place ask. */
    const hollows: CityHollows | null = walkable.length ? mountHollows({ scene: ctx.scene, parent: view.root, world: hub.world, doors: walkable, buildings: cityBuildings, south: homesCornerDoorOn(), ...(homesDoorsFolkOn() ? { people: tier } : {}), away: () => !!rooms?.inside() }) : null;   // lane/homes-cities
    const storeDoor: StoreDoorView | null = cityStoreDoorOn() ? mountStoreDoorView({ scene: ctx.scene, parent: view.root, tier, away: () => !!rooms?.inside(), ground: (hub.world as CityWorld).index }) : null;   // lane/homes-cities
    const indoors = (): boolean => !!home?.indoors() || !!street?.indoors() || !!hollows?.indoors();
    let wasIn = false, rodeIn = false, rideAgain = 0;
    if (street || hollows) streetPeople = () => (street?.people() ?? 0) + (hollows?.people() ?? 0);
    const roomDoors = roomDoorsOf(doors).filter((d) => !walkedInto.has(d.id));
    const rooms: RoomsMount | null = roomHook && roomDoors.length ? mountRooms({
      scene: ctx.scene, doors: roomDoors, hook: roomHook, player: host.player, roots: [view.root, hub.root],
      snap: (at, look) => ctx.camDirector.snapTo(new Vector3(at[0], 0, at[1]), new Vector3(look[0], 0, look[1])),
    }) : null;
    // lane/city-c7: Stormside's near mesh and rings, and the light fountain (none of it unless city.stormside or the fountain runs)
    const storm = cityStormDoors(doors);
    const rv: RestoreView | null = storm.length || doors.fountain === 'light' ? mountRestoreView(ctx.scene, view.root, { tier, streamOn, doors: storm, fountain: doors.fountain ?? 'today' }) : null;
    if (quiet) rv?.setOn(!inPark(host.player.pos.x, host.player.pos.z));
    // lane/city-c9: life II — the clock's light and the weather (env-weather), the racks, the ride and the errand places (near only)
    const two = mountLifeTwo(ctx.scene, view.root, two0, { tier, streamOn, lights: ctx.lights, rider: hub.rider ?? null, inRoom: () => !!rooms?.inside() || indoors(), inVenicePark: inPark, groundY: (x, z) => hub.world.source.groundY(x, z), peopleStands: () => life?.stats().stands ?? [] });
    lifeTwoNow = two;
    // lane/rich-city (art.richCity, 0 = null: nothing fetched, the city as before): Crossroads Court and its street, and the light by the hour
    const rich = mountRichCityLater(ctx.scene, view.root, { tier, lights: ctx.lights, view, hour: () => two?.hour() ?? null, sky: () => two?.sky() ?? null, at: () => host.player.pos });
    // quality pass 13 (city.peopleReact 0 = null: nothing built, no storage read): city-c8's people glance, wave, greet and remember
    const react = life ? mountCityReact(ctx.scene, { tier, life, player: host.player, inRoom: () => !!rooms?.inside() || indoors() }) : null;
    // quality pass 15 (every switch 0 = nothing connected, null: nothing built, no storage read): reputation handed to the people, World Events
    const unlinkLiving = connectCityLivingWorld();
    const events = mountCityEvents(ctx.scene, view.root, { tier, player: host.player, react, inRoom: () => !!rooms?.inside(), groundY: (x, z) => hub.world.source.groundY(x, z) });
    // quality pass 28 (every switch 0 = null: no audio node, no listener, nothing read): district ambience, weather sound, the radios' level over the soundtrack
    const worldAudio = mountWorldAudio({ tier, spots: [...citySpots(doors), ...two0.spots], at: () => host.player.pos, room: () => rooms?.inside() ?? hollows?.indoors() ?? null, sky: () => two?.sky() ?? null, talking: () => !!react?.stats().line || !!events?.stats().view.text });
    if (quiet) two?.setOn(!inPark(host.player.pos.x, host.player.pos.z));
    // lane/travel (travel.plane, 0 = none): the plane on Skyfield's strip. Two draws (planeView).
    const plane = travelPlaneOn() ? new Plane(SKYFIELD_STRIP, tier === 'mobile' ? PLANE.topPhone : PLANE.topDesk) : null;
    if (plane) host.movement.setCarrier(plane);
    // lane/travel (travel.coastStrip with world.seams): it flies to the Coast's strip and back, so it is drawn over whatever place you are in
    const strips = !!plane && travelCoastStripOn() && groundsOf.has(hub.world);
    const everywhere = groundsOf.has(hub.world) && (strips || travelWhistleOn()) ? new TransformNode('travel_wing_root', ctx.scene) : null;
    const planeView = plane ? mountPlaneView(ctx.scene, (strips && everywhere) || view.root, plane, hub.rider ?? null, tier === 'mobile') : null;
    // lane/travel (travel.whistle, 0 = none): your partner, built when you whistle and gone again after
    const wing = travelWhistleOn() ? new Wing((x, z) => hub.world.source.groundY(x, z)) : null;
    wingNow = wing;
    // on a phone the partner's and the plane's draws are paid for by the bike racks and, once you are too high to see them, the people on the
    // street (the quiet rule below asks every frame; this answers for it). Measured sideways over the Commons: 78 draws without, the row is 76
    if ((wing || plane) && tier === 'mobile') {
      const out = (): boolean => !!wing?.here || !!plane?.flown;
      if (life) { const setOn = life.setOn.bind(life); life.setOn = (v) => setOn(v && !(out() && host.player.pos.y > WING.peopleHiddenM)); }
      if (two) { const setOn = two.setOn.bind(two); two.setOn = (v) => setOn(v && !out()); }
    }
    // lane/travel (travel.finds, 0 = none): sky rings, roof lanterns and ramp rings. One draw, where one is near
    const finds = travelFindsOn() ? new Finds(travelFinds((x, z) => hub.world.source.groundY(x, z), two0.ramps ?? [], (x, z) => cityDistrictAt(x, z)?.name ?? 'The city'), deviceStore()) : null;
    const findsView = finds ? mountFindsView(ctx.scene, view.root, () => finds.open(), tier === 'mobile') : null;
    const lean = leanPictures(ctx.scene, tier === 'mobile');   // lane/switch-on-world: room in the phone's picture memory
    // lane/travel (world.seams): the Coast is built into this scene while you fly toward it; crossing puts the city away and shows the Coast, round the same you
    const grounds = groundsOf.get(hub.world) ?? null;
    let coastNow: CoastGuest | null = null, garden: GardenGuest | null = null, gone = false;
    let place: WorldPlace = 'city', away = false, gardenUntil = Infinity;
    const guestAt = (p: WorldPlace): CoastGuest | GardenGuest | null => (p === 'coast' ? coastNow : p === 'sanctuary' ? garden : null);
    const building = new Set<WorldPlace>(), fails = new Map<WorldPlace, number>();
    /** Step 4: the Sanctuary's island, where its door is open; else the city and the Coast. */
    const places = openPlaces(sanctuaryDoorOn());
    // lane/world-integrate (world.seams): one memory budget over every place that stands in this scene
    const budget = grounds ? new WorldBudget(tier === 'mobile' ? 'mobile' : 'desktop') : null;
    const heldMb = (): number => { let b = 0; for (const t of ctx.scene.getEngine().getLoadedTexturesCache()) if (t.width) b += gpuTextureBytes(t); return b / 1048576; };
    const letGo = (id: GuestId): void => { if (id === place) return; if (id === 'coast') { coastNow?.dispose(); coastNow = null; } else { garden?.dispose(); garden = null; gardenUntil = Infinity; } budget?.gone(id); };
    let budgetSec = 0;
    const tendBudget = (dt: number): void => { if (!budget || (budgetSec += dt) < 2) return; budgetSec = 0; const out = budget.tend(heldMb(), host.tSec, place); if (out && !building.has(out)) letGo(out); };
    /** The plane's ways: never the Sanctuary's garden, which has nowhere to land (assumption). */
    const flown = openPlaces(false);
    if (strips) plane!.hugs = true;
    if (strips) plane!.sides = openSides(hub.world.source.bounds!, 'city', flown);
    // lane/world-integrate (world.seams): what of the city was never on a screen yet is drawn once out of sight before you are back in it (core/firstDraw)
    let homeward: 'no' | 'on' | 'done' = grounds ? 'no' : 'done', homeFrom = 0;
    const comeHome = (): boolean => {
      if (homeward === 'no') { homeward = 'on'; homeFrom = host.tSec; void firstDrawsOf(ctx.scene).add([...hub.root.getChildMeshes(false), ...view.root.getChildMeshes(false)]).then(() => { homeward = 'done'; }); }
      return homeward === 'done' || host.tSec - homeFrom > HOME_WAIT_SEC;
    };
    // lane/world-on: a place you are not in sleeps (core/placeSleep): no frame goes through its meshes. One you are heading for is awake again before
    // you are there, so that the engine readies its shaders as it did when the place was only switched off
    const sleep = grounds ? mountPlaceSleep(ctx.scene) : null, wantedAt = new Map<WorldPlace, number>();
    const tuckIn = (): void => { sleep?.rest((Object.keys(places) as WorldPlace[]).flatMap((p): TransformNode[] => (p === place || host.tSec - (wantedAt.get(p) ?? -Infinity) < AWAKE_AHEAD_SEC ? [] : p === 'city' ? [hub.root, view.root] : guestAt(p) ? [guestAt(p)!.root] : []))); };
    const nextFrame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
    // the Coast's water, from the city's shore on: made while the city loads (its shader cost a flight 70 ms on the phone profile), seen from your first flight
    const strait: StraitSea | null = grounds ? (() => { const mood = ctx.lights?.mood ?? 'goldenHour', L = MOODS[mood] ?? MOODS.goldenHour; const q = throughSteps(straitSteps(ctx.scene, view.root, oceanLightFor(mood, L.sunDir, L.sun, tier))); try { q.mesh.isReady(true); } catch { /* made when it is first drawn */ } return q; })() : null;
    const straitFrame = (dt: number): void => { if (strait && (host.player.state === 'flight' || (strips && plane!.mode === 'air'))) strait.show(); strait?.frame(dt); };
    const seamEnd = grounds ? new Seam<WorldPlace>('city', host, ctx.scene, ctx.camera, ctx.camDirector, null, {
      at: () => place,
      want: (to) => {
        wantedAt.set(to, host.tSec);
        if (to === 'sanctuary') gardenUntil = Infinity;
        if (budget && to !== 'city') { budget.touch(to, host.tSec); if (!guestAt(to) && !building.has(to)) { const out = budget.before(to, heldMb(), host.tSec, place); if (out) letGo(out); } }   // lane/world-integrate
        if (to === 'city') comeHome();
        if (to === 'city' || guestAt(to) || building.has(to) || gone || (fails.get(to) ?? 0) >= 2) return;
        building.add(to);
        const made = to === 'coast' ? import('./CoastZoneMode').then((m) => m.mountCoastGuest(ctx, host, nextFrame, hub.rider ?? null, () => !!wing?.here)).then((g) => { if (gone) g?.dispose(); else coastNow = g; })
          : import('./SanctuaryMode').then((m) => m.mountGardenGuest(ctx, host, nextFrame)).then((g) => { if (gone) g?.dispose(); else garden = g; });
        void made.catch((e) => { fails.set(to, (fails.get(to) ?? 0) + 1); console.warn(`[WORLD] ${to} could not be built in the city`, e); }).finally(() => { building.delete(to); });
      },
      ...(strips ? { cloudBase: true, craft: { ways: () => (plane!.mode === 'air' ? flown : null), shift: (d) => plane!.shift(d), leave: () => { if (plane!.flown) plane!.getOut(); } } } : {}),
      ready: (to) => (to === 'city' ? comeHome() : !!guestAt(to)),
      broken: (to) => to !== 'city' && !guestAt(to) && (fails.get(to) ?? 0) >= 2,
      landing: (to) => (to === 'city' ? (place === 'sanctuary' ? gateSpawn() : boatReturnSpawn()) : guestAt(to)!.landing),
      change: (to, d) => {
        hub.rider?.body.position.addInPlaceFromFloats(d.x, d.y, d.z);
        if (place === 'city') save();
        wing?.shift(d);
        if (strips) { if (plane!.flown) plane!.shift(d); plane!.standAt(to === 'city' ? SKYFIELD_STRIP : to === 'coast' ? COAST_STRIP : null); }
        if (to === 'sanctuary') wing?.sendAway();   // it lives there: in the garden it is one of the garden's own
        guestAt(place)?.show(false);
        if (place === 'sanctuary') gardenUntil = 1.5;   // let go a moment after you have left: it reads your partner and its care afresh each visit
        place = to; away = to !== 'city';
        const g = guestAt(to), src = g?.source ?? null;
        grounds.use(src);
        traverseOf(host)?.setPlace(src ? { id: to, source: src } : null);   // lane/world-integrate
        host.world.bounds = (src ? src.bounds : hub.world.source.bounds) ?? null;
        hub.root.setEnabled(!away); view.root.setEnabled(!away);
        g?.show(true); guestNow = g; wantedAt.clear(); tuckIn();
        if (strips) { plane!.sides = to === 'sanctuary' ? null : openSides(host.world.bounds!, to, flown); planeView!.frame(0, host.player.pos); }
        wingView?.frame(0, 0);   // beside you in this very frame, not the next
      },
    }, places) : null;
    /** Home from the garden: beside its gate in Stormside. */
    const gateSpawn = (): { pos: { x: number; y: number; z: number }; yaw: number } => { const q = cityDoorById('sts.gardengate')!; return { pos: { x: q.back[0], y: 0, z: q.back[1] }, yaw: Math.atan2(q.face[0] - q.back[0], q.face[1] - q.back[1]) + Math.PI }; };
    const wingView = wing ? mountWingView(ctx.scene, everywhere ?? view.root, wing, hub.rider ?? null) : null;
    // lane/city-c10 (city.presence 0 = nothing constructed): the party's figures and this page's place
    const together = cityPresenceOn() ? mountCityTogether(ctx.scene, view.root, { tier, player: host.player, groundY: (x, z) => hub.world.source.groundY(x, z) ?? 0, inRoom: () => !!rooms?.inside(), quiet: () => quiet && inPark(host.player.pos.x, host.player.pos.z), ride: () => rideUi.getSnapshot().ride, ...(friendsAirOn() ? { air: () => airOf(travelUi.getSnapshot().way, !host.player.grounded, host.player.pos.y) } : {}) }) : null;
    // lane/city-c7: the grey grade per place, through env-restore's mount (the hub mounts it after this, via CITY_EXTENSION.life)
    const R = restoreRule(readDeviceStory());
    cityLifeIn = restoreDrawn(R) ? { at: () => host.player.pos, sources: cityDrainSources(doors, R.preview ?? 0), cores: coreSpots(citySpots(doors)) } : null;
    // `?city.life=` alone (world.lifeOn off, no ?world.life=): the hub mounts no life, so the preview mounts its own
    let ownLife: WorldLife | null = cityLifeIn && !lifeWanted() ? mountLife(ctx.scene, ctx.lights, cityLifeSpec({ id: 'venice', level: () => 1 }, cityLifeIn, false)) : null;
    cityUi.reset();
    view.stream(host.player.pos.x, host.player.pos.z);
    sports?.stream(host.player.pos.x, host.player.pos.z);   // lane/city-c5
    edges?.stream(host.player.pos.x, host.player.pos.z);   // lane/city-c6
    rv?.stream(host.player.pos.x, host.player.pos.z);
    life?.stream(host.player.pos.x, host.player.pos.z);   // lane/city-c8
    two?.stream(host.player.pos.x, host.player.pos.z);   // lane/city-c9
    const save = (): void => {
      if (away) return;   // lane/travel: over the Coast: the city keeps the place you left it at
      const r = rooms?.savePos() ?? home?.savePos() ?? street?.savePos() ?? hollows?.savePos() ?? null;   // lane/city-c4a: inside a room, the door's way back (never the bay)
      const p = r ?? host.player.pos;
      if (M.lastSaved && Math.hypot(M.lastSaved.x - p.x, M.lastSaved.z - p.z) < 0.5) return;
      M.lastSaved = { x: p.x, z: p.z };
      writeSavedPos({ x: p.x, z: p.z, yaw: r ? r.yaw : host.player.facingYaw, t: Date.now() });
    };
    const onHide = (): void => { try { if (document.visibilityState === 'hidden') save(); } catch { /* fine */ } };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onHide);
    const travel = (id: string): boolean => {
      const s = stopById(id);
      if (!s) return false;
      // the movement sim's own warp (A2's substitution spot): put on the ground there, once (adventure/movement applyWarp)
      host.player.warp = { x: s.at[0], y: 0, z: s.at[1] };
      host.player.facingYaw = faceYaw(s.at, s.look);
      ctx.camDirector.snapTo(new Vector3(s.at[0], 0, s.at[1]), new Vector3(s.look[0], 0, s.look[1]));
      view.stream(s.at[0], s.at[1]);
      sports?.stream(s.at[0], s.at[1]);   // lane/city-c5
      edges?.stream(s.at[0], s.at[1]);   // lane/city-c6
      rv?.stream(s.at[0], s.at[1]);   // lane/city-c7
      life?.stream(s.at[0], s.at[1]);   // lane/city-c8
      two?.stream(s.at[0], s.at[1]);   // lane/city-c9
      return true;
    };
    // PROBES ONLY (dev, or an agent run on a loopback host): fast travel, where you are, what streams
    const seam = devOrAgentHooks() && typeof window !== 'undefined' ? {
      stops: () => CITY_STOPS.map((s) => s.id),
      // lane/city-c2: the walk-ups by id (the probes walk to a door's or an arch's ring)
      spots: () => [...citySpots(doors), ...two0.spots, ...(rooms?.spots() ?? []), ...(home?.spots() ?? []), ...(street?.spots() ?? []), ...(hollows?.spots() ?? []), ...(storeDoor?.spots() ?? [])].map((q) => ({ id: q.id, x: q.at[0], z: q.at[1] })),   // lane/city-c4a: and the open room's two
      travel,
      walkToPoint: (x: number, z: number) => (window as unknown as { __VENICE__?: { walkToPoint(x: number, z: number): void } }).__VENICE__?.walkToPoint(x, z),
      state: () => ({ x: host.player.pos.x, z: host.player.pos.z, y: host.player.pos.y, district: cityDistrictAt(host.player.pos.x, host.player.pos.z)?.id ?? null, stream: view.stats(), sports: sports?.stats() ?? null, life: life?.stats() ?? null, edges: edges?.stats() ?? null, venice: hub.root.isEnabled(false), room: rooms?.inside() ?? null, cull: cull?.stats() ?? null, restore: rv?.stats() ?? null, two: two?.stats() ?? null, together: together?.stats() ?? null, home: home?.stats() ?? null, street: street?.stats() ?? null, hollow: hollows?.stats() ?? null }),   // lane/homes-cities: home
     //   // lane/city-c10: together   // lane/city-cull: and the cull's count; lane/city-c7: restore
      ground: (x: number, z: number) => hub.world.source.groundY(x, z),
      plane: () => plane,   // lane/travel: the cost probe puts it over the dearest stop
    } : null;
    if (seam) (window as unknown as { __CITY__?: unknown }).__CITY__ = seam;
    return {
      get away() { return away; },
      get peaceful() { return place === 'sanctuary'; },
      get pad() { return place === 'coast' ? coastNow?.pad ?? null : null; },   // lane/world-integrate
      ...(home ? { input: (e: Parameters<CityHome['input']>[0]) => (away ? place === 'coast' && !!coastNow?.homeInput?.(e) : home.input(e)) } : {}),   // lane/homes-cities; lane/world-integrate: the home you are at
      frame(dt: number) {
        tendBudget(dt);   // lane/world-integrate
        tuckIn();
        if (garden && place !== 'sanctuary' && gardenUntil !== Infinity && (gardenUntil -= dt) <= 0) { garden.dispose(); garden = null; gardenUntil = Infinity; }
        if (away) { finds?.rest(); if (strips) planeView!.frame(dt, host.player.pos); wingView?.frame(dt, Math.hypot(host.player.vel.x, host.player.vel.z)); guestAt(place)?.frame(dt); seamEnd?.frame(dt); return; }   // lane/travel (world.seams)
        const ask = cityUi.takeTravel();
        if (ask) travel(ask);
        const p = host.player.pos;
        view.stream(p.x, p.z);
        if (quiet) view.setFar(!inPark(p.x, p.z));
        if (sports) { if (quiet) sports.setOn(!inPark(p.x, p.z)); sports.stream(p.x, p.z); }   // lane/city-c5
        if (edges) { if (quiet) edges.setOn(!inPark(p.x, p.z)); edges.stream(p.x, p.z); }   // lane/city-c6
        if (rv) { if (quiet) rv.setOn(!inPark(p.x, p.z)); rv.stream(p.x, p.z); }   // lane/city-c7
        ownLife?.update(dt);   // lane/city-c7: the ?city.life= preview's own mount
        if (life) { if (quiet) life.setOn(!inPark(p.x, p.z)); life.stream(p.x, p.z); life.frame(dt, p.x, p.z); if (cityUi.lifePaint && cityUi.lifePaint !== lifePainted) { lifePainted = cityUi.lifePaint; life.setPaint(cityUi.lifePaint); } }   // lane/city-c8
        react?.frame(dt);   // quality pass 13
        events?.frame(dt);   // quality pass 15
        worldAudio?.frame(dt);   // quality pass 28
        const roof = indoors(); if (roof !== wasIn) { if (roof) rodeIn = rideUi.getSnapshot().ride === 'board'; else rideAgain = rodeIn ? 6 : 0; wasIn = roof; }   // lane/homes-cities: you step off your board at a door, and it is under you again outside
        if (rideAgain > 0 && !roof) { rideAgain = rideUi.getSnapshot().ride === 'board' ? 0 : rideAgain - dt; if (rideAgain > 0 && rideUi.getSnapshot().boardOk) rideUi.request('board'); }
        if (two) { if (quiet) two.setOn(!inPark(p.x, p.z)); two.stream(p.x, p.z); two.frame(dt, p.x, p.z); }   // lane/city-c9
        together?.frame(dt);   // lane/city-c10
        planeView?.frame(dt, p);   // lane/travel
        if (finds) {
          const under = !!rooms?.inside() || indoors();
          if (under) finds.rest();
          const f = under ? null : finds.frame(p, host.player.state === 'flight' || !!plane?.flown || !!wing?.carrying);
          if (f) SoundKit.play('score', { pitch: f.kind === 'roof' ? 1.3 : 1.6, volume: 0.35 });   // the Coast's sea glass sounds the same
          findsView!.frame(dt, p);
        }
        wingView?.frame(dt, Math.hypot(host.player.vel.x, host.player.vel.z));
        if (streamOn) {   // Venice unloads by distance like every other district (its root holds the courts, dressing, sea and life)
          const d = distToRect(p.x, p.z, park), shown = hub.root.isEnabled(false);
          if (shown && d > VENICE_HIDE_M) hub.root.setEnabled(false);
          else if (!shown && d < VENICE_SHOW_M) hub.root.setEnabled(true);
        }
        const cam = ctx.scene.activeCamera?.position;
        view.frame(cam?.x ?? p.x, cam?.z ?? p.z);
        cull?.frame(cam?.x ?? p.x, cam?.z ?? p.z, !inPark(p.x, p.z));   // lane/city-cull
        M.districtSec += dt;
        if (M.districtSec >= 0.25) { M.districtSec = 0; cityUi.setDistrict(cityDistrictAt(p.x, p.z)?.id ?? null); }
        M.saveSec += dt;
        if (M.saveSec >= CITY_SAVE_EVERY_S) { M.saveSec = 0; save(); }
        if (home) { if (quiet) home.setOn(!inPark(p.x, p.z)); home.frame(dt); }   // lane/homes-cities: after the play camera, so the build camera has the last word
        if (street) { if (quiet) street.setOn(!inPark(p.x, p.z)); street.frame(dt, p.x, p.z, p.y); }   // lane/homes-cities
        if (storeDoor) { if (quiet) storeDoor.setOn(!inPark(p.x, p.z)); storeDoor.frame(dt, p.x, p.y, p.z); }   // lane/homes-cities
        hollows?.frame(dt, p.x, p.y, p.z);   // lane/homes-cities
        rooms?.frame();   // lane/city-c4a: the page's asks to go in or out; a fast travel from inside closes the room
        straitFrame(dt);
        if (strips || !plane?.flown) seamEnd?.frame(dt);   // lane/travel (world.seams): last: after it you may be over the Coast
      },
      // lane/city-c4a: inside a room, its two rings; else the city's walk-ups
      spot: (x: number, z: number, dt: number) => { if (host.player.state === 'flight') { M.walkups.step(dt, NOWHERE, NOWHERE); return null; } if (!rooms?.inside()) { const h = home?.spot(x, z, dt) ?? street?.spot(x, z, dt) ?? hollows?.spot(x, z, dt) ?? storeDoor?.spot(x, z, dt) ?? null; if (h || indoors()) return h; } const r = rooms?.spot(x, z, dt); const up = !atStreetDoor(host.player); return r === undefined ? M.walkups.step(dt, up ? NOWHERE : x, up ? NOWHERE : z) : r; },   // lane/homes-cities: the things of your home and a building's keeper first
      plane, wing,   // lane/travel
      dispose() {
        save();
        home?.dispose(); street?.dispose(); hollows?.dispose(); storeDoor?.dispose();   // lane/homes-cities
        if (plane) host.movement.setCarrier(null);
        lean.dispose(); finds?.dispose(); findsView?.dispose(); planeView?.dispose(); wingView?.dispose(); everywhere?.dispose(); wingNow = null; gone = true; sleep?.dispose(); seamEnd?.dispose(); strait?.dispose(); coastNow?.dispose(); coastNow = null; garden?.dispose(); garden = null; guestNow = null;   // lane/travel
        rooms?.dispose();   // lane/city-c4a
        cull?.dispose();   // lane/city-cull
        rv?.dispose(); unmountLife(ctx.scene, ownLife); ownLife = null; cityLifeIn = null;   // lane/city-c7
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onHide);
        if (seam && (window as unknown as { __CITY__?: unknown }).__CITY__ === seam) delete (window as unknown as { __CITY__?: unknown }).__CITY__;
        cityUi.reset();
        sports?.dispose();   // lane/city-c5
        dressKit?.dispose();   // quality pass 10

        edges?.dispose();   // lane/city-c6
        worldAudio?.dispose();   // quality pass 28 (reads the events and the people: before them)
        events?.dispose(); unlinkLiving();   // quality pass 15
        react?.dispose();   // quality pass 13 (before the people it poses)
        life?.dispose();   // lane/city-c8
        two?.dispose(); lifeTwoNow = null;   // lane/city-c9
        together?.dispose();   // lane/city-c10
        rich?.dispose();
        view.dispose();
      },
    };
  },
};

export const CityMode = makeHubMode(CITY_EXTENSION);
