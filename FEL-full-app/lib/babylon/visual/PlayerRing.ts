// PlayerRing — "add a stamina ring around the player and a player indicator so you know who you are controlling. Put
// an icon of their choice at the bottom that's relevant to their creator card — a basketball, musical note, camera,
// controller for gamer, dance" (owner, 2026-09-17).
//
// A flat ring at the feet whose arc is the stamina (the turbo tank where the mode has one), in the player's colour; a
// glyph puck LOW, beside the ring on the camera's right (owner: "put the icon low next to the stamina bar"). The ring rides
// the root; the puck follows the root each frame at a camera-relative offset; the glyph is drawn once, the arc only when it changes.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3, type Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { isKeptMode, sceneModeId } from '../scene/lookPolicy';

/** look.ringChevronFit (lane/fel-quality-phase1, Track 1 quick win T1.5): the tag's "this one is you" chevron was drawn to y 292 on a
 *  256 px texture, so only a flat band (y 236..256) was left of it: the stray dash under the badge. 1 = the whole triangle inside the
 *  texture (48 x 22 px, from the puck's outer edge to 4 px inside the foot); 0 = the old points, as before. Same texture, same plane. */
export const RING_CHEVRON_FIT = 1;
export const TAG_TEX_PX = 256;
/** The chevron's three points on the tag texture: [x, y] x 3. Pure. */
export function ringChevronPoints(fit: boolean = feel('look.ringChevronFit', RING_CHEVRON_FIT) >= 0.5): readonly [number, number][] {
  return fit ? [[104, 230], [152, 230], [128, 252]] : [[96, 236], [160, 236], [128, 292]];
}

// QA P1-01 (2026-09-27): the sports have their own glyphs. Every sport used to share the basketball, so a fighter's or a
// skater's ring carried a 🏀 into Storm Duel, Ring's Edge and Venice Lines.
export type RingIcon = 'basketball' | 'music' | 'camera' | 'controller' | 'dance' | 'art' | 'pen' | 'chef' | 'fashion'
  | 'martial' | 'skate' | 'snow' | 'surf' | 'golf' | 'soccer' | 'tennis' | 'volleyball' | 'football' | 'baseball';
/** The glyph per icon — emoji, which every platform's canvas draws (no font to ship). */
export const RING_GLYPH: Record<RingIcon, string> = {
  basketball: '🏀', music: '♪', camera: '🎥', controller: '🎮', dance: '💃', art: '🎨', pen: '✍', chef: '🍳', fashion: '👕',
  martial: '🥋', skate: '🛹', snow: '🏂', surf: '🏄', golf: '⛳', soccer: '⚽', tennis: '🎾', volleyball: '🏐', football: '🏈', baseball: '⚾',
};

/** The dark edge's whole width, px of the 256 px ring canvas: 9 px showing each side of the 14 px ring, inside the disc (108 + 16 < 128). */
export const RING_EDGE_PX = 32;

export interface PlayerRingHandle { set(stamina01: number): void; setIcon(icon: RingIcon): void; /** GC-7: hide the ring and glyph during play — boost reads on the HUD bar instead. */ setPlayVisible(on: boolean): void; /** lane/hoops-powers: the ring's arc in another colour (an evolution's), null = its own again — the same disc and texture, no new draw. Optional: a mode that never tints never calls it. */ setTint?(hex: string | null): void; dispose(): void }

/** True when a MODE mounted its own ring in this scene (1v1, 3v3, 3PT, dunk, the three fight modes) — the harness stays out. */
export function modeOwnsPlayerRing(scene: Scene): boolean { return !!(scene.metadata as { felPlayerRingMode?: boolean } | null)?.felPlayerRingMode; }

