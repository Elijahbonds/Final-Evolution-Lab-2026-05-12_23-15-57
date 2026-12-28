// One published comparison table. A table holds only printed numbers: nothing is filled in between bands, sexes or ages.
import type { TestId } from '../tests';

export type Sex = 'male' | 'female';

export interface NormRow { sex: Sex; lo: number; hi: number; n: number; mean: number; sd: number }

export interface NormSource {
  title: string;
  year: number;
  who: string;
  sample: string;
  licence: string;
  url: string;
  /** What the screen says after "compared with". */
  short: string;
}

export interface NormTable {
  test: TestId;
  source: SourceId;
  /** How the source measured it. */
  measured: string;
  /** How ours differs. Never corrected without a published number. */
  gap: string;
  rows: NormRow[];
}

export type SourceId = 'japan2025' | 'finland2026';

export const SOURCES: Record<SourceId, NormSource> = {
  japan2025: {
    title: 'Physical fitness and motor ability survey, fiscal 2025 (Reiwa 7), Japan Sports Agency', year: 2025,
    who: 'Men and women in Japan who took the national fitness survey', sample: '151 to 1,459 people for each sex and 5-year age band',
    licence: 'Government of Japan standard terms of use: free reuse with credit, compatible with CC BY 4.0. Edited from the source.',
    url: 'https://www.e-stat.go.jp/', short: 'adults in Japan’s 2025 national fitness survey',
  },
  finland2026: {
    title: 'Koivunen, Laakkonen, Ahtiainen, Walker. Countermovement jump across the lifespan. Scand J Med Sci Sports 36:e70322', year: 2026,
    who: 'Adults in Finnish university studies (volunteers, not a national sample)', sample: '35 to 502 adults for each sex and 5-year age band used here',
    licence: 'CC BY 4.0', url: 'https://doi.org/10.1111/sms.70322', short: 'adults in Finnish jump studies',
  },
};
