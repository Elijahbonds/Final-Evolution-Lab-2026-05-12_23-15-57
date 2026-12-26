// FIVE-ON-FIVE, slice 1 (2026-12-25): what do TEN bodies cost a phone? The 3v3 phone row's own page (coast-islands/zone-entry.ts:
// the real ThreeVThreeMode through runMode → ModeHarness, no React), plus `?extra=<n>` more of the SAME player bodies on the 3v3 court:
// each is CharacterPipeline.spawnNpc (the path 3v3's five AI bodies take), wears a team top, and has the per-body animation stack 3v3
// mounts in spawnBody (BasketballAnimTree fed every frame as a runner, the motion layers, DrawnFacing, FootGlide). They jog laps in
// front of the camera so they are skinned, animated and drawn every frame. They are spawned at the READY card and START waits for the
// phone body merge to finish on each (as it has on 3v3's own six), so the recorder never sees a half-built body.
//   NOT in this page: a brain, a ball carry, a posture layer or a ground lock for the extra bodies (those are mode-owned and need the
//   mode's own state). So this is the cost of the BODIES (draws, meshes, textures, skinning and clip evaluation), not of four more AI.
//   extra=0 is the control: it must read what the threevthree row reads.
// Built by ./ten-bodies-build.mjs; measured by scripts/probes/_perf-sweep.mts (PAGE=…/ten.html MODES=threevthree QUERY='?perf=off&extra=4').
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { Vector3, type Scene, type TransformNode } from '@babylonjs/core';
import { bodyMergeState } from '@/lib/babylon/core/bodyMerge';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CharacterPipeline } from '@/lib/babylon/core/characterPipeline';
import { tintGarmentSlot, SLOT_KEYS } from '@/lib/babylon/core/playerIdentity';
import { BasketballAnimTree } from '@/lib/babylon/anim/basketballTree';
import { mountMotionLayers } from '@/lib/babylon/anim/motionLayers';
import { DrawnFacing } from '@/lib/babylon/core/DrawnFacing';
import { FootGlide } from '@/lib/babylon/anim/footGlide';
import { neverBindPose } from '@/lib/babylon/anim/importSanitizer';
import { installSafePlay, SPORT_CLIP } from '@/lib/babylon/anim/clipRegistry';
import { DUNK_CONFIG } from '@/lib/babylon/modes/modeConfigs';   // the hero url ThreeVThreeMode spawns (its SHARED_CFG)

const W = window as unknown as Record<string, unknown>;
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
const EXTRA = Math.max(0, Math.min(8, Number(q.get('extra') ?? 0) || 0));
const modeId = q.get('mode') ?? 'threevthree';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const bus = new InputBus();
W.__bus = bus;

const extraRoots: TransformNode[] = [];
async function addBodies(scene: Scene, heroUrl: string): Promise<TransformNode[]> {
  const made = await Promise.all(Array.from({ length: EXTRA }, (_, i) => {
    const mine = i % 2 === 0;
    const pos = new Vector3(-3 + i * 2, 0, 2.5 + (i % 2) * 2);
    return CharacterPipeline.spawnNpc(scene, heroUrl, { position: pos, tint: mine ? '#22d3ee' : '#ff2d78', rosterSeed: `five-extra-${i}`, startClip: SPORT_CLIP.idle })
      .then((char) => ({ char, mine, i }));
  }));
  const bodies = made.map(({ char, mine, i }) => {
    tintGarmentSlot(char, SLOT_KEYS.jersey, mine ? '#22d3ee' : '#ff2d78');
    neverBindPose(char.animator, SPORT_CLIP.idle);
    installSafePlay(char.animator, 'threevthree');
    const tree = new BasketballAnimTree(char.animator);
    mountMotionLayers({ scene, skeleton: char.skeleton, root: char.root, hinge: false });
    DrawnFacing.for(scene, char.root); FootGlide.for(scene, char.skeleton, char.root);
    return { char, tree, i };
  });
  let t = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000); t += dt;
    for (const b of bodies) {
      // a 2.2 m lap at ~3 m/s, spread over the half court between the camera and the rim
      const cx = -3.6 + (b.i % 4) * 2.4, cz = 1.5 + Math.floor(b.i / 4) * 3 + (b.i % 2) * 1.6, r = 1.1, w = 2.7;
      const a = t * w + b.i * 1.3;
      b.char.root.position.x = cx + Math.cos(a) * r; b.char.root.position.z = cz + Math.sin(a) * r;
      b.char.root.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      b.tree.update({ dtSec: dt, speedMps: r * w, speed01: 0.6, crossover: false, nearestDefender: Infinity, ballHand: 'right', moveActive: false, hasBall: false, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false });
    }
  });
  W.__extraBodies = bodies.length;
  for (const b of bodies) extraRoots.push(b.char.root);
  return extraRoots;
}

/** Every extra body has been through the phone body merge (core/bodyMerge: a body's parts become a few meshes ~240 frames after it
 *  spawns, as 3v3's own six have by the time START is pressed), or `cap` frames have passed. */
function merged(scene: Scene, roots: TransformNode[], cap = 1200): Promise<number> {
  return new Promise((resolve) => {
    let n = 0;
    const o = scene.onAfterRenderObservable.add(() => {
      n++;
      if (n < 30) return;
      const st = roots.map((r) => bodyMergeState(scene, r));
      if (n >= cap || st.every((x) => x === 'done') || (n >= 360 && st.every((x) => x !== 'pending'))) { scene.onAfterRenderObservable.remove(o); resolve(n); }
    });
  });
}

void runMode(MODES[modeId], {
  canvas, input: bus, guest: true,
  onPhase: (p, d) => {
    if (p === 'error') W.__err = String(d);
    const start = () => setTimeout(() => bus.emit({ t: 'button', btn: 'START', pressed: true }), 50);
    if (p !== 'ready' || !EXTRA) { W.__phase = p; if (p === 'ready') start(); return; }
    // the extra bodies are put on the court at the READY card, and START is pressed only once they have merged: the recorder (which
    // starts at 'playing') then sees ten settled bodies from its first frame, as it sees 3v3's six
    const dev = (window as unknown as { __FEL_DEV__?: { scene: Scene } }).__FEL_DEV__;
    if (!dev) { W.__err = 'no __FEL_DEV__'; W.__phase = 'error'; return; }
    addBodies(dev.scene, DUNK_CONFIG.heroUrl)
      .then((roots) => merged(dev.scene, roots))
      .then((frames) => { W.__extraSettleFrames = frames; W.__extraMerge = extraRoots.map((r) => bodyMergeState(dev.scene, r)).join(','); W.__phase = 'ready'; start(); },
        (e) => { W.__err = String(e?.message ?? e); W.__phase = 'error'; });
  },
  onHud: () => {},
  resultSink: async () => {},
}).catch((e) => { W.__err = String(e?.message ?? e); });
