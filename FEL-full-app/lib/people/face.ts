/**
 * ONE FACE (lane/one-face, 2026-12-30; the owner: "The coach section avatars should look good. Basically nothing should
 * look wonky"). Phase 1 of docs/PLAN-NOTHING-WONKY-10PHASE.md. People were drawn at least six ways across the app: grey
 * circles, gold squares, cyan rings, one letter here and two there. This is the one rule for a person's small picture:
 *
 *   picture   theirs if they have one and it loads; otherwise their initials on their own colour
 *   initials  first letter of the first and of the last word; a one-word name gives one letter
 *   colour    one of eight, picked by the name, so the same person is the same colour on every screen
 *             and a roster is not a row of identical grey circles
 *   sizes     five, no others: 24, 32, 48, 80, 160 px
 *
 * Pure: no React, no DOM. Knob ui.oneFace: 0 (each screen draws people as before).
 */
export const UI_ONE_FACE = 0;

export const FACE_SIZES = { xs: 24, sm: 32, md: 48, lg: 80, xl: 160 } as const;
export type FaceSize = keyof typeof FACE_SIZES;

/** Background and text for each of the eight. Every pair is at least 7:1 (face.test.ts measures it). */
export const FACE_COLOURS: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: '#123B4A', fg: '#BDEBFA' }, { bg: '#3B2A12', fg: '#F7DDA8' }, { bg: '#17402B', fg: '#BFF0D2' }, { bg: '#40192E', fg: '#F9C6DC' },
  { bg: '#2A2456', fg: '#D3CCFF' }, { bg: '#4A2414', fg: '#FFD0B8' }, { bg: '#14403F', fg: '#B6EEEA' }, { bg: '#3A3A14', fg: '#EFEDB0' },
];

const words = (name: string): string[] => name.trim().split(/[\s._-]+/).filter(Boolean);
/** Whole characters, so a name in any script (or one starting with an emoji) is not cut in half. */
const first = (w: string): string => Array.from(w)[0] ?? '';

/** The letters shown when there is no picture. Never empty: a nameless person is a dot. */
export function faceInitials(name: string | null | undefined): string {
  const w = words(name ?? ''); if (!w.length) return '·';
  return (w.length === 1 ? first(w[0]) : first(w[0]) + first(w[w.length - 1])).toLocaleUpperCase();
}

/** The same colour for the same name everywhere; case and stray spaces do not change it. */
export function faceColour(name: string | null | undefined): { bg: string; fg: string } {
  const key = words(name ?? '').join(' ').toLocaleLowerCase(); let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return FACE_COLOURS[(h >>> 0) % FACE_COLOURS.length];
}

/** The letters' size for a face (px): two letters fit inside every size. */
export function faceFontPx(size: FaceSize): number { return Math.max(11, Math.round(FACE_SIZES[size] * 0.38)); }

/** Only a picture address a browser may load as an image: https, a site path, or an inline image. Anything else is no picture. */
export function facePicture(url: string | null | undefined): string | null {
  const u = (url ?? '').trim(); if (!u) return null;
  return /^https:\/\//i.test(u) || /^\/[^/]/.test(u) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(u) || /^blob:/i.test(u) ? u : null;
}
