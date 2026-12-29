import { describe, expect, it } from 'vitest';
import { FOCUS_DISTANCE_M, FOCUS_EYE_M, FOCUS_LOOK_M, MAX_CLIMB, agentOfPick, focusViewOf, type Parented } from './agentFocus';

/** A parent chain like the yard's: a baked mesh under a pose node under the body root the yard owns. */
function chain(depth: number): { leaf: Parented; root: Parented } {
  let node: Parented = { parent: null };
  const root = node;
  for (let i = 0; i < depth; i += 1) node = { parent: node };
  return { leaf: node, root };
}

describe('whose body did the pointer hit', () => {
  it('climbs from the mesh that was clicked to the root the yard owns', () => {
    const { leaf, root } = chain(3);
    expect(agentOfPick(leaf, new Map([[root, 'coordinator']]))).toBe('coordinator');
  });

  it('the owned node itself is an answer, not only its children', () => {
    const root: Parented = { parent: null };
    expect(agentOfPick(root, new Map([[root, 'builder']]))).toBe('builder');
  });

  it('nothing under the pointer, or nothing owned, is null — never a guess', () => {
    const { leaf } = chain(3);
    expect(agentOfPick(leaf, new Map())).toBeNull();
    expect(agentOfPick(null, new Map([[{}, 'x']]))).toBeNull();
    expect(agentOfPick(undefined, new Map([[{}, 'x']]))).toBeNull();
  });

  it('picks the NEAREST owner, so a body inside a group answers for the body', () => {
    const outer: Parented = { parent: null };
    const inner: Parented = { parent: outer };
    const leaf: Parented = { parent: inner };
    expect(agentOfPick(leaf, new Map<unknown, string>([[outer, 'the yard'], [inner, 'qa']]))).toBe('qa');
  });

  it('a parent chain that loops gives up instead of hanging the tab', () => {
    const a: { parent?: Parented | null } = {};
    const b: { parent?: Parented | null } = { parent: a };
    a.parent = b;                                   // a → b → a → …
    expect(agentOfPick(a, new Map([[{}, 'nobody']]))).toBeNull();
  });

  it('a chain deeper than the climb allows answers null rather than searching forever', () => {
    const { leaf, root } = chain(MAX_CLIMB + 5);
    expect(agentOfPick(leaf, new Map([[root, 'too far']]))).toBeNull();
  });
});

describe('where to stand to look a body in the face', () => {
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

  it('stands in front of the body — its own +Z, where its desk is', () => {
    const v = focusViewOf([10, 0, 20], 0);
    near(v.from[0], 10);
    near(v.from[2], 20 + FOCUS_DISTANCE_M);         // yaw 0: front is +Z
  });

  it('follows the body round as it turns', () => {
    const half = focusViewOf([0, 0, 0], Math.PI);
    near(half.from[2], -FOCUS_DISTANCE_M);
    const quarter = focusViewOf([0, 0, 0], Math.PI / 2);
    near(quarter.from[0], FOCUS_DISTANCE_M);
    near(quarter.from[2], 0);
  });

  it('always stands exactly the focus distance away, whatever the yaw', () => {
    for (const yaw of [0, 0.4, 1.2, Math.PI, 4.9, -2.3]) {
      const v = focusViewOf([7, 0, -3], yaw);
      const dx = v.from[0] - 7;
      const dz = v.from[2] + 3;
      near(Math.hypot(dx, dz), FOCUS_DISTANCE_M);
    }
  });

  it('looks between the chest and the nameplate, so both are in frame', () => {
    const v = focusViewOf([0, 0, 0], 0);
    expect(v.at[1]).toBe(FOCUS_LOOK_M);
    expect(v.at[1]).toBeGreaterThan(1);              // above the desk top at 0.74
    expect(v.at[1]).toBeLessThan(2.22);              // below the plate, so the plate is up-screen
  });

  it('is raised above what it looks at, so the view tips down the way a person looks at a desk', () => {
    const v = focusViewOf([0, 0, 0], 0);
    expect(v.from[1]).toBe(FOCUS_EYE_M);
    expect(v.from[1]).toBeGreaterThan(v.at[1]);
  });

  it('carries the station’s own ground height rather than assuming zero', () => {
    const v = focusViewOf([0, 12, 0], 0);
    near(v.at[1], 12 + FOCUS_LOOK_M);
    near(v.from[1], 12 + FOCUS_EYE_M);
  });

  it('takes an override, so a caller can frame tighter without editing the defaults', () => {
    const v = focusViewOf([0, 0, 0], 0, { distance: 2, eye: 1, look: 0.5 });
    near(v.from[2], 2);
    near(v.from[1], 1);
    near(v.at[1], 0.5);
  });
});
