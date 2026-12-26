// What a job of the outfits rig is handed (./rig.mts builds it; the jobs are plain .ts so the type lives here).
import type { Page } from 'playwright-core';

export interface Ctx {
  out: string;
  /** a fresh page on the bundle: tier, feel-panel values, viewport */
  open(o?: { tier?: 'desktop' | 'mobile'; feel?: Record<string, number>; w?: number; h?: number; bg?: string }): Promise<Page>;
  /** call window.__OF.<fn>(...args) */
  of<T = unknown>(page: Page, fn: string, ...args: unknown[]): Promise<T>;
  /** the canvas as a PNG buffer */
  shot(page: Page): Promise<Buffer>;
}
