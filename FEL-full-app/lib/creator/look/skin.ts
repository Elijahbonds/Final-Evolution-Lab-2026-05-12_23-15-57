// THE SKIN, the pure half (lane/builder-bar, 2026-12-25): the tones the new builder offers, and small questions about a doc's skin block. No Babylon.
import type { CreatorDoc, CreatorSkin, SkinAmount, SkinScar } from './doc';
import { sanitizeSkin } from './sanitize';

/** True when the block draws something (its colour rule alone draws nothing). */
export const hasSkinMarks = (K: CreatorSkin | null | undefined): boolean => !!K && !!(K.freckles || K.moles || K.patches || K.lines || K.stubble || K.flush || K.scars?.length);
/** True when the marks stay on the head and neck. */
export const headOnly = (K: CreatorSkin): boolean => !(K.freckles || K.moles || K.patches || K.flush);

/** Twelve depths, pale to deep, each in three undertones. Rosy leans to red, golden to yellow and olive; every one stays a person's colour. */
export const UNDERTONES = ['rosy', 'even', 'golden'] as const;
export type Undertone = typeof UNDERTONES[number];
export const UNDERTONE_LABELS: Record<Undertone, string> = { rosy: 'Rosy', even: 'Even', golden: 'Golden' };
export const TONES: Record<Undertone, readonly string[]> = {
  rosy: ['#F6D9CC', '#EFC8B6', '#E4B39D', '#D69B83', '#C5846B', '#B06F57', '#985C47', '#7F4A39', '#683A2D', '#522D24', '#3F221C', '#2E1916'],
  even: ['#F5DBC7', '#EDCAB0', '#E1B595', '#D29D7A', '#C08661', '#AA704D', '#925C3D', '#794A30', '#623A26', '#4D2D1E', '#3B2218', '#2B1913'],
  golden: ['#F3DDC0', '#EACCA5', '#DDB787', '#CD9F6B', '#BA8852', '#A4723F', '#8B5D31', '#734B27', '#5C3A1F', '#482D19', '#372214', '#291910'],
};
/** Which swatch a colour is, or the nearest one. */
export function nearestTone(hex: string): { under: Undertone; i: number; exact: boolean } {
  const rgb = (h: string): number[] => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)), p = rgb(hex); let best = { under: 'even' as Undertone, i: 5, exact: false }, d = Infinity;
  for (const under of UNDERTONES) TONES[under].forEach((h, i) => { const q = rgb(h), e = q.reduce((s, v, k) => s + (v - p[k]) ** 2, 0); if (e < d) { d = e; best = { under, i, exact: e === 0 }; } });
  return best;
}

export const SKIN_AMOUNT_LABELS: Record<SkinAmount, string> = { freckles: 'Freckles', moles: 'Moles', patches: 'Vitiligo', lines: 'Lines of age', stubble: 'Stubble', flush: 'Natural colour' };
export const SCAR_LABELS: Record<SkinScar, string> = { brow: 'Brow', cheek: 'Cheek', forehead: 'Forehead', chin: 'Chin', lip: 'Lip' };

/** Change the skin block through the sanitiser; an empty block leaves the doc. */
export function withSkin<D extends Pick<CreatorDoc, 'skin'>>(doc: D, patch: Partial<CreatorSkin>): D {
  const skin = sanitizeSkin({ ...(doc.skin ?? {}), ...patch }), out = { ...doc };
  if (skin) out.skin = skin; else delete out.skin;
  return out;
}
