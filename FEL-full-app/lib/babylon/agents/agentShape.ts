/**
 * AN AGENT'S BODY, AS DATA (docs/AGENT-YARD.md).
 *
 * Pure: nodes, primitives and colours. No Babylon, no scene. `agentBody.ts` builds it and `bodyBake.ts` bakes it into
 * ONE vertex-coloured mesh, so a whole yard of agents costs the same draws as a yard of boxes. This is the same
 * pattern `lib/babylon/adventure/world/foeBodies.ts` uses for the story's foes, and for the same reason.
 *
 * ZERO EXTERNAL ASSETS. Every part is a box, a cylinder, a cone or a sphere built in code — no GLB, no texture, no
 * download, no CDN. That is the Nexus rule for the scene layer and the yard keeps it.
 *
 * Why these shapes and not a person: these are not characters and must never read as the game's cast. An agent is a
 * plain standing figure at a desk with a lamp, told apart by its colour and the badge on its post. Nothing here is
 * anyone's likeness.
 */

/** A primitive. Same vocabulary as foeBodies.Solid so the two read alike. */
export type SolidKind = 'box' | 'sphere' | 'cyl' | 'cone';
export interface Solid {
  readonly kind: SolidKind;
  /** The node it hangs from. */
  readonly node: string;
  /** Its centre under that node (m). */
  readonly c: readonly [number, number, number];
  /** Its size (m); a cylinder or cone: [bottom diameter, height, top diameter]. */
  readonly s: readonly [number, number, number];
  readonly rot?: readonly [number, number, number];
  /** A key into the shape's palette. */
  readonly col: string;
}
export interface ShapeNode {
  readonly name: string;
  /** 'pose' is the body's own root. */
  readonly parent: string;
  readonly at: readonly [number, number, number];
}
export interface AgentShape {
  readonly nodes: readonly ShapeNode[];
  readonly solids: readonly Solid[];
  readonly palette: Readonly<Record<string, { hex: string; glow?: number }>>;
}

/** How tall an agent stands (m). [TUNE] */
export const AGENT_H = 1.78;

/** The badge each post wears, so a Hub agent is told from a role at a glance without reading the plate. */
export type BadgeKind = 'ring' | 'bar' | 'shield' | 'wedge' | 'spindle';
export const BADGE_OF: Readonly<Record<string, BadgeKind>> = Object.freeze({
  hub: 'ring',        // answers in a room
  builder: 'bar',     // lands code
  review: 'shield',   // says yes or no
  lane: 'wedge',      // one lane, one job
  role: 'spindle',    // one loop, a config file
});

/** HSL to a hex colour, so an agent's hue is all the roster has to carry. h in deg, s and l in 0..1. */
export function hslHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  const seg = Math.floor(hh / 60) % 6;
  const rgb = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][seg];
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round((v + m) * 255))).toString(16).padStart(2, '0');
  return `#${byte(rgb[0])}${byte(rgb[1])}${byte(rgb[2])}`;
}

/** The saturation and lightness a body's suit is painted at. Deliberately muted — see `BODY_S` below. */
export const BODY_S = 0.26, BODY_L = 0.5;

/**
 * How vivid a colour is: its HSL saturation, 0..1. The inverse direction of `hslHex`, so a test can hold every body
 * to being plainly less vivid than any state colour.
 *
 * This exists because of a real confusion caught in a screenshot: Cyber's hue is 0, so at the first saturation tried
 * (0.42) its body read as the same red the yard uses for BLOCKED, and a healthy agent looked stopped. The states own
 * the vivid colours; a body is only ever a muted uniform. Four agents sit in the red band (qa, cyber, cyber-security,
 * adversarial-qa) and all of them are safe now because none of them is vivid, not because their hues were moved.
 */
export function hexSat(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return 0;
  return (mx - mn) / (1 - Math.abs(2 * l - 1));
}

/**
 * The body. `hue` is the agent's own colour; `badge` its post's mark; `stateHex` the colour its lamp and badge burn
 * (agentState.STATE_COLOUR), so what it is doing reads from across the yard.
 */
