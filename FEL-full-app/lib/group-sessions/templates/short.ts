// lib/group-sessions/templates/short.ts — GROUP-SESSIONS (2026-12-26): an eleven-minute session with every kind of
// segment in it, for the tests and for a quick look in the dev harness. NOT a session anyone is offered.
//
// Two blocks of different sizes (four stations, then three), two rounds and two sets in the first, every way of scoring
// (camera, jump, coach, not scored), a break between them, then a camera test and a camera finisher.
import { PLACEHOLDER, type SessionTemplate } from '../template';
import { STATION_CIRCUIT } from './stationCircuit';

const [strength, skill] = STATION_CIRCUIT.parts;
const st = (id: string) => [...strength.stations, ...skill.stations].find((s) => s.id === id)!;

export const SHORT_SESSION: SessionTemplate = {
  id: 'short-session',
  name: 'Short session',
  parts: [
    { ...strength, stations: [st('squat'), st('pushup'), st('hinge'), st('climbers')], rounds: 2, setsPerStation: 2, workSec: 40, restSec: 20, rotateSec: 30, roundBreakSec: 60 },
    { ...skill, stations: [st('lunge'), st('jump'), st('broad')], rounds: 1, setsPerStation: 1, workSec: 30, restSec: 0, rotateSec: 20, roundBreakSec: 0 },
  ],
  countInSec: 10,
  partBreakSec: 30,
  test: { stationId: 'squat', seconds: 60 },
  finisher: { stationId: 'pushup', seconds: 60 },
  voice: [{ id: 'welcome', when: 'welcome', text: PLACEHOLDER, audioUrl: null }],
};
