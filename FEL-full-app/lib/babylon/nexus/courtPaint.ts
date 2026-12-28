// EACH COURT'S OWN FLOOR (owner 2026-12-26: "Should each basketball court get its own floor color, and should Night Rooftop get darker?"
// -> "Yes to both"; docs/OWNER-DECISIONS.md). `court.ownFloor`, on since 2026-12-27 (owner, shown the pictures: "I like them. Turn it on");
// 0 = every picked court on the same blue, as before.
//
// What was true (photographed 2026-12-26, scripts/probes/court-look): Blossom Park, Orbit, the Canopy Court and the Night Rooftop swap the
// sky and the scenery under ONE court, the spec's blue with white lines, and that floor is most of a phone's picture.
//
// This repaints the canvas the court's floor already has: the same 1024 px texture, the same lines in the same places (they are where the
// rules are), in the place's own colours. No mesh, material, texture or draw is added, so the phone rows cannot move. Venice is not in the
// table: it keeps its blue (its floor is another file's, visual/CourtSurface.ts).
//
// THE RULES A PALETTE IS HELD TO (courtPaint.test.ts on the paint, scripts/probes/court-look on the screen):
//   · the lines are light and the floor and the paint area are both dark enough for 3:1 against them;
//   · no floor near the player's ring (cyan), the ball (orange), the home shirt (teal);
//   · any two courts differ in more than the red-green axis: in lightness, in blue against yellow, in the colour of the lines, or in
//     how far the paint area stands off the floor.
import { Color3, DynamicTexture, PBRMaterial, type Scene, type TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { rooftopNightOn } from './rooftopNight';
import type { CourtLocationId } from './courtLocations';

/** `court.ownFloor`'s shipped value. 1 = each picked court its own floor (owner 2026-12-27). */
export const COURT_OWN_FLOOR = 1;
export function courtOwnFloorOn(): boolean { return feel('court.ownFloor', COURT_OWN_FLOOR) >= 0.5; }

export interface CourtPaint {
  /** The playing surface, inside the outer line. */
  floor: string;
  /** The paint area: the key and the free-throw half circle. */
  key: string;
  line: string;
  /** The border outside the outer line, and the raised kerb round it. */
  apron: string; kerb: string;
  /** A dark edge drawn under the player's ring, on the ring's own canvas (visual/PlayerRing), where the floor is too light for the ring alone. */
  ringEdge?: string;
}
/** Courts that are NOT in this table on purpose (2026-12-28, joining lane/court-look with the three courts of nexus/courtSets.ts):
 *  the Rec Gym, the Lot Court and the Night Run paint their own floor in their decorate() (boards, blacktop, a gloss floor), which
 *  reads the stock court's paint and lines off the canvas. A palette here would be drawn first and painted over, and would hand its kerb
 *  colour to a court that has its own. So `court.ownFloor` does not touch them. A LOOK DECISION, flagged for the owner. */
export const SET_FLOOR_COURTS = ['recgym', 'lot', 'nightrun'] as const satisfies readonly CourtLocationId[];
export type OwnFloorCourt = Exclude<CourtLocationId, 'venice' | (typeof SET_FLOOR_COURTS)[number]>;

export const COURT_PAINT: Readonly<Record<OwnFloorCourt, CourtPaint>> = {
  blossom: { floor: '#8b5262', key: '#4a2242', line: '#fff4ea', apron: '#4a2242', kerb: '#e2cdd0', ringEdge: '#12040f' },
  orbit: { floor: '#1a1160', key: '#54489a', line: '#eef4ff', apron: '#100b34', kerb: '#8f94b8' },
  canopy: { floor: '#2a451f', key: '#4e341c', line: '#fbf3cf', apron: '#1a2d14', kerb: '#8d8468' },
  rooftop: { floor: '#2d2b31', key: '#5c1f2c', line: '#ffd45e', apron: '#17171c', kerb: '#4a4a55' },
};

/** Pure: a place's paint, or null (Venice, an unknown place, the knob off). */
/** (the rooftop's night, court.rooftopNight, is drawn on the rooftop's own dark floor: its lamps would light a blue one) */
export function courtPaintFor(location: string | null | undefined, on: boolean = courtOwnFloorOn() || (location === 'rooftop' && rooftopNightOn())): CourtPaint | null {
  if (!on || !location) return null;
  return (COURT_PAINT as Record<string, CourtPaint | undefined>)[location] ?? null;
}

/** The half court's lines on the canvas, px of COURT_TEX. The same numbers as NexusWebScene's `case 'halfcourt'`: a line is where the rule
 *  is (courtPaint.test.ts reads that source and fails if the two part). */
export const COURT_TEX = 1024;
export const HALF_COURT = { inset: 40, keyHalf: 150, keyDeep: 190, ftR: 150, arcR: 380, arcFrom: 0.35, lineW: 6 } as const;

/** Pure drawing: the whole court in the place's colours. */
export function drawCourtPaint(g: CanvasRenderingContext2D, S: number, P: CourtPaint): void {
  const H = HALF_COURT, q = S / COURT_TEX, m = H.inset * q, c = S / 2, kh = H.keyHalf * q, ky = (H.inset + H.keyDeep) * q;
  g.globalAlpha = 1;
  g.fillStyle = P.apron; g.fillRect(0, 0, S, S);
  g.fillStyle = P.floor; g.fillRect(m, m, S - 2 * m, S - 2 * m);
  g.fillStyle = P.key; g.fillRect(c - kh, m, 2 * kh, H.keyDeep * q);
  g.beginPath(); g.arc(c, ky, H.ftR * q, 0, Math.PI); g.fill();
  g.strokeStyle = P.line; g.lineWidth = H.lineW * q; g.lineCap = 'round';
  g.strokeRect(m, m, S - 2 * m, S - 2 * m);
  g.strokeRect(c - kh, m, 2 * kh, H.keyDeep * q);
  g.beginPath(); g.arc(c, ky, H.ftR * q, 0, Math.PI); g.stroke();
  g.beginPath(); g.arc(c, m, H.arcR * q, H.arcFrom, Math.PI - H.arcFrom); g.stroke();
}

/** Repaint the built court's own floor canvas under `root`. False when there is nothing to paint (the knob off, Venice, no canvas). The
 *  floor's colour is left on the texture for the wear pass, which chips the lines back to it (courtLocations.wearCourtPaint). */
export function paintCourtFloor(scene: Scene, root: TransformNode, location: string | null | undefined, P: CourtPaint | null = courtPaintFor(location)): boolean {
  if (!P) return false;
  const ground = root.getChildMeshes(false).find((m) => m.name === 'venue_ground');
  const mat = ground?.material;
  if (!(mat instanceof PBRMaterial)) return false;
  const tex = mat.albedoTexture;
  if (!(tex instanceof DynamicTexture)) return false;
  const g = tex.getContext() as CanvasRenderingContext2D | null;
  if (!g) return false;
  drawCourtPaint(g, tex.getSize().width, P);
  tex.update(false);
  mat.albedoColor = Color3.White();   // the spec's builder tints the canvas with the court's blue a second time (every line came out cyan, a gold one green): the paint is the paint
  if (P.ringEdge) ((scene.metadata ??= {}) as { felRingEdge?: string }).felRingEdge = P.ringEdge;   // the player's ring reads it when it draws
  tex.metadata = { ...(tex.metadata as object | null ?? {}), felFloorHex: P.floor };
  return true;
}
/** The floor colour paintCourtFloor left on this texture, or null. */
export const paintedFloorHex = (tex: DynamicTexture): string | null => (tex.metadata as { felFloorHex?: string } | null)?.felFloorHex ?? null;
