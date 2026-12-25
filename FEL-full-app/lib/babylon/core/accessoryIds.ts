// What can be worn on a body, by name (moved out of accessories.ts, lane/builder-bar 2026-12-25). Pure, no Babylon: who wears which body (heroOneWho.ts) is asked by pages
// and routes that must never load the 3D code (lib/assess/replay.test.ts).

export type AccessoryId = 'headband' | 'wristbands' | 'armsleeve' | 'legsleeve' | 'crewsocks' | 'chain' | 'armband' | 'kneesleeve' | 'wideband';
/** lane/variety-presentation (2026-12-08) appended `armband` (an elastic band round the biceps), `kneesleeve` (a compression sleeve
 *  at the top of the shin) and `wideband` (the wide terry headband): built here in code like the rest, dealt to NPCs only through
 *  npcVariety.ts (knob `look.npcAccessoryVariety`), never to the player unless their Closet asks. */
export const ACCESSORY_IDS: readonly AccessoryId[] = ['headband', 'wristbands', 'armsleeve', 'legsleeve', 'crewsocks', 'chain', 'armband', 'kneesleeve', 'wideband'];
