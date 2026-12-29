import { describe, expect, it } from 'vitest';
import { STATE_COLOUR, type AgentState } from '@/lib/agents/agentState';
import { FLEET } from '@/lib/agents/fleet';
import { isFrozen, phaseOf, poseAt, type Pose } from './agentPose';
import { AGENT_H, BADGE_OF, agentShape, deskShape, hexSat, hslHex, shapeTopY } from './agentShape';

const STATES: AgentState[] = ['working', 'review', 'blocked', 'idle', 'offline'];
const keys: (keyof Pose)[] = ['torsoPitch', 'headPitch', 'headYaw', 'armL', 'armR', 'armIn', 'bob'];

describe('poseAt', () => {
  it('freezes an offline agent: not one number moves with time', () => {
    // THE RULE: an agent this repository cannot see must never look busy.
    const a = poseAt('offline', 0), b = poseAt('offline', 137.5), c = poseAt('offline', 9999, 3.1);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('freezes a blocked agent too: it is stopped, not typing', () => {
    expect(poseAt('blocked', 50)).toEqual(poseAt('blocked', 0));
  });

  it('moves a working agent\u2019s hands', () => {
    const over = Array.from({ length: 40 }, (_, i) => poseAt('working', i * 0.08).armL);
    expect(Math.max(...over) - Math.min(...over)).toBeGreaterThan(0.2);
  });

  it('puts a working agent\u2019s hands at the desk and a review agent\u2019s at its sides', () => {
    expect(poseAt('working', 0).armL).toBeLessThan(-1);
    expect(poseAt('review', 0).armL).toBeGreaterThan(-0.5);
  });

  it('folds a blocked agent\u2019s arms and drops its head', () => {
    const b = poseAt('blocked', 0);
    expect(b.armIn).toBeGreaterThan(poseAt('working', 0).armIn);
    expect(b.headPitch).toBeGreaterThan(0.2);
  });

  it('slumps an offline agent further forward than an idle one', () => {
    expect(poseAt('offline', 0).torsoPitch).toBeGreaterThan(poseAt('idle', 0).torsoPitch);
    expect(poseAt('offline', 0).headPitch).toBeGreaterThan(poseAt('idle', 0).headPitch);
  });

  it('breathes an idle agent and nothing more', () => {
    const over = Array.from({ length: 60 }, (_, i) => poseAt('idle', i * 0.3));
    const bobs = over.map((p) => p.bob);
    expect(Math.max(...bobs) - Math.min(...bobs)).toBeGreaterThan(0.01);
    for (const p of over) { expect(p.headYaw).toBe(0); expect(p.torsoPitch).toBe(0); }
  });

  it('gives every state a finite pose on every joint', () => {
    for (const s of STATES) for (const k of keys) {
      expect(Number.isFinite(poseAt(s, 1.7, 0.4)[k]), `${s}.${k}`).toBe(true);
    }
  });

  it('keeps every joint inside a sane range, so no body breaks', () => {
    for (const s of STATES) for (let t = 0; t < 10; t += 0.13) {
      const p = poseAt(s, t, 1.1);
      expect(Math.abs(p.torsoPitch), s).toBeLessThan(0.9);
      expect(Math.abs(p.headPitch), s).toBeLessThan(0.9);
      expect(Math.abs(p.armL), s).toBeLessThan(2);
      expect(Math.abs(p.bob), s).toBeLessThan(0.1);
    }
  });
});

describe('isFrozen', () => {
  it('names exactly the states that never move', () => {
    for (const s of STATES) {
      const frozen = poseAt(s, 0).bob === poseAt(s, 1.9).bob && poseAt(s, 0).armL === poseAt(s, 1.9).armL
        && poseAt(s, 0).headYaw === poseAt(s, 1.9).headYaw;
      expect(isFrozen(s), s).toBe(frozen);
    }
  });
});

describe('phaseOf', () => {
  it('is the same every run for the same id', () => {
    expect(phaseOf('gameplay')).toBe(phaseOf('gameplay'));
  });

  it('spreads different agents apart', () => {
    const ids = ['lead', 'gameplay', 'art-3d', 'qa', 'builder', 'ops'];
    expect(new Set(ids.map(phaseOf)).size).toBeGreaterThan(4);
  });
});

describe('agentShape', () => {
  it('builds a body of the right height from primitives only', () => {
    const s = agentShape(200, 'ring', '#22c55e');
    expect(s.solids.length).toBeGreaterThan(6);
    for (const p of s.solids) expect(['box', 'sphere', 'cyl', 'cone']).toContain(p.kind);
    // measured from the shape itself, not re-added by hand
    expect(shapeTopY(s)).toBeCloseTo(AGENT_H, 2);
  });

  it('stands every badge\u2019s body at the same height', () => {
    for (const badge of ['ring', 'bar', 'shield', 'wedge', 'spindle'] as const) {
      expect(shapeTopY(agentShape(90, badge, '#fff')), badge).toBeCloseTo(AGENT_H, 2);
    }
  });

  it('seats the head on the torso instead of inside it', () => {
    const s = agentShape(200, 'ring', '#22c55e');
    const hips = s.nodes.find((n) => n.name === 'hips')!.at[1];
    const headNode = hips + s.nodes.find((n) => n.name === 'head')!.at[1];
    const torso = s.solids.find((p) => p.col === 'suit' && p.kind === 'box')!;
    const torsoTop = hips + torso.c[1] + torso.s[1] / 2;
    expect(headNode).toBeCloseTo(torsoTop, 2);
  });

  it('hangs every part from a node the shape declares', () => {
    const s = agentShape(10, 'bar', '#ef4444');
    const names = new Set(s.nodes.map((n) => n.name));
    for (const p of s.solids) expect(names.has(p.node), p.node).toBe(true);
  });

  it('parents every node to one the shape declares, or to the pose', () => {
    const s = agentShape(10, 'bar', '#ef4444');
    const names = new Set(['pose', ...s.nodes.map((n) => n.name)]);
    for (const n of s.nodes) expect(names.has(n.parent), `${n.name} -> ${n.parent}`).toBe(true);
  });

  it('keys every part to a colour the palette has', () => {
    for (const badge of ['ring', 'bar', 'shield', 'wedge', 'spindle'] as const) {
      const s = agentShape(120, badge, '#f59e0b');
      for (const p of s.solids) expect(s.palette[p.col], `${badge}/${p.col}`).toBeDefined();
    }
  });

  it('burns the state colour on the badge, so the yard reads from a distance', () => {
    expect(agentShape(0, 'ring', '#22c55e').palette.state.hex).toBe('#22c55e');
    expect(agentShape(0, 'ring', '#22c55e').palette.state.glow).toBeGreaterThan(0.5);
  });

  it('gives each post its own badge', () => {
    expect(new Set(Object.values(BADGE_OF)).size).toBe(Object.keys(BADGE_OF).length);
  });

  it('separates two agents\u2019 colours by their hue', () => {
    expect(agentShape(10, 'ring', '#fff').palette.suit.hex).not.toBe(agentShape(200, 'ring', '#fff').palette.suit.hex);
  });
});

describe('deskShape', () => {
  it('builds a desk and a lit lamp from primitives', () => {
    const d = deskShape('#22c55e');
    expect(d.palette.state.hex).toBe('#22c55e');
    const names = new Set(d.nodes.map((n) => n.name));
    for (const p of d.solids) expect(names.has(p.node), p.node).toBe(true);
  });
});

describe('hslHex', () => {
  it('returns a six-digit hex for any hue', () => {
    for (let h = -400; h <= 400; h += 37) expect(hslHex(h, 0.5, 0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('is grey at zero saturation and black and white at the ends', () => {
    expect(hslHex(0, 0, 0.5)).toBe('#808080');
    expect(hslHex(210, 0.6, 0)).toBe('#000000');
    expect(hslHex(210, 0.6, 1)).toBe('#ffffff');
  });
});

describe('a body is never mistakable for a state', () => {
  it('paints every agent\u2019s body plainly less vividly than any state colour', () => {
    // Caught in a screenshot: at the first saturation tried, Cyber (hue 0) read as the BLOCKED red and a healthy
    // agent looked stopped. The states own the vivid colours; a body is only ever a muted uniform.
    const vividest = Math.max(...Object.values(STATE_COLOUR).map(hexSat));
    for (const def of FLEET) {
      const s = agentShape(def.hue, 'ring', STATE_COLOUR.blocked);
      expect(hexSat(s.palette.suit.hex), `${def.id} suit`).toBeLessThan(vividest - 0.2);
      expect(hexSat(s.palette.trim.hex), `${def.id} trim`).toBeLessThan(vividest - 0.2);
    }
  });

  it('keeps the badge exactly as vivid as the state it shows', () => {
    for (const state of ['working', 'blocked', 'review'] as const) {
      const s = agentShape(0, 'ring', STATE_COLOUR[state]);
      expect(s.palette.state.hex).toBe(STATE_COLOUR[state]);
      expect(hexSat(s.palette.state.hex)).toBeGreaterThan(hexSat(s.palette.suit.hex));
    }
  });

  it('holds for the agents whose own hue sits in the blocked red band', () => {
    for (const id of ['qa', 'cyber', 'cyber-security', 'adversarial-qa']) {
      const def = FLEET.find((a) => a.id === id)!;
      expect(hexSat(agentShape(def.hue, 'ring', '#fff').palette.suit.hex), id).toBeLessThan(hexSat(STATE_COLOUR.blocked) - 0.2);
    }
  });
});
