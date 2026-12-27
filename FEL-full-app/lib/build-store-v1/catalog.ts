// First-party FEL Build Store V1 catalog, palette lock, copy list, and inert V1.2 / Section 6 schema hooks.
// Cyber C-8, C-9, C-10, N-2, N-3, N-4:
//   - Strictly first-party FEL mini-games only (zero Venice dunk, zero KarateEndlessMode, zero third-party marks).
//   - Section 4 (V1.2 marketplace) & Section 6 (Community Server Launcher / Rep Carryover) fields are inert types only in V1.
//   - Palette lock: cyan #00E5FF, gold #FFD700, dark base #0B0F14, panel #121821, text #F4F7FA.

export const BUILD_STORE_PALETTE = {
  cyan: '#00E5FF',
  gold: '#FFD700',
  base: '#0B0F14',
  panel: '#121821',
  text: '#F4F7FA',
} as const;

export const BUILD_STORE_COPY = {
  metaTitle: 'FEL Build Store',
  storeSign: 'FEL Build Store',
  quickShelf: 'Quick Shelf',
  sound: 'Sound',
  staffPicksSign: "Elijah's Staff Picks",
  grabCopy: 'Grab Copy',
  quickPlay: 'Quick Play',
  saveOfflinePrefix: 'Save Offline',
  bestRun: 'Best run',
  noRunsYet: 'No runs yet',
  demoKioskPrompt: 'Play 60-Second Demo',
  takeItHome: 'Take It Home',
  backToAisle: 'Back to Aisle',
  yourShelf: 'Your Shelf',
  labLegend: 'Lab Legend',
  pocketCartridgePrefix: 'Pocket Cartridge',
  update: 'Update',
  cancel: 'Cancel',
  removeOfflineCopy: 'Remove Offline Copy',
  clearAllPrefix: 'Clear All Offline Cartridges',
  manageOfflineCopies: 'Manage Offline Copies',
  needsInternet: 'Needs Internet',
  zeroMbOffline: '0 MB saved offline',
  touchInspect: 'Inspect',
  touchPlay: 'Play',
  lowStorageWarning: (mb: number) =>
    `Not enough space to save this game. Free up about ${Math.max(1, Math.ceil(mb))} MB and try again.`,
} as const;

/** Section 4.1 optional V1.2 Creator Marketplace hooks — inert in V1 (never rendered when V1.2 flag is off). */
export interface BuildStoreMarketplaceV12Hooks {
  creatorId?: string;
  rentalPriceUsd?: number;
  rentalHours?: number;
  buyPriceUsd?: number;
  allAccessIncluded?: boolean;
  shelfDropAt?: string;
  ownership?: 'none' | 'rented' | 'owned' | 'pass';
}

/**
 * Section 6.1 optional Post-V1 Community Server Launcher & Rep Carryover hooks — inert in V1.
 * Cyber C-8 & C-9: never navigated, never launches protocols, never writes rep in V1.
 * Cyber N-2: neutral provider id ('partner_account') instead of third-party hardware/store names.
 */
export interface BuildStoreCommunityLauncherHooks {
  entryKind?: 'fel_native' | 'community_server_shortcut';
  externalLauncherUrl?: string;
  localLaunchProtocol?: string;
  repCarryoverSupported?: boolean;
  repIdentityProvider?: 'fel_account' | 'partner_account' | 'partner_server';
  repCarryoverFloor?: number;
}

export interface CartridgeAssetEntry {
  url: string;
  bytes: number;
  sha256?: string;
}

export interface BuildStoreGameBox
  extends BuildStoreMarketplaceV12Hooks,
    BuildStoreCommunityLauncherHooks {
  slug: string;
  title: string;
  shelfSide: 'left' | 'right';
  slotIndex: number;
  playPath: string;
  blurb: string;
  version: string;
  estimatedMb: number;
  masteryThreshold: number;
  staffPick?: boolean;
  staffNote?: string;
  demoFeatured?: boolean;
  screenshots: readonly [string, string];
  cartridgeAssets: readonly CartridgeAssetEntry[];
}

export const MAX_CATALOG_NOTE_LENGTH = 80;
const URL_PATTERN = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|org|net|io|gg|app)\b)/i;

