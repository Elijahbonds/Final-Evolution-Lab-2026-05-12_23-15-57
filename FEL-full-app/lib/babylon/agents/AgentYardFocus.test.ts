import { describe, expect, it } from 'vitest';
import { installStubCanvas } from '@/lib/testing/stubCanvas';
import { NullEngine, Scene } from '@babylonjs/core';
import { mountAgentYard } from './AgentYard';
import { FOCUS_DISTANCE_M } from './agentFocus';
import { sortYardRows } from '@/lib/agents/yardSort';
import type { FleetSurvey } from '@/lib/agents/survey';

/**
 * CLICKING A BODY, AND ORDERING THE READOUT — on a real scene (NullEngine, no GPU).
 *
 * agentFocus.test.ts measures the arithmetic and the parent-walk on plain objects. These measure the same two
 * things against BABYLON's own nodes, which is where the assumption actually lives: that a pick landing on a baked
 * mesh, a desk or a nameplate climbs to the right agent, and that the camera the yard hands back is in front of the
 * body it was asked about. An assumption about a parent chain is worth nothing until it is run on the real chain.
 */
installStubCanvas();

const NOW = Date.parse('2026-12-29T06:00:00Z');
const scene = () => new Scene(new NullEngine());
const survey = (facts: FleetSurvey['facts'], lanes: FleetSurvey['laneWorkers'] = []): FleetSurvey => ({
  takenMs: NOW, against: 'lane/finish-release', facts, laneWorkers: lanes, notes: [],
});
const busy = { id: 'builder', branch: 'hub/a', lastCommitMs: NOW - 60_000, lastSubject: 'real work', ahead: 1, behind: 0 };

describe('a pick climbs to the agent that owns it', () => {
  it('every mesh a body is made of answers for that body', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const m = y.members.find((x) => x.def.id === 'builder')!;
    for (const mesh of m.body.meshes) {
      expect(y.memberOfPick(mesh)?.def.id).toBe('builder');
    }
  });

  it('the nameplate answers for its agent too — it hangs off the same root', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const m = y.members.find((x) => x.def.id === 'builder')!;
    const plate = m.body.root.getChildMeshes().find((c) => c.name.includes('plate'));
    expect(plate, 'a body should carry a nameplate').toBeTruthy();
    expect(y.memberOfPick(plate)?.def.id).toBe('builder');
  });

  it('two bodies never answer for each other', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    for (const m of y.members.slice(0, 6)) {
      expect(y.memberOfPick(m.body.meshes[0])?.def.id).toBe(m.def.id);
    }
  });

  it('a click on nothing, or on the ground, is null — never the nearest body', () => {
    const s = scene();
    const y = mountAgentYard(s, survey([busy]), NOW);
    expect(y.memberOfPick(null)).toBeNull();
    expect(y.memberOfPick(undefined)).toBeNull();
    const ground = s.meshes.find((me) => me.name.includes('yard_floor'));
    expect(ground, 'the yard should have a floor').toBeTruthy();
    expect(y.memberOfPick(ground)).toBeNull();
  });
});

describe('where the camera goes when you click someone', () => {
  it('stands the focus distance in front of the body it was asked about', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const m = y.members.find((x) => x.def.id === 'builder')!;
    const v = y.focusOn('builder')!;
    expect(v).toBeTruthy();
    const dx = v.from[0] - m.station.at[0];
    const dz = v.from[2] - m.station.at[1];
    expect(Math.hypot(dx, dz)).toBeCloseTo(FOCUS_DISTANCE_M, 6);
    expect(v.at[0]).toBeCloseTo(m.station.at[0], 6);
    expect(v.at[2]).toBeCloseTo(m.station.at[1], 6);
  });

  it('looks above the ground, not at its feet', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const v = y.focusOn('builder')!;
    expect(v.at[1]).toBeGreaterThan(0.8);
    expect(v.from[1]).toBeGreaterThan(v.at[1]);
  });

  it('an id nobody here has is null, not a camera pointed at the origin', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    expect(y.focusOn('nobody-by-that-name')).toBeNull();
    expect(y.focusOn('')).toBeNull();
  });

  it('every agent standing in the yard can be focused', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    for (const m of y.members) expect(y.focusOn(m.def.id), m.def.id).not.toBeNull();
  });
});

describe('the readout can be re-ordered without disturbing the yard', () => {
  it('sorting the members leaves every body exactly where it stands', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const places = y.members.map((m) => [m.def.id, m.station.at[0], m.station.at[1]] as const);
    sortYardRows(y.members.map((m) => ({ name: m.def.name, state: m.state, lastMs: m.lastMs })), 'state');
    expect(y.members.map((m) => [m.def.id, m.station.at[0], m.station.at[1]] as const)).toEqual(places);
  });

  it('a member carries the timestamp that "last worked" sorts on, and offline ones carry none', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    expect(y.members.find((m) => m.def.id === 'builder')!.lastMs).toBe(NOW - 60_000);
    const quiet = y.members.find((m) => m.state === 'offline');
    expect(quiet, 'most of the fleet has landed nothing').toBeTruthy();
    expect(quiet!.lastMs).toBeUndefined();
  });

  it('a refresh keeps that timestamp current', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    y.refresh(survey([{ ...busy, lastCommitMs: NOW - 5_000 }]), NOW);
    expect(y.members.find((m) => m.def.id === 'builder')!.lastMs).toBe(NOW - 5_000);
    y.refresh(survey([{ id: 'builder' }]), NOW);
    expect(y.members.find((m) => m.def.id === 'builder')!.lastMs).toBeUndefined();
  });
});
