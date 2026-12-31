// QUALITY WAVE 13: the wall-run's pose. The clip is a real one the city's and the hub's bodies may play; the mount asks for it
// only while the feet are on a wall, and hands the body back when the run ends. Headless: nothing here says how it LOOKS.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REAL_CLIPS } from '@/lib/babylon/anim/clipRegistry';
import { scopeAllows, scopeForMode } from '@/lib/babylon/anim/clipScope';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { block, clearBetween, flat, groundYOf, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountTraverse, type TraverseRider } from './traverseMount';
import { TRAVERSE_CLIPS } from './traverseLook';
import { WALL_RUN_CLIP, wallRunClipFor } from './traverseWallLook';
import { newWallRunState } from './traverseWallRun';

/** The six moves ship on since 2026-12-30 (the owner's pick); these tests are about each one alone, so they start from all of them off. */
const movesOff = (): void => { setFeelUser(true); setFeelSession(null); for (const k of ['climb', 'vault', 'superJump', 'hoverBoard', 'wallRun', 'grapple']) setFeelOverride(`traverse.${k}`, 0); };
beforeEach(movesOff);
afterEach(() => resetFeelForTests());

describe('the wall-run\'s clip', () => {
  it('exists, is in the city\'s and the hub\'s clip scope, and is not a flip, a spin or a ball (owner rule, 2026-12-17)', () => {
    expect(REAL_CLIPS.has(WALL_RUN_CLIP)).toBe(true);
    for (const mode of ['city', 'venice_hub']) expect(scopeAllows(scopeForMode(mode), WALL_RUN_CLIP), mode).toBe(true);
    expect(WALL_RUN_CLIP).not.toMatch(/flip|spin|twist|star|tuck|roll|kick|ball/);
    expect(Object.values(TRAVERSE_CLIPS)).not.toContain(WALL_RUN_CLIP);   // its own pose, not one the climb or the vault already holds
  });
  it('asked for only while the feet are on a wall', () => {
    const wr = newWallRunState();
    expect(wallRunClipFor(wr)).toBeNull();
    expect(wallRunClipFor(null)).toBeNull();
    wr.on = true;
    expect(wallRunClipFor(wr)).toEqual({ clip: WALL_RUN_CLIP, loop: true, fadeSec: 0.06 });
    wr.on = false; wr.used = true;
    expect(wallRunClipFor(wr)).toBeNull();                                  // the fall after a run is the movement view's own
  });
});

describe('on the mounted kit (traverse.wallRun on through the feel panel, in the test only)', () => {
  it('the body plays the sprint for the length of the wall-run, then the movement view\'s own clip again', () => {
    // the feel panel's override path, the way the pass 12 mount tests turn a switch on (traverseHost.test.ts; no shipped constant is changed)
    {
      setFeelUser(true); setFeelSession(null);
      expect(setFeelOverride('traverse.wallRun', 1)).toBe(1);
      const pieces: GroundPiece[] = [flat('floor', -60, 60, -30, 30, 0), block('wall', -60, 60, 3, 9, 12)];
      const source: WorldSource = { groundY: (x, z) => groundYOf(pieces, x, z), clear: (a, b) => clearBetween(pieces, a, b), rails: { id: 'none', segments: [] }, walls: [], bounds: { minX: -60, maxX: 60, minZ: -30, maxZ: 30 } };
      const host = new AdventureHost({ world: source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: -50, y: 0, z: 2.6 }, yaw: Math.PI / 2 } });
      const mount = mountTraverse(host, { source, pieces })!;
      expect(mount).not.toBeNull();
      const plays: string[] = [];
      let group: unknown = null;
      const rider: TraverseRider = { animator: { play: (name) => { plays.push(name); group = {}; return group; }, get currentGroup() { return group; } }, body: { position: { y: 0 } }, clip: () => 'fall_own' };
      mount.bindView(rider);
      let t = 0, onFrames = 0;
      host.setInputSource(host.playerId, (inp: MoveInput) => { inp.camYaw = 0; inp.move.x = 1; inp.move.y = 0; inp.jump = t === 120; inp.jumpHeld = t >= 120 && t < 140; });
      for (t = 0; t < 400; t++) {
        host.tick(); mount.frame(1 / 60);
        if (mount.kit.wallRun.on) { onFrames++; expect(plays.at(-1)).toBe(WALL_RUN_CLIP); }
      }
      expect(onFrames).toBeGreaterThan(10);
      expect(plays.filter((p) => p === WALL_RUN_CLIP).length).toBe(1);      // asked for once, not every frame
      expect(plays.at(-1)).toBe('fall_own');                                // handed back when the run ended
      mount.dispose();
    }
  });

  it('the mount asks the kit\'s own pose first, then the wall-run\'s', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    expect(readFileSync(resolve(__dirname, 'traverseMount.ts'), 'utf8')).toContain('const c = traverseClipFor(s, glide, want) ?? wallRunClipFor(kit.wallRun, want);');
  });
});
