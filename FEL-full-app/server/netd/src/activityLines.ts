// THE ONLY LINES A PARTY MEMBER'S "what they are doing" MAY BE (2026-12-26). Teens get no free text in a party (owner,
// 2026-10-20), and this line is shown to everyone in it. It was any 40 characters a page sent, so a changed page could
// type into it. Now it is one of these, or nothing. The page reads the same list (lib/party/social/activity.ts), on what
// it sends and on what it is sent, so it holds before the server is redeployed.
//
// A new mode needs its line here: lib/party/social/activityLines.test.ts names any that is missing. Until then the member
// list shows "In the menus" for it. The strings are the ones shipped pages already send: do not reword one without
// keeping the old one beside it for a release. No import: netd is built on its own.

const PLAYING = [
  '1v1 Streetball', '3v3', 'Adventure', 'Adventure Battle Royale', 'Aeroaces', 'Baseball', 'Bigair', 'Brain Brawl', 'Carnival',
  'City', 'Coast Zone', 'Dance', 'Derby', 'Downtown', 'Duel', 'Dunkduel', 'Flight Night', 'Football', 'Freerun', 'Golf',
  'Karate Endless (co-op)', 'Karate Vs', 'Mixedcombat', 'Penalty', 'Physics Arena', 'Physics Arena 3pt', 'Physics Arena 3v3',
  'Physics Arena Soccer', 'Physics Arena Soccer 3v3', 'Sanctuary', 'Showdown', 'Skateboard', 'Snowboard', 'Snowboard Slalom',
  'Soccer', 'Sprint', 'Surf', 'Tennis', 'Tiebreak', 'Velocitykart', 'Venice Hub', 'Volleyball', 'Who Scene It',
];

const LINES: ReadonlySet<string> = new Set([
  'Picking a game',
  ...PLAYING.map((t) => `Playing ${t}`),
  // the courts a host starts from (lib/adventure/city/cityLinks.ts, lib/adventure/venice/hubReturn.ts)
  ...['Venice Court 1', 'Venice Court 2', 'The Commons Courts', 'The Lantern Gym'].map((c) => `In Lanternside · ${c}`),
  ...[1, 2, 3, 4].map((n) => `At Venice Beach · Court ${n}`),
]);

/** The line itself when it is one of ours, else null. */
export const knownActivity = (v: unknown): string | null => (typeof v === 'string' && LINES.has(v) ? v : null);
