// THE KIT BUTTON's scope (docs/QUALITY-PLAN.md Q15). Which source files are "pages outside running games", and which page
// files are never moved onto the kit's button by a mechanical pass: money, legal, consent and age pages (owner's rule: a
// button's price, legal line and checkout behaviour are not touched, so those pages are skipped whole), plus the Closet, which
// is being rebuilt on another branch. Pure: the probe (scripts/probes/quality-p6/button-read.mts) and
// tests/quality/kit-buttons.test.tsx sort a file the same way.
export type ButtonScope = 'page' | 'game' | 'tool';

export function buttonScope(rel: string): ButtonScope {
  if (rel.startsWith('components/games/') || rel.startsWith('components/three/') || /^app\/play\/[^/]+\//.test(rel) || rel.startsWith('components/controller-link/') || rel.startsWith('app/screen/') || rel.startsWith('components/adventure/')) return 'game';
  if (rel.startsWith('components/studio/') || rel.startsWith('components/nexus-studio/') || rel.startsWith('app/studio/') || rel.startsWith('app/dev/') || rel.startsWith('components/dev/') || rel.startsWith('components/feel-panel/') || rel.startsWith('app/admin/') || rel.startsWith('app/owner/')) return 'tool';
  return 'page';
}

/** Page files a mechanical pass leaves alone, each for a stated reason. A key that ends with a slash covers a folder. */
export const BUTTON_HELD: Readonly<Record<string, string>> = {
  // money
  'components/wallet/': 'money: the wallet and its stores',
  'components/stripe/': 'money: checkout',
  'components/coach-store/': 'money: the coach store',
  'components/build-store-v1/': 'money: the build store',
  'components/cards/': 'money: the card shop',
  'components/cards-view.tsx': 'money: the card shop',
  'components/shop-view.tsx': 'money: the shop',
  'components/market-view.tsx': 'money: the marketplace',
  'components/pro-view.tsx': 'money: the subscription page',
  'components/season-pass-track.tsx': 'money: the season pass',
  'components/dual-wallet-chip.tsx': 'money: the wallet chip',
  'components/arena-view.tsx': 'money: Lab Credits entries and prizes',
  'components/arena/': 'money: Practice Duels',
  'components/ladder-view.tsx': 'money: the ladder and its prizes',
  'components/press/': 'money: the book shop',
  'components/kitchens/': 'money: the Kitchens shop',
  'components/signature/': 'money: programs and their prices',
  'components/creator-platform/': 'money: creator payouts',
  'components/coach-business/': 'money: the coach business pages',
  'components/tournaments/': 'money: tournament entries',
  'components/seller/': 'money: selling',
  'components/shop/': 'money: the shop',
  'components/pro/': 'money: the subscription',
  'components/rewards/': 'money: rewards bought with Lab Credits',
  'components/group-booking/': 'money: booking',
  'components/mp/': 'money: challenges that pay out shards and coins',
  'components/wallet-chip.tsx': 'money: the wallet chip',
  'components/coach/': 'the coach\'s business tool (billing, clients, adults only): a later batch with its own pictures',
  'app/coach/': 'the coach\'s business tool (billing, clients, adults only): a later batch with its own pictures',
  'app/books/': 'money', 'app/purchase-terms/': 'legal', 'app/store-terms/': 'legal', 'app/program/': 'money', 'app/sessions/': 'money: booked sessions',
  'app/store/': 'money', 'app/shop/': 'money', 'app/wallet/': 'money', 'app/market/': 'money', 'app/pro/': 'money', 'app/cards/': 'money',
  'app/press/': 'money', 'app/arena/': 'money', 'app/kitchens/': 'money', 'app/coaches/': 'money', 'app/checkout/': 'money',
  // legal, consent, age, account
  'app/consent/': 'consent', 'app/guardian/': 'consent', 'app/age/': 'the age step (teen safety)', 'app/privacy/': 'legal', 'app/terms/': 'legal',
  'app/coach-terms/': 'legal', 'app/legal/': 'legal', 'app/account/': 'account and data deletion',
  'components/age-step.tsx': 'the age step (teen safety)',
  'components/account/': 'account and data deletion',
  'components/consent/': 'consent',
  'components/privacy/': 'privacy and consent',
  'components/creator/look-consent.tsx': 'consent',
  'components/party/social/': 'teen safety: party chat, voice, blocking and reporting',
  // being rebuilt elsewhere
  'components/closet/': 'the Closet is being rebuilt on another branch (docs/OWNER-DECISIONS.md)',
  'components/closet-view.tsx': 'the Closet is being rebuilt on another branch (docs/OWNER-DECISIONS.md)',
};

/** The reason a page file is held, or null. */
export function buttonHeld(rel: string): string | null {
  for (const [k, why] of Object.entries(BUTTON_HELD)) if (k.endsWith('/') ? rel.startsWith(k) : rel === k) return why;
  return null;
}