export function mountPlayerRing(scene: Scene, root: TransformNode, opts: { color?: string; icon?: RingIcon; radius?: number; stamina?: boolean; harness?: boolean; y?: number } = {}): PlayerRingHandle {
  if (!opts.harness) ((scene.metadata ??= {}) as { felPlayerRingMode?: boolean }).felPlayerRingMode = true;   // PLAYER RING (all modes, 2026-09-17): a mode's own ring wins
  const baseColor = Color3.FromHexString(opts.color ?? '#22d3ee'); let color = baseColor; const R = opts.radius ?? 0.62;
  // the ring: a disc at the feet with a dynamic texture (an arc for the stamina over a faint full ring)
  const ring = MeshBuilder.CreateDisc('player_ring', { radius: R, tessellation: 48 }, scene);
  ring.rotation.x = Math.PI / 2; ring.position.y = (opts.y ?? 0) + 0.025; ring.parent = root;   // `y`: the hero's ground in root space (a kart's root sits at axle height) ring.isPickable = false; ring.renderingGroupId = 0;
  const tex = new DynamicTexture('player_ring_tex', { width: 256, height: 256 }, scene, false); tex.hasAlpha = true;
  const mat = new StandardMaterial('player_ring_mat', scene); mat.diffuseTexture = tex; mat.emissiveTexture = tex; mat.opacityTexture = tex; mat.disableLighting = true; mat.backFaceCulling = false; mat.useAlphaFromDiffuseTexture = true;
  ring.material = mat;
  let drawn = -1;
  const draw = (v: number) => {
    const ctx = tex.getContext() as CanvasRenderingContext2D; ctx.clearRect(0, 0, 256, 256);
    const c = 128, rad = 108, hex = color.toHexString();
    // owner 2026-12-26 (court.ownFloor): the court's own dark edge under the ring, on this same canvas (nexus/courtPaint.ts ringEdge; none = as before)
    const edge = (scene.metadata as { felRingEdge?: string } | null)?.felRingEdge;
    if (edge) { ctx.lineWidth = RING_EDGE_PX; ctx.strokeStyle = edge; ctx.beginPath(); ctx.arc(c, c, rad, 0, Math.PI * 2); ctx.stroke(); }
    ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.arc(c, c, rad, 0, Math.PI * 2); ctx.stroke();   // the full ring, faint
    if (v > 0.005) { ctx.strokeStyle = hex; ctx.beginPath(); ctx.arc(c, c, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v); ctx.stroke(); }   // the stamina arc, from the top clockwise
    tex.update(); drawn = v;
  };
  draw(opts.stamina === false ? 1 : 1);
  // the indicator: a billboard puck LOW beside the ring, on the camera's right, with the glyph
  const tag = MeshBuilder.CreatePlane('player_tag', { width: 0.42, height: 0.42 }, scene);
  tag.billboardMode = Mesh.BILLBOARDMODE_ALL; tag.isPickable = false;
  const right = new Vector3(1, 0, 0);
  const follow = scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera; if (cam) { cam.getDirectionToRef(Vector3.Right(), right); right.y = 0; if (right.lengthSquared() < 1e-4) right.set(1, 0, 0); right.normalize(); }
    const at = root.getAbsolutePosition();
    tag.position.set(at.x + right.x * (R + 0.24), at.y + (opts.y ?? 0) + 0.2, at.z + right.z * (R + 0.24));
  });
  const tagTex = new DynamicTexture('player_tag_tex', { width: 256, height: 256 }, scene, false); tagTex.hasAlpha = true;
  const tagMat = new StandardMaterial('player_tag_mat', scene); tagMat.diffuseTexture = tagTex; tagMat.emissiveTexture = tagTex; tagMat.opacityTexture = tagTex; tagMat.disableLighting = true; tagMat.backFaceCulling = false; tagMat.useAlphaFromDiffuseTexture = true;
  tag.material = tagMat;
  const drawTag = (icon: RingIcon) => {
    const ctx = tagTex.getContext() as CanvasRenderingContext2D; ctx.clearRect(0, 0, 256, 256);
    const hex = color.toHexString();
    ctx.fillStyle = 'rgba(8,10,14,0.72)'; ctx.beginPath(); ctx.arc(128, 128, 96, 0, Math.PI * 2); ctx.fill();   // the puck
    ctx.lineWidth = 10; ctx.strokeStyle = hex; ctx.beginPath(); ctx.arc(128, 128, 96, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '110px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff'; ctx.fillText(RING_GLYPH[icon], 128, 136);
    const ch = isKeptMode(sceneModeId(scene)) ? ringChevronPoints(false) : ringChevronPoints(); ctx.fillStyle = hex; ctx.beginPath(); ctx.moveTo(ch[0][0], ch[0][1]); ctx.lineTo(ch[1][0], ch[1][1]); ctx.lineTo(ch[2][0], ch[2][1]); ctx.closePath(); ctx.fill();   // the chevron: this one is you
    tagTex.update();
  };
  drawTag(opts.icon ?? 'basketball');
  let playVisible = true;
  const syncVis = () => { ring.setEnabled(playVisible); tag.setEnabled(playVisible); };
  return {
    set(v: number) { const q = Math.round(Math.max(0, Math.min(1, v)) * 50) / 50; if (q !== drawn) draw(q); },
    setIcon(icon: RingIcon) { drawTag(icon); },
    setTint(hex: string | null) { const next = hex ? Color3.FromHexString(hex) : baseColor; if (next.equals(color)) return; color = next; draw(drawn < 0 ? 1 : drawn); },
    setPlayVisible(on: boolean) { if (on === playVisible) return; playVisible = on; syncVis(); },
    dispose() { scene.onBeforeRenderObservable.remove(follow); ring.dispose(); tag.dispose(); tex.dispose(); tagTex.dispose(); mat.dispose(); tagMat.dispose(); },
  };
}
