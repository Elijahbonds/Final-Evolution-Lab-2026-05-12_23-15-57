// lane/city-finish: the rooms of Evolution Hall's wings and of the Nexus Classroom and Help Desk (cityHouseRooms) — on C4a's kit,
// behind the doors the house switches build; the places that need publishing and the Help Desk's queue stay "opening soon".
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOUSE_ROOMS, houseRoomDoors, houseRoomOf } from './cityHouseRooms';
import { DOORS_ALL } from './cityDoors';
import { houseCardById } from './cityServiceLinks';
import { roomGeometry } from './interior/roomView';

const ALL = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true };

describe('the house rooms (city.houseRooms)', () => {
  it('Evolution Hall and its wings and the Nexus Classroom and Help Desk; never a place that needs publishing or opens soon', () => {
    expect(Object.keys(HOUSE_ROOMS).sort()).toEqual(['ev.hall', 'ev.print', 'ev.teachers', 'ev.walls', 'nx.classroom', 'nx.helpdesk']);
    for (const id of ['nx.buildfloor', 'nx.ideawall', 'nx.library', 'nx.launchpad', 'nx.arcade', 'nx.jamstage', 'nx.lobby', 'ev.madeby', 'ev.voices', 'ev.kiosks']) expect(houseRoomOf(id), id).toBeUndefined();
    for (const id of Object.keys(HOUSE_ROOMS)) { expect(HOUSE_ROOMS[id].id).toBe(id); expect(houseCardById(id)?.soon, id).toBeUndefined(); }
    // the Help Desk's drop-in queue needs storage: its card still says it comes later, and no queue is built
    expect(houseCardById('nx.helpdesk')!.note).toMatch(/drop-in queue comes later/);
  });

  it('only behind a door the switches build: the Nexus rooms need city.nexus, the hall\'s need city.cards; each comes out at its door', () => {
    expect(houseRoomDoors(ALL).map((d) => d.id).sort()).toEqual(Object.keys(HOUSE_ROOMS).sort());
    expect(houseRoomDoors({ ...ALL, nexus: false }).some((d) => d.id.startsWith('nx.'))).toBe(false);
    expect(houseRoomDoors({ ...ALL, cards: false }).some((d) => d.id.startsWith('ev.'))).toBe(false);
    for (const d of houseRoomDoors(ALL)) expect(Math.hypot(d.back[0] - d.face[0], d.back[1] - d.face[1]), d.id).toBeGreaterThan(1);
  });

  it('one mesh each, no texture, no file (the kit\'s own view); the page offers "Go inside" only behind the switch', () => {
    for (const spec of Object.values(HOUSE_ROOMS)) expect(roomGeometry(spec).indices.length % 3).toBe(0);
    const src = readFileSync('lib/adventure/city/cityHouseRooms.ts', 'utf8');
    expect(src).not.toMatch(/Texture|SceneLoader|\.glb|\.png|\.jpg/);
    const stage = readFileSync('app/play/city/stage.tsx', 'utf8');
    expect(stage).toMatch(/const canEnterHouse = !!svc && !inRoom && houseRoomsOn && !!houseRoomOf\(svc\.id\);/);
    expect(readFileSync('lib/babylon/modes/CityMode.ts', 'utf8')).toMatch(/\.\.\.\(cityHouseRoomsOn\(\) \? houseRoomDoors\(doors\) : \[\]\)/);
  });
});