/** Cyber N-4: plain-text catalog note hygiene (length limit + no URLs + no angle brackets). */
export function sanitizeCatalogNote(raw: string): string {
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned || URL_PATTERN.test(cleaned)) return '';
  return cleaned.slice(0, MAX_CATALOG_NOTE_LENGTH);
}

export const BUILD_STORE_CATALOG: readonly BuildStoreGameBox[] = [
  {
    slug: 'venice-lines',
    title: 'Venice Lines',
    shelfSide: 'left',
    slotIndex: 0,
    playPath: '/play/venice',
    blurb: 'Chain clean twilight lines along the boardwalk court.',
    version: '1.0.0',
    estimatedMb: 18,
    masteryThreshold: 1200,
    staffPick: true,
    staffNote: 'Try the night line first.',
    demoFeatured: true,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/venice-lines-1.webp', '/build-store/covers/venice-lines-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/venice-lines/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'storm-duel',
    title: 'Storm Duel',
    shelfSide: 'left',
    slotIndex: 1,
    playPath: '/play/duel',
    blurb: 'Read timing windows and trade clean counters under the lights.',
    version: '1.0.0',
    estimatedMb: 22,
    masteryThreshold: 1000,
    staffPick: true,
    staffNote: 'Read the counter before you swing.',
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/storm-duel-1.webp', '/build-store/covers/storm-duel-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/storm-duel/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'the-break',
    title: 'The Break',
    shelfSide: 'left',
    slotIndex: 2,
    playPath: '/play/skateboard',
    blurb: 'Hold speed through tight corners and stick every landing.',
    version: '1.0.0',
    estimatedMb: 24,
    masteryThreshold: 1500,
    staffPick: true,
    staffNote: 'Clean landing beats a rushed trick.',
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/the-break-1.webp', '/build-store/covers/the-break-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/the-break/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'twelve-yards',
    title: 'Twelve Yards',
    shelfSide: 'left',
    slotIndex: 3,
    playPath: '/play/football',
    blurb: 'Sprint quick-hit routes and beat the closing pocket.',
    version: '1.0.0',
    estimatedMb: 19,
    masteryThreshold: 900,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/twelve-yards-1.webp', '/build-store/covers/twelve-yards-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/twelve-yards/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'moonshot-derby',
    title: 'Moonshot Derby',
    shelfSide: 'right',
    slotIndex: 4,
    playPath: '/play/derby',
    blurb: 'Square up fastballs under the dusk sky for streak bonuses.',
    version: '1.0.0',
    estimatedMb: 21,
    masteryThreshold: 1400,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/moonshot-derby-1.webp', '/build-store/covers/moonshot-derby-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/moonshot-derby/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'the-loop',
    title: 'The Loop',
    shelfSide: 'right',
    slotIndex: 5,
    playPath: '/play/freerun',
    blurb: 'Keep flow alive across rooftops without breaking stride.',
    version: '1.0.0',
    estimatedMb: 26,
    masteryThreshold: 1100,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/the-loop-1.webp', '/build-store/covers/the-loop-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/the-loop/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'match-point',
    title: 'Match Point',
    shelfSide: 'right',
    slotIndex: 6,
    playPath: '/play/tennis',
    blurb: 'Fast rally angles with crisp timing and baseline pressure.',
    version: '1.0.0',
    estimatedMb: 17,
    masteryThreshold: 800,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/match-point-1.webp', '/build-store/covers/match-point-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/match-point/manifest.json', bytes: 4096 },
    ],
  },
  {
    slug: 'gate-crasher',
    title: 'Gate Crasher',
    shelfSide: 'right',
    slotIndex: 7,
    playPath: '/play/sprint',
    blurb: 'Explosive starts and split-second lane reads to the finish.',
    version: '1.0.0',
    estimatedMb: 16,
    masteryThreshold: 950,
    entryKind: 'fel_native',
    screenshots: ['/build-store/covers/gate-crasher-1.webp', '/build-store/covers/gate-crasher-2.webp'],
    cartridgeAssets: [
      { url: '/build-store/cartridges/gate-crasher/manifest.json', bytes: 4096 },
    ],
  },
] as const;

export function getStaffPicks(): readonly BuildStoreGameBox[] {
  return BUILD_STORE_CATALOG.filter((b) => b.staffPick);
}

export function getDemoFeaturedBox(): BuildStoreGameBox {
  return BUILD_STORE_CATALOG.find((b) => b.demoFeatured) ?? BUILD_STORE_CATALOG[0];
}
