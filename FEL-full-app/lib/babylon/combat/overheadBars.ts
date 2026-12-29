// OVERHEAD BARS (lane/combat-hud) — the small health bar over an enemy's head, shown only while it is DAMAGED or LOCKED (the owner's
// ask, 2026-12-17; the horde's rule since 2026-10-06: "an untouched mook is eight bars of clutter the player has not earned any
// information from yet"). Behind `combat.bars2`.
//
// DRAWN IN THE PAGE, NOT THE SCENE: a pool of absolutely placed divs over the canvas, moved each frame to the head's projection. So a
// bar costs no draw call, no mesh and no texture on a phone (the karate horde's mesh bars were one plane and one draw each), it
// speaks the HUD's look (combat-bars.tsx's colours: the rival's crimson on dark glass), and it is never lit, fogged or shadowed.
// The pool is fixed (OVERHEAD_POOL): the story's body budget is ten enemies plus a boss, the horde's wave cap is below it.
//
// `planBars` is the pure part (who shows, where, how full); the DOM part only writes a style when its value moved.

import { Matrix, Vector3, type Scene } from '@babylonjs/core';

export const OVERHEAD_POOL = 12;
/** A damaged enemy's bar stays up this long after its last hit, seconds (then only a lock keeps it). */
export const OVERHEAD_SHOW_SEC = 4;
/** Bar size, CSS px (phone scale; the console zoom does not reach a canvas overlay). */
export const OVERHEAD_W = 46;
export const OVERHEAD_H = 5;

export interface OverheadIn {
  id: string;
  /** The head, world space. */
  x: number; y: number; z: number;
  hp: number; hpMax: number;
  /** Seconds since its last hit (Infinity: never hit). */
  sinceHitSec: number;
  locked: boolean;
  /** A boss draws the big HUD bar instead. */
  boss?: boolean;
}

export interface OverheadOut { id: string; sx: number; sy: number; fill01: number; locked: boolean }

/** Who shows a bar: alive, not a boss, damaged and recently hit, or locked. Pure. */
export function wantsBar(e: OverheadIn): boolean {
  if (e.boss || !(e.hp > 0) || !(e.hpMax > 0)) return false;
  if (e.locked) return true;
  return e.hp < e.hpMax && e.sinceHitSec <= OVERHEAD_SHOW_SEC;
}

/**
 * The bars this frame, at most `pool`: the locked one first, then the most recently hit. `project` maps a world point to CSS px on the
 * stage (null = behind the camera or off the stage). Pure given `project`.
 */
export function planBars(list: readonly OverheadIn[], project: (x: number, y: number, z: number) => { x: number; y: number } | null, pool = OVERHEAD_POOL): OverheadOut[] {
  const want = list.filter(wantsBar).sort((a, b) => (a.locked === b.locked ? a.sinceHitSec - b.sinceHitSec : a.locked ? -1 : 1));
  const out: OverheadOut[] = [];
  for (const e of want) {
    if (out.length >= pool) break;
    const p = project(e.x, e.y, e.z);
    if (!p) continue;
    out.push({ id: e.id, sx: p.x, sy: p.y, fill01: Math.max(0, Math.min(1, e.hp / e.hpMax)), locked: e.locked });
  }
  return out;
}

export interface OverheadBars { sync(list: readonly OverheadIn[]): void; dispose(): void }

/** Mount the pool over the scene's canvas. A no-op handle without a DOM. */
export function mountOverheadBars(scene: Scene): OverheadBars {
  const canvas = scene.getEngine().getRenderingCanvas();
  const parent = canvas?.parentElement;
  if (!canvas || !parent || typeof document === 'undefined') return { sync() {}, dispose() {} };
  const root = document.createElement('div');
  root.setAttribute('data-fel-overlay', 'overhead-bars');
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:28;overflow:hidden;';
  parent.appendChild(root);
  const slots = Array.from({ length: OVERHEAD_POOL }, () => {
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:0;top:0;width:${OVERHEAD_W}px;height:${OVERHEAD_H}px;border-radius:999px;background:rgba(6,9,14,0.7);border:1px solid rgba(255,255,255,0.22);overflow:hidden;display:none;will-change:transform;`;
    const fill = document.createElement('div');
    fill.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:100%;background:rgb(255,51,102);';
    box.appendChild(fill);
    root.appendChild(box);
    return { box, fill, x: NaN, y: NaN, k: -1, lock: false, on: false };
  });
  const world = new Vector3();
  const out = new Vector3();
  const ident = Matrix.Identity();

  const project = (x: number, y: number, z: number): { x: number; y: number } | null => {
    const cam = scene.activeCamera;
    if (!cam) return null;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!(w > 0 && h > 0)) return null;
    world.set(x, y, z);
    Vector3.ProjectToRef(world, ident, scene.getTransformMatrix(), cam.viewport.toGlobal(w, h), out);
    if (out.z < 0 || out.z > 1 || out.x < -OVERHEAD_W || out.x > w + OVERHEAD_W || out.y < 0 || out.y > h) return null;
    return { x: out.x, y: out.y };
  };

  return {
    sync(list) {
      const plan = planBars(list, project);
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i], b = plan[i];
        if (!b) { if (s.on) { s.box.style.display = 'none'; s.on = false; } continue; }
        if (!s.on) { s.box.style.display = 'block'; s.on = true; }
        const x = Math.round(b.sx - OVERHEAD_W / 2), y = Math.round(b.sy - OVERHEAD_H - 4);
        if (x !== s.x || y !== s.y) { s.x = x; s.y = y; s.box.style.transform = `translate(${x}px, ${y}px)`; }
        const k = Math.round(b.fill01 * 100);
        if (k !== s.k) { s.k = k; s.fill.style.width = `${k}%`; }
        if (b.locked !== s.lock) { s.lock = b.locked; s.box.style.borderColor = b.locked ? 'rgba(230,251,255,0.9)' : 'rgba(255,255,255,0.22)'; }
      }
    },
    dispose() { root.remove(); },
  };
}
