// THE TYPEWRITER FACE's scope (docs/QUALITY-PLAN.md Q16). Which source files are "pages outside games and tools", by the same
// four folders the 2026-12-29 count left out (734 uses, 518 outside them): the game hosts, the Studio, the developer pages and
// the feel panel. Pure, so the test and the probe (scripts/probes/quality-p6/mono-read.mts) sort a file the same way.
export type MonoScope = 'page' | 'game' | 'tool';

export function monoScope(rel: string): MonoScope {
  if (rel.startsWith('components/games/')) return 'game';
  if (rel.startsWith('components/studio/') || rel.startsWith('app/dev/') || rel.startsWith('components/feel-panel/')) return 'tool';
  return 'page';
}

/** Page files whose words are NOT moved off the typewriter face by ui.monoWords, each for a stated reason. A prefix (it ends
 *  with a slash) covers a folder. The uses in them are counted under "unsorted" in ./mono-allow.json. */
export const MONO_HELD: Readonly<Record<string, string>> = {
  'app/play/': 'a game, a 3D place or a camera session (the switch never applies under /play/<anything>)',
  'components/controller-link/': 'the phone pad and the TV stage (the switch never applies there)',
  'components/party/phone-party-panel.tsx': 'drawn on the phone pad',
  'app/screen/': 'the TV stage',
  'app/admin/': 'an owner tool',
  'app/owner/': 'an owner tool',
  'components/metrics-dashboard.tsx': 'an owner tool',
  'components/dev/': 'a developer tool',
  'components/nexus-studio/': 'a studio tool',
  'components/arena-view.tsx': 'a money page (Lab Credits entries and prizes)',
  'components/arena/': 'a money page (Practice Duels)',
  'app/arena/': 'a money page (Practice Duels)',
  'components/cards/': 'a money page (the card shop)',
  'components/cards-view.tsx': 'a money page (the card shop)',
  'components/shop-view.tsx': 'a money page (the shop)',
  'components/wallet/': 'a money page (the wallet)',
  'components/dual-wallet-chip.tsx': 'a money read (the wallet chip)',
  'components/coach-store/': 'a money page (the coach store)',
  'components/season-pass-track.tsx': 'a money page (the season pass)',
  'components/signature/program-page.tsx': 'a money page (a program\'s price)',
  'app/press/': 'a money page (the book shop and its receipt)',
  'app/consent/': 'a consent page (approved notices)',
  'app/guardian/': 'a guardian page (approved notices)',
  'components/creator/look-consent.tsx': 'a consent notice',
  'components/ai-disclosure.tsx': 'a disclosure line',
  'components/credits/': 'licence credits',
  'components/closet/': 'the Closet is being rebuilt on another branch (docs/OWNER-DECISIONS.md)',
  'components/closet-view.tsx': 'the Closet is being rebuilt on another branch (docs/OWNER-DECISIONS.md)',
};

/** The reason a page file is held, or null. */
export function monoHeld(rel: string): string | null {
  for (const [k, why] of Object.entries(MONO_HELD)) if (k.endsWith('/') ? rel.startsWith(k) : rel === k) return why;
  return null;
}
