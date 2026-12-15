/**
 * THE SANCTUARY'S EMOTES, slices 1–2 (lane/sanctuary): a small sign over a creature's head — a heart, "!", "z", "?", a "full" mark —
 * and a burst of hearts when you care for it. Drawn on canvas at load (no font, no image file), one shared material per sign, a
 * billboard plane per creature and a small pool of hearts for the bursts. Allocation-free per frame.
 */

import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, type Scene } from '@babylonjs/core';
import type { Emote } from './life';
import { markShadowMover } from '@/lib/babylon/scene/ShadowCache';   // lane/finish-p6

const SIZE = 128;

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, fill: string): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.35);
  ctx.bezierCurveTo(cx - s * 0.9, cy - s * 0.3, cx - s * 0.45, cy - s * 0.95, cx, cy - s * 0.45);
  ctx.bezierCurveTo(cx + s * 0.45, cy - s * 0.95, cx + s * 0.9, cy - s * 0.3, cx, cy + s * 0.35);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = s * 0.09; ctx.strokeStyle = '#ffffff'; ctx.stroke();
}

function bubble(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath(); ctx.arc(64, 58, 46, 0, Math.PI * 2);
  ctx.moveTo(52, 98); ctx.lineTo(64, 122); ctx.lineTo(76, 98);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#1f2937'; ctx.stroke();
}

function glyph(scene: Scene, e: Emote): StandardMaterial {
  const tex = new DynamicTexture(`sanct_emote_${e}`, { width: SIZE, height: SIZE }, scene, true);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, SIZE, SIZE);
  if (e === 'heart') drawHeart(ctx, 64, 70, 58, '#ff4d6d');
  else {
    bubble(ctx);
    ctx.fillStyle = '#1f2937'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px sans-serif';
    if (e === 'notice') { ctx.fillStyle = '#f59e0b'; ctx.fillText('!', 64, 60); }
    else if (e === 'question') ctx.fillText('?', 64, 60);
    else if (e === 'sleep') { ctx.font = 'bold 44px sans-serif'; ctx.fillStyle = '#6366f1'; ctx.fillText('z', 50, 70); ctx.font = 'bold 34px sans-serif'; ctx.fillText('z', 80, 42); }
    else if (e === 'full') {
      // a round fruit with a line through it: "I'm full"
      ctx.beginPath(); ctx.arc(64, 58, 20, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(38, 84); ctx.lineTo(90, 32); ctx.lineWidth = 8; ctx.strokeStyle = '#1f2937'; ctx.stroke();
    }
  }
  tex.update(true);
  // the Coast town's "!" pattern (zoneTownView), which draws on the shipped harness: lit by itself, cut out by its own alpha
  const m = new StandardMaterial(`sanct_emote_${e}_m`, scene);
  m.disableLighting = true; m.emissiveTexture = tex; m.opacityTexture = tex;
  m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.backFaceCulling = false;
  return m;
}

const EMOTES: readonly Emote[] = ['heart', 'notice', 'sleep', 'question', 'full'];
/** Signs and hearts are read like a label: drawn after the world (its own rendering group), so your own body or a tree never hides
 *  the heart over a creature standing in front of you. */
export const SIGN_GROUP = 1;
/** A sign floats at least this high (m): above a small creature's head, and clear of the chase camera's view past your shoulders. */
export const SIGN_MIN_Y = 1.25;
const BURST = 12;
const BURST_SEC = 1.1;

export class EmoteKit {
  private readonly mats = new Map<Emote, StandardMaterial>();
  private readonly signs: Mesh[] = [];
  private readonly pool: { m: Mesh; t: number; x: number; y: number; z: number; dx: number; dz: number }[] = [];
  private next = 0;

  constructor(private readonly scene: Scene, count: number) {
    for (const e of EMOTES) this.mats.set(e, glyph(scene, e));
    for (let i = 0; i < count; i++) {
      const p = MeshBuilder.CreatePlane(`sanct_sign${i}`, { size: 0.5 }, scene);
      p.billboardMode = Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.setEnabled(false); p.renderingGroupId = SIGN_GROUP;
      this.signs.push(p);
    }
    for (let i = 0; i < BURST; i++) {
      const p = MeshBuilder.CreatePlane(`sanct_heart${i}`, { size: 0.28 }, scene);
      p.billboardMode = Mesh.BILLBOARDMODE_ALL; p.isPickable = false; p.material = this.mats.get('heart')!; p.setEnabled(false); p.renderingGroupId = SIGN_GROUP;
      this.pool.push({ m: p, t: -1, x: 0, y: 0, z: 0, dx: 0, dz: 0 });
    }
  }

  /**
   * lane/finish-p6 (sanctuary.bodyTrimOn): the signs and hearts are drawn into the phone shadow map as MOVERS from the start
   * (ShadowCache.markShadowMover, trim-3v3's pass-ring precedent). Hidden when the cache baked, each one's first showing re-baked the
   * whole garden into the map (measured: 290 draws on that frame sideways, against 184 steady). As movers they cost their own draw
   * while shown and nothing hidden: the map is the same picture, only when it is re-made changes.
   */
  shadowMovers(): void {
    for (const s of this.signs) markShadowMover(s);
    for (const h of this.pool) markShadowMover(h.m);
  }

  /** Creature `i`'s sign at (x, y, z), or none. A sign bobs gently. */
  sign(i: number, e: Emote | null, x: number, y: number, z: number, t: number): void {
    const s = this.signs[i];
    if (!s) return;
    if (!e) { if (s.isEnabled()) s.setEnabled(false); return; }
    const m = this.mats.get(e)!;
    if (s.material !== m) s.material = m;
    if (!s.isEnabled()) s.setEnabled(true);
    s.position.set(x, Math.max(y, SIGN_MIN_Y) + Math.sin(t * 3 + i) * 0.04, z);
    const k = e === 'sleep' ? 0.85 + Math.sin(t * 1.5) * 0.1 : 1;
    s.scaling.set(k, k, k);
  }

  /** A burst of `n` hearts rising from (x, y, z). */
  burst(x: number, y: number, z: number, n = 5): void {
    for (let i = 0; i < n; i++) {
      const h = this.pool[this.next]; this.next = (this.next + 1) % this.pool.length;
      const a = (i / n) * Math.PI * 2 + n;
      h.t = 0; h.x = x; h.y = y; h.z = z; h.dx = Math.cos(a) * 0.35; h.dz = Math.sin(a) * 0.35;
      h.m.setEnabled(true);
    }
  }

  /** Signs and hearts on screen now (the rig reads it). */
  shown(): number { return this.signs.filter((s) => s.isEnabled()).length + this.pool.filter((h) => h.t >= 0).length; }

  frame(dt: number): void {
    for (const h of this.pool) {
      if (h.t < 0) continue;
      h.t += dt;
      const k = h.t / BURST_SEC;
      if (k >= 1) { h.t = -1; h.m.setEnabled(false); continue; }
      h.m.position.set(h.x + h.dx * k, h.y + k * 0.9, h.z + h.dz * k);
      const s = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      h.m.scaling.set(s, s, s);
    }
  }

  dispose(): void {
    for (const s of this.signs) s.dispose();
    for (const h of this.pool) h.m.dispose();
    for (const m of this.mats.values()) { m.emissiveTexture?.dispose(); m.dispose(); }
  }
}