export function agentShape(hue: number, badge: BadgeKind, stateHex: string): AgentShape {
  const nodes: ShapeNode[] = [
    { name: 'body', parent: 'pose', at: [0, 0, 0] },
    { name: 'hips', parent: 'body', at: [0, 0.86, 0] },
    { name: 'torso', parent: 'hips', at: [0, 0, 0] },
    { name: 'head', parent: 'torso', at: [0, 0.6, 0] },
    { name: 'arm-l', parent: 'torso', at: [-0.235, 0.3, 0] },
    { name: 'arm-r', parent: 'torso', at: [0.235, 0.3, 0] },
    { name: 'leg-l', parent: 'hips', at: [-0.11, 0, 0] },
    { name: 'leg-r', parent: 'hips', at: [0.11, 0, 0] },
    { name: 'badge', parent: 'torso', at: [0, 0.2, 0.17] },
  ];
  const solids: Solid[] = [
    // legs: hips (y 0.86) down to the floor
    { kind: 'cyl', node: 'leg-l', c: [0, -0.43, 0], s: [0.17, 0.86, 0.17], col: 'dark' },
    { kind: 'cyl', node: 'leg-r', c: [0, -0.43, 0], s: [0.17, 0.86, 0.17], col: 'dark' },
    // torso: 0.86 to 1.46
    { kind: 'box', node: 'torso', c: [0, 0.3, 0], s: [0.42, 0.6, 0.24], col: 'suit' },
    { kind: 'box', node: 'torso', c: [0, 0.54, 0], s: [0.44, 0.12, 0.26], col: 'trim' },
    // arms: shoulders at torso +0.3 (y 1.16), hanging 0.56
    { kind: 'cyl', node: 'arm-l', c: [0, -0.28, 0], s: [0.13, 0.56, 0.13], col: 'suit' },
    { kind: 'cyl', node: 'arm-r', c: [0, -0.28, 0], s: [0.13, 0.56, 0.13], col: 'suit' },
    // head: 1.46 to 1.78
    { kind: 'sphere', node: 'head', c: [0, 0.16, 0], s: [0.26, 0.32, 0.26], col: 'skin' },
    { kind: 'box', node: 'head', c: [0, 0.26, 0.03], s: [0.27, 0.1, 0.27], col: 'trim' },
  ];
  // the badge: one shape per post, worn on the chest and lit by the agent's state
  if (badge === 'ring') solids.push({ kind: 'cyl', node: 'badge', c: [0, 0, 0], s: [0.17, 0.03, 0.17], rot: [Math.PI / 2, 0, 0], col: 'state' });
  else if (badge === 'bar') solids.push({ kind: 'box', node: 'badge', c: [0, 0, 0], s: [0.2, 0.05, 0.04], col: 'state' });
  else if (badge === 'shield') solids.push({ kind: 'cone', node: 'badge', c: [0, 0, 0], s: [0.18, 0.2, 0.02], rot: [Math.PI, 0, 0], col: 'state' });
  else if (badge === 'wedge') solids.push({ kind: 'cone', node: 'badge', c: [0, 0, 0], s: [0.17, 0.16, 0.02], col: 'state' });
  else solids.push({ kind: 'cyl', node: 'badge', c: [0, 0, 0], s: [0.07, 0.2, 0.07], col: 'state' });

  return {
    nodes,
    solids,
    palette: {
      suit: { hex: hslHex(hue, BODY_S, BODY_L) },
      trim: { hex: hslHex(hue, BODY_S * 0.8, BODY_L + 0.16) },
      dark: { hex: hslHex(hue, BODY_S * 0.7, 0.27) },
      skin: { hex: hslHex(hue, 0.12, 0.74) },
      state: { hex: stateHex, glow: 0.9 },
    },
  };
}

/**
 * A station's furniture: the desk, the lamp post the body stands at, and the mat it stands on. One bake.
 *
 * `lamp` is the state's own lamp level (agentState.STATE_LAMP), 0 for offline. Passing it rather than hard-coding a
 * glow is what keeps a station that has landed nothing from SHOUTING: at a flat glow, 18 unlit mats came out lighter
 * than the ground and pulled the eye to the agents with the least to say.
 */
export function deskShape(stateHex: string, lamp = 1): AgentShape {
  return {
    nodes: [
      { name: 'body', parent: 'pose', at: [0, 0, 0] },
      { name: 'lamp', parent: 'body', at: [0.62, 0, 0.42] },
    ],
    solids: [
      { kind: 'box', node: 'body', c: [0, 0.74, 0.46], s: [1.5, 0.07, 0.72], col: 'top' },
      { kind: 'cyl', node: 'body', c: [-0.66, 0.37, 0.46], s: [0.07, 0.74, 0.07], col: 'leg' },
      { kind: 'cyl', node: 'body', c: [0.66, 0.37, 0.46], s: [0.07, 0.74, 0.07], col: 'leg' },
      { kind: 'cyl', node: 'lamp', c: [0, 0.6, 0], s: [0.05, 1.2, 0.05], col: 'leg' },
      { kind: 'sphere', node: 'lamp', c: [0, 1.26, 0], s: [0.22, 0.22, 0.22], col: 'state' },
      // THE MAT. From the raised overview a lamp bulb is a speck and a nameplate is unreadable, so there was no way
      // to see who was working without flying down to them — the default view, and the weakest. A horizontal patch
      // is what reads from a raised camera, so each station stands on its own state-coloured ground. It is part of
      // the desk's bake, so it costs no extra draw: 27 of these are still 27 meshes, not 54.
      { kind: 'box', node: 'body', c: [0, 0.02, 0.2], s: [2.1, 0.04, 1.9], col: 'mat' },
    ],
    palette: {
      top: { hex: '#6b5a48' },
      leg: { hex: '#4a4039' },
      state: { hex: stateHex, glow: lamp },
      // dimmer than the lamp: the mat is a large area, and at the lamp's own glow a yard of them washed out the
      // ground. An unlit state (offline) leaves the mat unlit too, so it sinks into the yard instead of calling out.
      mat: { hex: stateHex, glow: 0.34 * lamp },
    },
  };
}

/**
 * The highest point of a shape, in metres above its pose, measured from the nodes and the primitives themselves.
 * Pure, so a test can hold the body to AGENT_H rather than re-adding the offsets by hand (the first draft's head
 * overlapped the torso and stood 1.61 m; this is what caught it).
 */
export function shapeTopY(shape: AgentShape): number {
  const y = new Map<string, number>([['pose', 0]]);
  // nodes are declared parents-first, so one pass resolves every chain
  for (const n of shape.nodes) y.set(n.name, (y.get(n.parent) ?? 0) + n.at[1]);
  let top = 0;
  for (const p of shape.solids) {
    const base = y.get(p.node) ?? 0;
    // a rotated part is measured by its largest half-extent, so a turn cannot read as shorter than it is
    const half = p.rot && (p.rot[0] !== 0 || p.rot[2] !== 0) ? Math.max(p.s[0], p.s[1], p.s[2]) / 2 : p.s[1] / 2;
    top = Math.max(top, base + p.c[1] + half);
  }
  return top;
}

/** Every node a pose may move, so the builder can look them up without guessing. */
export const POSE_NODES = ['body', 'hips', 'torso', 'head', 'arm-l', 'arm-r', 'leg-l', 'leg-r', 'badge'] as const;
