import { feel } from '@/lib/feel-panel/feel';

export const P7_PURPLE_GLASS = 0;
export const P7_READABLE_FLOOR = 1;
export const P7_FIRST60_ONBOARDING = 1;
export const P7_PLAIN_WORDS = 1;
export const P7_ME_AND_SHOP = 1;
export const P7_CLEAR_RESULTS_EMPTY = 1;

function envEnabled(name: string): boolean {
  if (typeof process === 'undefined' || !process.env) return false;
  const v = (process.env[name] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

export const isP7PurpleGlassOn = (): boolean =>
  envEnabled('FEL_P7_PURPLE_GLASS') || feel('ui.p7PurpleGlass', P7_PURPLE_GLASS) >= 0.5;
export const isP7ReadableFloorOn = (): boolean =>
  envEnabled('FEL_P7_READABLE_FLOOR') || feel('ui.p7ReadableFloor', P7_READABLE_FLOOR) >= 0.5;
export const isP7First60On = (): boolean =>
  envEnabled('FEL_P7_FIRST60_ONBOARDING') || feel('ui.p7First60Onboarding', P7_FIRST60_ONBOARDING) >= 0.5;
export const isP7PlainWordsOn = (): boolean =>
  envEnabled('FEL_P7_PLAIN_WORDS') || feel('ui.p7PlainWords', P7_PLAIN_WORDS) >= 0.5;
export const isP7MeAndShopOn = (): boolean =>
  envEnabled('FEL_P7_ME_AND_SHOP') || feel('ui.p7MeAndShop', P7_ME_AND_SHOP) >= 0.5;
export const isP7ClearResultsEmptyOn = (): boolean =>
  envEnabled('FEL_P7_CLEAR_RESULTS_EMPTY') || feel('ui.p7ClearResultsEmpty', P7_CLEAR_RESULTS_EMPTY) >= 0.5;
