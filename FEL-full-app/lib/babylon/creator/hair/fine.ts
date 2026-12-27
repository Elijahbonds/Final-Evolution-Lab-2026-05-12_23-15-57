// THE HAIR LIBRARY'S SHEET (lane/builder-bar, 2026-12-25). Pure. What is where on the one picture the finished bodies' hair shares (painted by scripts/avatar/hair/atlas.ts;
// the files are in public/models/hair). Sixteen bands side by side, each repeating down the sheet:
//   0–6   the cut through one field of coils at seven heights, root to tip: stacked a millimetre or two apart they are coily hair, a tight cut or a beard
//   7     combed hair    8  a three-strand plait    9  plain (cloth, beads, skin)
//   10–12 a lock of straight hair, root at v 0, parting and ending raggedly by v 1    13  a few single hairs    14  a curl    15  coils, close

export const FINE_BANDS = 16;
/** The old kit's bands (geo.TEX: streak, plait, coil, plain) on this sheet. */
export const FINE_OF = [7, 8, 15, 9] as const;
export const FB = { cut: 0, cuts: 7, comb: 7, plait: 8, plain: 9, lock: 10, locks: 3, wisp: 13, curl: 14, coils: 15 } as const;
/** Kept off each side of a band, as a share of it; the pattern runs on into it. */
export const FINE_MARGIN = 0.05;
export const FINE_FILES = { albedo: '/models/hair/hair.webp', normal: '/models/hair/hair_n.webp', phone: '/models/hair/hair.phone.webp' } as const;
/** u on the sheet for a place `x` (0..1) across a band. */
export const fineU = (band: number, x: number): number => (band + FINE_MARGIN + (1 - 2 * FINE_MARGIN) * x) / FINE_BANDS;
