import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { mountAgentYard, rosterKeyOf } from './AgentYard';
import { isFrozen } from './agentPose';
import type { FleetSurvey } from '@/lib/agents/survey';

/**
 * THE LIVE REFRESH, MEASURED ON A REAL SCENE (NullEngine, no GPU).
 *
 * The point of a refresh is that it moves bodies WITHOUT rebuilding them, so these check the two things that could
 * silently go wrong: that a state change actually reaches the body, and that an agent whose work goes quiet drops
 * back to offline and freezes — the yard's one load-bearing rule has to survive a refresh, not just a reload.
 */
/**
 * Node has no OffscreenCanvas, which DynamicTexture asks the engine for, so the nameplates cannot be drawn here.
 * This supplies the capability the runner lacks; it does NOT stand in for the code under test. `plate()` and
 * `repaint()` still run for real — the drawing simply goes nowhere, and whether a plate reads is measured on real
 * pixels in a real browser by scripts/probes/agent-yard/shot.mts.
 */
const ctx2d = () => new Proxy({}, {
  get: (_t, k) => (k === 'canvas' ? { width: 1, height: 1 } : () => undefined),
  set: () => true,
});
class StubCanvas {
  constructor(public width: number, public height: number) {}
  getContext() { return ctx2d(); }
}
(globalThis as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas ??= StubCanvas;

const NOW = Date.parse('2026-12-28T12:00:00Z');
const scene = () => new Scene(new NullEngine());

const survey = (facts: FleetSurvey['facts'], lanes: FleetSurvey['laneWorkers'] = []): FleetSurvey => ({
  takenMs: NOW, against: 'lane/finish-release', facts, laneWorkers: lanes, notes: [],
});

const busy = { id: 'builder', branch: 'hub/a', lastCommitMs: NOW - 60_000, lastSubject: 'real work', ahead: 1, behind: 0 };
const quiet = { id: 'builder' };

describe('the yard refreshes in place', () => {
  it('moves a body from working to offline when its work disappears, and reports the move', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const before = y.members.find((m) => m.def.id === 'builder')!;
    expect(before.state).toBe('working');

    const r = y.refresh(survey([quiet]), NOW);
    expect(before.state).toBe('offline');                       // the same member object, moved in place
    expect(r.moved).toContainEqual({ name: 'Builder', from: 'working', to: 'offline' });
    expect(r.counts.working).toBe(0);
    y.dispose();
  });

  it('an agent that goes quiet is FROZEN again, not left mid-animation', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    expect(isFrozen('working')).toBe(false);
    y.refresh(survey([quiet]), NOW);
    const m = y.members.find((x) => x.def.id === 'builder')!;
    expect(isFrozen(m.state)).toBe(true);
    y.dispose();
  });

  it('rebuilds nothing: the same bodies stand there, and the draw count does not creep', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const bodies = y.members.map((m) => m.body);
    const draws = y.draws;
    for (let i = 0; i < 5; i += 1) y.refresh(survey([i % 2 ? busy : quiet]), NOW);
    expect(y.members.map((m) => m.body)).toEqual(bodies);
    expect(y.draws).toBe(draws);
    y.dispose();
  });

  it('a quiet tick moves nobody', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    expect(y.refresh(survey([busy]), NOW).moved).toEqual([]);
    y.dispose();
  });

  it('the roster key changes when a lane comes or goes, so the caller knows to rebuild', () => {
    const lane = { id: 'lane:x', name: 'x', facts: { id: 'lane:x', branch: 'lane/x', lastCommitMs: NOW - 1000, ahead: 1, behind: 0 } };
    expect(rosterKeyOf(survey([busy]))).not.toBe(rosterKeyOf(survey([busy], [lane])));
    expect(rosterKeyOf(survey([busy]))).toBe(rosterKeyOf(survey([quiet])));
  });

  it('a refresh with no survey at all stands everyone down rather than keeping a stale yard alive', () => {
    const y = mountAgentYard(scene(), survey([busy]), NOW);
    const r = y.refresh(null, NOW);
    expect(r.counts.working).toBe(0);
    expect(y.members.every((m) => isFrozen(m.state))).toBe(true);
    y.dispose();
  });
});
