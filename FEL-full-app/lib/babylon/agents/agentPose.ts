/**
 * HOW AN AGENT STANDS, BY WHAT IT IS DOING (docs/AGENT-YARD.md).
 *
 * Pure: a state and a time in, angles out. No Babylon, so the postures are tested as numbers instead of looked at.
 *
 * The posture is the readout. From the path you can tell the yard's state without reading a single nameplate:
 *
 *   working   leaning in at the desk, hands moving
 *   review    upright, looking about for the merge that has not come
 *   blocked   arms folded, head down, STILL
 *   idle      upright, breathing, nothing else
 *   offline   slumped and FROZEN — not a frame of motion
 *
 * `offline` being frozen is the load-bearing one. An agent this repository cannot see must never look busy
 * (agentState.ts has the same rule for the state itself). A yard where every body types is a yard that lies.
 */

import type { AgentState } from '@/lib/agents/agentState';

export interface Pose {
  /** Lean at the waist (rad, + is forward over the desk). */
  readonly torsoPitch: number;
  /** Head nod (rad, + is down). */
  readonly headPitch: number;
  /** Head turn (rad). */
  readonly headYaw: number;
  /** Left and right arm pitch (rad, − swings the hand forward to the desk). */
  readonly armL: number;
  readonly armR: number;
  /** Arms drawn in across the chest (m, + toward the middle): how folded they are. */
  readonly armIn: number;
  /** The whole body's rise and fall (m). */
  readonly bob: number;
}

/** The desk-work hand rate (Hz) and how far a hand travels. [TUNE] */
const TYPE_HZ = 3.1;
const TYPE_SWING = 0.17;
/** Breathing. [TUNE] */
const BREATH_HZ = 0.26;
const BREATH_M = 0.012;

const STILL: Pose = { torsoPitch: 0, headPitch: 0, headYaw: 0, armL: 0, armR: 0, armIn: 0, bob: 0 };

/**
 * The pose for a state at time `t` seconds. `phase` spreads the yard out so twenty agents do not breathe in unison;
 * it comes from the agent's id, so it is the same every run.
 */
export function poseAt(state: AgentState, t: number, phase = 0): Pose {
  const tt = t + phase;
  switch (state) {
    case 'working': {
      // leaned in, both hands at the desk, fingers going
      const l = Math.sin(tt * TYPE_HZ * Math.PI * 2) * TYPE_SWING;
      const r = Math.sin(tt * TYPE_HZ * Math.PI * 2 + 2.1) * TYPE_SWING;
      return {
        torsoPitch: 0.26,
        headPitch: 0.3,
        headYaw: Math.sin(tt * 0.21) * 0.06,
        armL: -1.22 + l,
        armR: -1.22 + r,
        armIn: 0.03,
        bob: Math.sin(tt * BREATH_HZ * Math.PI * 2) * BREATH_M,
      };
    }
    case 'review': {
      // upright, hands off the desk, looking around for the merge
      return {
        torsoPitch: 0.02,
        headPitch: -0.05,
        headYaw: Math.sin(tt * 0.33) * 0.52,
        armL: -0.12,
        armR: -0.12,
        armIn: 0,
        bob: Math.sin(tt * BREATH_HZ * Math.PI * 2) * BREATH_M,
      };
    }
    case 'blocked': {
      // arms folded, head down, and NOT working: no hand motion at all
      return { torsoPitch: 0.06, headPitch: 0.34, headYaw: 0, armL: -1.35, armR: -1.35, armIn: 0.14, bob: 0 };
    }
    case 'idle': {
      return {
        torsoPitch: 0, headPitch: 0, headYaw: 0, armL: -0.04, armR: -0.04, armIn: 0,
        bob: Math.sin(tt * BREATH_HZ * Math.PI * 2) * BREATH_M,
      };
    }
    default: {
      // offline: slumped, and frozen. Every number here is constant in t, by construction.
      return { ...STILL, torsoPitch: 0.17, headPitch: 0.46, armL: 0.05, armR: 0.05 };
    }
  }
}

/** True when a state's pose never changes with time. Used by the test, and by the yard to skip posing it at all. */
export function isFrozen(state: AgentState): boolean {
  return state === 'offline' || state === 'blocked';
}

/** A stable per-agent phase from its id, so the yard is not synchronised and is the same every run. */
export function phaseOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 100000;
  return (h % 1000) / 1000 * 6.283;
}
