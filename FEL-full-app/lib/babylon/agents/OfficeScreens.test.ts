/**
 * lib/babylon/agents/OfficeScreens.test.ts — the office's big displays, built on a real (null) engine.
 *
 * The disposal checks here are the point. This repository has already paid once for a material.dispose() that left
 * its textures behind: 28 nameplate canvases survived a yard stand-down and nobody noticed, because a leaked object's
 * count looks identical whether you measure it mounted or stood down. So these assert what SURVIVES, by name.
 */

import { Engine, NullEngine, Scene } from '@babylonjs/core';
import { installStubCanvas } from '@/lib/testing/stubCanvas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_SCREENS, WALL_IDLE_WORDS } from '@/lib/agents/officeScreens';
import type { ScreenRow } from '@/lib/agents/officeScreens';
import { mountOfficeScreens } from './OfficeScreens';
import type { AgentState } from '@/lib/agents/agentState';

// Node has no OffscreenCanvas, which DynamicTexture asks the engine for. The repo's own stub stands in, the same way
// the yard's other scene tests use it — so a panel can be painted here without a GPU.
installStubCanvas();

let engine: Engine;
let scene: Scene;

beforeEach(() => {
  engine = new NullEngine();
  scene = new Scene(engine);
});
afterEach(() => {
  scene.dispose();
  engine.dispose();
});

const row = (id: string, state: AgentState): ScreenRow => ({
  id, name: id, state, line: `${id} is on it`, age: '5m', branch: `agent/${id}/x`,
});

/** Everything in the scene whose name marks it as the wall's. */
const mine = () => [
  ...scene.meshes.map((m) => m.name),
  ...scene.materials.map((m) => m.name),
  ...scene.textures.map((t) => t.name),
  ...scene.transformNodes.map((n) => n.name),
].filter((n) => n.startsWith('__agent_screen'));

describe('the wall as built', () => {
  it('hangs one panel per place, and nothing more', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    expect(w.panels).toBe(MAX_SCREENS);
    expect(scene.meshes.filter((m) => /^__agent_screen_\d+$/.test(m.name)).length).toBe(MAX_SCREENS);
    w.dispose();
  });

  it('names everything it makes so the leak census can find it', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    expect(mine().length).toBeGreaterThan(0);
    // a panel is a mesh, a material and a texture: none of them anonymous
    expect(scene.materials.some((m) => m.name.startsWith('__agent_screen_m_'))).toBe(true);
    expect(scene.textures.some((t) => t.name.startsWith('__agent_screen_tex_'))).toBe(true);
    w.dispose();
  });

  it('hangs the panels where the pure layout says, not where this file guesses', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    const panels = scene.meshes.filter((m) => /^__agent_screen_\d+$/.test(m.name));
    expect(panels.every((m) => Math.abs(m.position.z - -111) < 1e-6)).toBe(true);
    const xs = panels.map((m) => m.position.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(188, 4);
    w.dispose();
  });

  it('starts dark, saying nobody is working, rather than empty', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    expect(w.headline()).toBe(WALL_IDLE_WORDS);
    w.dispose();
  });
});

describe('the wall as it lives', () => {
  it('counts the working', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    w.repaint([row('a', 'working'), row('b', 'idle'), row('c', 'blocked')]);
    expect(w.headline()).toBe('2 working');
    w.dispose();
  });

  it('says what it is not showing when more are working than the wall holds', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    w.repaint(Array.from({ length: MAX_SCREENS + 3 }, (_, i) => row(`a${i}`, 'working')));
    expect(w.headline()).toBe(`${MAX_SCREENS} of ${MAX_SCREENS + 3} working — the most urgent fill the wall`);
    w.dispose();
  });

  it('goes back to saying nobody is working when the last agent stops', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    w.repaint([row('a', 'working')]);
    w.repaint([row('a', 'offline')]);
    expect(w.headline()).toBe(WALL_IDLE_WORDS);
    w.dispose();
  });

  it('repainting many times makes no new objects — a live wall must not grow', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    const before = mine().length;
    for (let i = 0; i < 25; i += 1) w.repaint([row(`a${i % 3}`, i % 2 ? 'working' : 'blocked')]);
    expect(mine().length).toBe(before);
    w.dispose();
  });

  it('survives being repainted with nothing at all', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    expect(() => w.repaint([])).not.toThrow();
    w.dispose();
  });
});

describe('the wall as a guest in someone else’s scene', () => {
  it('leaves NOTHING of its own behind — textures included', () => {
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    w.repaint([row('a', 'working'), row('b', 'blocked')]);
    expect(mine().length).toBeGreaterThan(0);
    w.dispose();
    expect(mine()).toEqual([]);
  });

  it('leaves nothing behind across repeated mounts and stand-downs', () => {
    for (let i = 0; i < 3; i += 1) {
      const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
      w.repaint([row('a', 'working')]);
      w.dispose();
      expect(mine()).toEqual([]);
    }
  });

  it('touches nothing that is not its own', () => {
    const before = scene.meshes.filter((m) => !m.name.startsWith('__agent_screen')).map((m) => m.name);
    const w = mountOfficeScreens(scene, { centreX: 188, wallZ: -111 });
    w.dispose();
    expect(scene.meshes.filter((m) => !m.name.startsWith('__agent_screen')).map((m) => m.name)).toEqual(before);
  });
});
