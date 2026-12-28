/**
 * LANTERNSIDE, PHASE C3 — the real services' cards and the way back from their pages (lane/city-c3; docs/WORLD-LOCATIONS-SPEC.md §6
 * phase 3 "The real services", §3.1, §3.4, §3.6, §3.7, §5.4 step 5; owner 2026-12-07 pick 4 "Real services": buildings open the
 * real pages, and payments, prices and legal text stay on those pages exactly as now).
 *
 *   cards  each phase-3 place of the city's districts: its name, one line of what it is, and the pages its door opens (the spec
 *          card's routes, the page's own route: no page changes, no price, no terms). A door opens its page directly; the page
 *          keeps its own gates (sign-in, age, coaches only), so an adult-only page shows its card in the city and its own gate
 *          after the tap (lane brief: kids follow the age rules). Routes with an id in them (`/press/[slug]`, `/coach/[slug]`,
 *          `/session/[bookingId]`, `/education/course/[id]`) are reached from the page the door opens, never from the door.
 *   back   the "Back to the city" chip (components/shell/city-back-chip.tsx, the root layout's): on a page a service door opened
 *          (`?from=city&spot=<door>`, or the return mark naming that door while you are on one of its pages), a chip back to
 *          the city beside the door.
 *
 * LEAN ON PURPOSE, like cityLinks.ts: no import, so the chip (on every page, in the root layout) reads it without the city's or
 * Venice's world code. Pure apart from the session storage it is handed.
 */

export interface ServiceOpen {
  /** The button's words. */
  label: string;
  /** The page's own route (no query: the door adds `?from=city&spot=`). */
  href: string;
  /** A page that 404s while a server switch is off (lib/flags.ts): the button shows only while it is on. */
  flag?: 'liveSchedule' | 'coachStore';
}

export interface ServiceCard {
  id: string;
  name: string;
  district: string;
  /** How it stands: a door in a building's front, or a stand in the open (a board, a kiosk, a field's gate). lane/city-c4b: and
   *  the house looks (HouseLook: a closed door that opens soon, a stop panel, a billboard, a show board, the Tall Screen's foot). */
  look: 'door' | 'stand' | HouseLook;
  /** One line under the name: what it is (the spec card's "Looks"). */
  line: string;
  /** A second line where the place has a rule of its own (the page keeps it; the card only says so). */
  note?: string;
  opens: readonly ServiceOpen[];
  /** The façade's colours: the frame, the awning (or the stand's roof) and the lit opening (or the board's face). */
  colors: { frame: string; awning: string; lit: string };
  /** lane/city-c4b: other pages this door may open (a promo surface's promos), so the chip knows them too. */
  paths?: readonly string[];
  /** lane/city-finish: the door's game pages (an arts, sports or edges card's games): no chip there (the game's end screen brings
   *  you back), and the mark is kept there (it is the end screen's way back). */
  keep?: readonly string[];
}

/** The phase-3 places of the city's districts (docs/world-locations.json `phase: 3`; Venice's Juice Shack is Venice's own). */
export const SERVICE_CARDS: readonly ServiceCard[] = [
  // ── Crossroads Court (§3.1) ──
  {
    id: 'xr.board', name: 'The Callboard', district: 'crossroads', look: 'stand',
    line: 'This week\'s challenges pinned up, with the top three.',
    opens: [
      { label: 'Weekly challenges', href: '/signature' }, { label: 'Your challenges', href: '/profile/challenges' },
      { label: 'Versus', href: '/multiplayer' }, { label: 'Today\'s drill', href: '/train/today-drill' },
    ],
    colors: { frame: '#5A4632', awning: '#3A3D44', lit: '#C9A46A' },
    paths: ['/c', '/card'],   // lane/city-finish: the daily card's page and its challenge (§4c item 7), so the chip knows them
  },
  {
    id: 'xr.inkstand', name: 'The Inkstand', district: 'crossroads', look: 'stand',
    line: 'A green newsstand: the books, the feed and what is on tonight.',
    opens: [
      { label: 'Books', href: '/press' }, { label: 'The knowledge feed', href: '/learn/feed' },
      { label: 'On live tonight', href: '/live/schedule', flag: 'liveSchedule' },
    ],
    colors: { frame: '#2F5E3A', awning: '#3F7A4A', lit: '#F2E6C9' },
  },
  // ── The Commons (§3.4) ──
  {
    id: 'com.trail', name: 'The Fitness Trail', district: 'commons', look: 'stand',
    line: 'Stations along the park loop.',
    opens: [{ label: 'Your workout', href: '/workout' }],
    colors: { frame: '#6B5A3E', awning: '#4E7E40', lit: '#E8D9A8' },
  },
  // ── Hearth Market (§3.6) ──
  {
    id: 'mk.fuel', name: 'The Fuel Counter (diner)', district: 'market', look: 'door',
    line: 'A chrome diner with a neon cup. Food is flavour here, never a boost.',
    note: 'The kitchen page keeps its own rules for under-18s.',
    opens: [{ label: 'Today\'s meals', href: '/kitchens/fuel' }, { label: 'FEL Kitchens', href: '/kitchens' }],
    colors: { frame: '#C9D2DA', awning: '#D2453A', lit: '#FFE3A8' },
  },
  {
    id: 'mk.hall', name: 'The Market Hall', district: 'market', look: 'door',
    line: 'An iron-and-glass hall of stalls and long tables.',
    opens: [{ label: 'FEL Kitchens', href: '/kitchens' }],
    colors: { frame: '#3E4A52', awning: '#6E8A5A', lit: '#FFE9B8' },
  },
  {
    id: 'mk.latebowl', name: 'The Late Bowl (noodle bar)', district: 'market', look: 'door',
    line: 'Eight stools, paper lanterns and a steam vent.',
    opens: [{ label: 'Recipes', href: '/kitchens' }],
    colors: { frame: '#3A2A24', awning: '#B8432E', lit: '#FFC27A' },
  },
  {
    id: 'mk.bazaar', name: 'The Bazaar', district: 'market', look: 'door',
    line: 'A covered arcade of small shop fronts.',
    opens: [{ label: 'The Marketplace', href: '/market' }],
    colors: { frame: '#7A4E2E', awning: '#C98A2E', lit: '#FFE0A0' },
  },
  {
    id: 'mk.store', name: 'Shard & Coin (the store)', district: 'market', look: 'door',
    line: 'A bright corner shop. Every price is on the page.',
    opens: [
      { label: 'The coin store', href: '/store' }, { label: 'The shop', href: '/shop' },
      { label: 'Shards', href: '/shop/shards' }, { label: 'FEL Pro', href: '/pro' },
    ],
    colors: { frame: '#2E5A8A', awning: '#3FA6D8', lit: '#E8F6FF' },
  },
  {
    id: 'mk.ledger', name: 'The Ledger House (bank)', district: 'market', look: 'door',
    line: 'A stone hall with teller windows.',
    opens: [{ label: 'Your wallet', href: '/wallet' }],
    colors: { frame: '#C8BFA8', awning: '#8C8470', lit: '#FFF1CC' },
  },
  {
    id: 'mk.boost', name: 'The Boost Counter (boost cards)', district: 'market', look: 'door',
    line: 'One lit case of boost cards. These are not Creator Cards.',
    opens: [{ label: 'Boost cards', href: '/cards' }],
    colors: { frame: '#4A2E6A', awning: '#8A4FC9', lit: '#F0DDFF' },
  },
  {
    id: 'mk.press', name: 'The Pressroom (bookshop)', district: 'market', look: 'door',
    line: 'Shelves, armchairs and a press in the window.',
    opens: [{ label: 'Books', href: '/press' }, { label: 'Your library', href: '/press/library' }],
    colors: { frame: '#5A3A28', awning: '#2E4A6A', lit: '#FFE6B0' },
  },
  // ── Dawnline Campus (§3.7) ──
  {
    id: 'dl.gym', name: 'Dawnline Fitness (gym)', district: 'dawnline', look: 'door',
    line: 'A glass gym front: racks, a turf lane, a front desk.',
    opens: [
      { label: 'Train', href: '/train' }, { label: 'Build a program', href: '/train/build' },
      { label: 'Programs', href: '/train/programs' }, { label: 'Your progress', href: '/train/progress' },
      { label: 'Exercise library', href: '/train/library' }, { label: 'Your workout', href: '/workout' },
    ],
    colors: { frame: '#D8E2E8', awning: '#2E7FB8', lit: '#DDF2FF' },
  },
  {
    id: 'dl.field', name: 'The Measuring Field', district: 'dawnline', look: 'stand',
    line: 'Sprint lanes, a jump mat and a shooting lane. Each test keeps its own consent and save rules.',
    opens: [
      { label: 'The combine', href: '/train/combine' }, { label: 'Velocity', href: '/train/velocity' },
      { label: 'Jumps', href: '/train/jumps' }, { label: 'Speed', href: '/train/speed' }, { label: 'Shots', href: '/train/shots' },
    ],
    colors: { frame: '#F2F2F2', awning: '#3F8A4A', lit: '#FFFFFF' },
  },
  {
    id: 'dl.recovery', name: 'The Recovery Room', district: 'dawnline', look: 'door',
    line: 'Mats, a mirror and a rest corner behind frosted glass.',
    note: 'The Mirror shows estimated engagement, never a clinical measure.',
    opens: [
      { label: 'Readiness', href: '/train/readiness' }, { label: 'The Mirror', href: '/play/mirror' },
      { label: 'Assessment', href: '/play/mirror/assess' }, { label: 'Correctives', href: '/play/mirror/correctives' },
    ],
    colors: { frame: '#B8C8CC', awning: '#7FA8B0', lit: '#EAF6F4' },
  },
  {
    id: 'dl.library', name: 'The Playbook Library', district: 'dawnline', look: 'door',
    line: 'Long tables, shelves and a lecture room.',
    opens: [
      { label: 'Learn', href: '/learn' }, { label: 'The Playbook', href: '/education/playbook' }, { label: 'Pathways', href: '/guidance' },
      { label: 'Teach on FEL', href: '/teach' },
    ],
    colors: { frame: '#6A4A32', awning: '#8A2E2E', lit: '#FFE6B8' },
  },
  {
    id: 'dl.coachhouse', name: 'The Coach House', district: 'dawnline', look: 'door',
    line: 'A clubhouse with a board of coaches and a call booth.',
    note: 'Booking, prices and terms stay on the coach pages.',
    opens: [{ label: 'Coaching', href: '/coach' }, { label: 'Groups', href: '/groups' }, { label: 'Your coaching', href: '/account/coaching' }],
    colors: { frame: '#3A5A3A', awning: '#2E6A4A', lit: '#FFE8B0' },
  },
  {
    id: 'dl.coachoffice', name: 'The Coach Office', district: 'dawnline', look: 'door',
    line: 'The STAFF door: the coaches\' own pages.',
    note: 'For coaches. Each page checks who you are.',
    opens: [
      { label: 'Your dashboard', href: '/coach/dashboard', flag: 'coachStore' }, { label: 'Your business', href: '/coach/business' },
      { label: 'Form review', href: '/coach/form-review' }, { label: 'Shots', href: '/coach/shots' },
      { label: 'Velocity', href: '/coach/velocity' }, { label: 'Groups', href: '/coach/groups' },
      { label: 'The combine', href: '/coach/combine' }, { label: 'Sessions', href: '/coach/session' },
    ],
    colors: { frame: '#3A3D44', awning: '#5A5F66', lit: '#E6E6E6' },
  },
  {
    id: 'dl.camp', name: 'The Camp Grounds', district: 'dawnline', look: 'stand',
    line: 'Cones, a pavilion and a whiteboard.',
    note: 'For camp facilitators. Guardian consent stays on its own emailed page.',
    opens: [{ label: 'The Camp Blueprint', href: '/camp' }],
    colors: { frame: '#E8E8E8', awning: '#E8742A', lit: '#FFFFFF' },
  },
  {
    id: 'dl.drillcourt', name: 'The Drill Court', district: 'dawnline', look: 'stand',
    line: 'A half court with cones and a camera on a tripod.',
    opens: [{ label: 'Camera drills', href: '/play/drills' }, { label: 'Today\'s drill', href: '/train/today-drill' }],
    colors: { frame: '#3A3D44', awning: '#3F7FA3', lit: '#F2C14E' },
  },
];

export const SERVICE_IDS: readonly string[] = SERVICE_CARDS.map((c) => c.id);
/** lane/city-c4b: the house cards (below) are found here too, so the chip and the way back know them. */
export const serviceCardById = (id: string | null | undefined): ServiceCard | undefined => (id ? SERVICE_CARDS.find((c) => c.id === id) ?? houseCardById(id) : undefined);

/** The server switches a service button may wait on (the city's page reads them on the server and hands them in). */
export interface ServiceFlags { liveSchedule: boolean; coachStore: boolean }
export const SERVICE_FLAGS_OFF: ServiceFlags = { liveSchedule: false, coachStore: false };
/** A card's buttons with these switches (a page that would 404 is not offered). */
export const serviceOpens = <O extends ServiceOpen>(c: { opens: readonly O[] }, f: ServiceFlags): O[] => c.opens.filter((o) => !o.flag || !!f[o.flag]);   // lane/city-c4a: generic, the arts cards' buttons carry `mode`

// ── the way back from a service page ─────────────────────────────────────────────────────────────────────────────────────

/** cityLinks' constants, repeated so this module stays import-free (cityServices.test.ts holds them equal). */
const ROUTE = '/play/city';
const FROM = 'city';
const RETURN_KEY = 'fel.city.return';
/** The return mark's life (cityReturn CITY_RETURN_TTL_MS, Venice's 3 h). */
const TTL_MS = 3 * 60 * 60 * 1000;

const clean = (p: string): string => (p.toLowerCase().replace(/\/+$/, '') || '/');
/** A route without its query (lane/city-finish: an arts or racing button's route carries the query its mode reads). */
const route = (h: string): string => h.split('?')[0];
/** Is `pathname` one of the door's pages (the route itself, or a page under it: a book under /press, a drill under /play/drills)? */
export function onServicePage(c: Pick<ServiceCard, 'opens' | 'paths'>, pathname: string): boolean {
  const p = clean(pathname);
  return [...c.opens.map((o) => o.href), ...(c.paths ?? [])].some((h) => { const r = clean(route(h)); return p === r || p.startsWith(`${r}/`); });
}
/** lane/city-finish: is `pathname` one of the door's game pages (`keep`: no chip, the mark kept for the end screen)? */
const onKeptPage = (c: Pick<ServiceCard, 'keep'>, pathname: string): boolean => onServicePage({ opens: [], paths: c.keep ?? [] }, pathname);
/** lane/city-finish: how the chip finds a door's card by its id. serviceCardById (the services and the house) by default;
 *  cityBackCards.backCardById adds the arts', sports' and edges' cards (loaded by the chip only where a mark or `?from=city` is). */
export type BackCardFind = (id: string | null | undefined) => ServiceCard | undefined;

/** The sign-in pages a page's gate sends you through: the chip is not shown there and the mark is kept (it shows again after). */
const SIGN_IN = ['/login', '/signup'];
const under = (p: string, roots: readonly string[]): boolean => roots.some((r) => p === r || p.startsWith(`${r}/`));
/** Pages where the chip never shows, mark or not: the sign-in pages and the city itself. */
const never = (p: string): boolean => under(p, SIGN_IN) || under(p, [ROUTE]);

export interface MarkLike { getItem(k: string): string | null; removeItem(k: string): void }

/**
 * The chip's way back, or null: on a page a service door opened — `?from=city&spot=<service door>` on this page, or a fresh
 * return mark naming a service door while this page is one of that door's pages. Opened any other way (a menu, a link), null:
 * the city is never a step in front of a page, and nothing is added there.
 */
export function serviceBackFor(pathname: string, search: string, now: number, mark: MarkLike | null, find: BackCardFind = serviceCardById): { href: string; spot: string; name: string } | null {
  const p = clean(pathname);
  if (never(p)) return null;
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { q = new URLSearchParams(); }
  const back = (c: ServiceCard) => ({ href: `${ROUTE}?${new URLSearchParams({ spot: c.id }).toString()}`, spot: c.id, name: c.name });
  const fromQuery = q.get('from') === FROM ? find(q.get('spot')) : undefined;
  if (fromQuery && onServicePage(fromQuery, p)) return back(fromQuery);
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as { spot?: unknown; at?: unknown };
    const c = typeof m.spot === 'string' ? find(m.spot) : undefined;
    if (!c || typeof m.at !== 'number' || now - m.at > TTL_MS || now < m.at) return null;
    return onServicePage(c, p) ? back(c) : null;
  } catch { return null; }
}

/** The chip was used, or the player left the door's pages for another page: the mark is spent (only a service door's mark, so a
 *  game's end screen still finds its own). */
export function spendServiceMark(mark: MarkLike | null, find: BackCardFind = serviceCardById): void {
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return;
    const m = JSON.parse(raw) as { spot?: unknown };
    if (typeof m.spot === 'string' && find(m.spot)) mark?.removeItem(RETURN_KEY);
  } catch { /* convenience only */ }
}

/** Should the chip spend the mark on this page (a page that is not one of the marked door's, and not a sign-in page; the city
 *  itself counts as leaving: you are back)? */
export function leavesServicePages(pathname: string, mark: MarkLike | null, find: BackCardFind = serviceCardById): boolean {
  const p = clean(pathname);
  if (under(p, SIGN_IN)) return false;
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return false;
    const m = JSON.parse(raw) as { spot?: unknown };
    const c = typeof m.spot === 'string' ? find(m.spot) : undefined;
    return !!c && !onServicePage(c, p) && !onKeptPage(c, p);   // lane/city-finish: a door's game page keeps the mark (its end screen's)
  } catch { return false; }
}

// ── lane/city-c4b: phase 4, part B — the cards, the Nexus and the house screens ───────────────────────────────────────────────
// docs/WORLD-LOCATIONS-SPEC.md §4c (Evolution Hall), §4d (the Nexus campus shell), §4f "Promos and the studio" (the Broadcast House,
// the Show Board, billboards, stop panels, the Tall Screen), §6 phase 4. Each card is C3's (the same door machinery: a façade on its
// dark arch's slot, a gold ring, a card of real pages opened directly, the chip back); `knob` names the switch that builds it
// (`city.cards`, `city.nexus`, `city.promos`, all 0 = today's city). Names marked [PLACEHOLDER] stay placeholders (the owner names
// them). Nothing new is scored, nothing is priced, no card of anyone is shown (so no under-18 card can be), and the promos are FEL's
// own (lib/stream/program-guide.ts AD_SLOTS, `label: 'FEL'`): no tracking, no outside service, no third party. Here, not in a file
// of their own, because this module must stay import-free for the chip (cityServices.test.ts).

export type HouseKnob = 'cards' | 'nexus' | 'promos';
/** A closed door that opens soon (a dark opening in its own colours), a stop panel, a billboard, the Show Board, the Tall Screen. */
export type HouseLook = 'soon' | 'panel' | 'billboard' | 'board' | 'screen';

export interface HouseCard extends ServiceCard {
  knob: HouseKnob;
  /** Said when the card has no page to offer: "opening soon". */
  soon?: string;
  /** A promo surface: the card shows the day's house promo (program-guide pickCityPromo) above its own pages. */
  promo?: boolean;
}

/** The pages the city's house promos open (program-guide.ts cityPromos, repeated so this module stays import-free; cityHouse.test.ts
 *  holds the two equal). A promo for a place of the city (`/play/city?at=<stop>`) walks you there instead: it is not a page. */
export const PROMO_PATHS: readonly string[] = ['/profile/edit', '/profile/challenges', '/learn', '/live'];

const EV = { frame: '#B8954A', awning: '#3A2E5A', lit: '#FFE7B0' };
const NX = { frame: '#2E3A4A', awning: '#22B8C9', lit: '#D8FBFF' };
const NX_SOON = { frame: '#2E3A4A', awning: '#22B8C9', lit: '#1E2630' };
const BC = { frame: '#2A2A2E', awning: '#E0483A', lit: '#FFF0D8' };
const POSTER = { frame: '#2A2A2E', awning: '#E0483A', lit: '#FFE9B0' };

const STUDIO_SOON = 'The benches open soon. Nexus Studio is open to its first makers only for now.';
const PUBLISH_SOON = 'Opening soon: made games appear here once publishing opens and a game is approved.';

export const HOUSE_CARDS: readonly HouseCard[] = [
  // ── Evolution Hall [PLACEHOLDER] and its wings (§4c; city.cards) ──
  {
    id: 'ev.hall', name: 'Evolution Hall [PLACEHOLDER]', district: 'crossroads', look: 'door', knob: 'cards', colors: EV,
    line: 'The hall of Creator Cards: yours, and the city\'s makers.',
    note: 'Only published cards are framed, and never the card of an under-18 account.',
    opens: [{ label: 'Your Creator Card', href: '/profile/edit' }, { label: 'Your profile', href: '/profile' }],
  },
  {
    id: 'ev.walls', name: 'The Frame Walls', district: 'crossroads', look: 'stand', knob: 'cards', colors: EV,
    line: 'Four rows of frames: Featured, Rising, Local Legends and Teachers.',
    note: 'The frames fill when the owner picks the featured cards. This week\'s standings are on the ladder.',
    opens: [{ label: 'The ladder', href: '/ladder' }],
  },
  {
    id: 'ev.print', name: 'The Print Studio', district: 'crossroads', look: 'door', knob: 'cards', colors: EV,
    line: 'Design your card: the accent, which stats show, your pinned highlights, and publish.',
    opens: [{ label: 'Design your card', href: '/profile/edit' }],
  },
  {
    id: 'ev.kiosks', name: 'The Challenge Kiosks', district: 'crossroads', look: 'stand', knob: 'cards', colors: EV,
    line: 'Beat my card: a challenge link plays its maker\'s mode against their best.',
    note: 'A challenge keeps its own rules: its time limit, guest play and receipts.',
    opens: [{ label: 'Your challenges', href: '/profile/challenges' }],
  },
  {
    id: 'ev.teachers', name: 'The Teacher Wing', district: 'crossroads', look: 'door', knob: 'cards', colors: EV,
    line: 'Teachers\' cards, their courses and their coaching.',
    note: 'Booking, prices and terms stay on the teachers\' pages.',
    opens: [{ label: 'Teach on FEL', href: '/teach' }, { label: 'Courses', href: '/education' }, { label: 'Coaching', href: '/coach' }],
  },
  {
    id: 'ev.madeby', name: 'Made by Players stand', district: 'crossroads', look: 'soon', knob: 'cards', colors: { ...EV, lit: '#2A2230' },
    line: 'Published player-made games, each with its maker\'s card.',
    soon: PUBLISH_SOON, opens: [],
  },
  // ── The Nexus [PLACEHOLDER]: the campus shell (§4d; city.nexus). The doors are open to all. /studio is HOLD (deliberately
  //    unlinked: lib/nav/reachability.test.ts), so the Studio's benches link nothing and say "open soon" to everyone; their buttons
  //    come when the owner lifts the hold ──
  {
    id: 'nx.campus', name: 'The Nexus [PLACEHOLDER]', district: 'soundcheck', look: 'door', knob: 'nexus', colors: NX,
    line: 'A game-maker\'s campus: the classroom and the help desk are open to everyone.',
    opens: [{ label: 'Learn', href: '/learn' }, { label: 'Courses', href: '/education' }],
  },
  {
    id: 'nx.classroom', name: 'The Classroom', district: 'soundcheck', look: 'door', knob: 'nexus', colors: NX,
    line: 'Build sessions with a big screen and build-along benches. Course content is on the real course pages.',
    opens: [{ label: 'Courses', href: '/education' }, { label: 'Teach on FEL', href: '/teach' }, { label: 'Learn', href: '/learn' }],
  },
  {
    id: 'nx.helpdesk', name: 'The Help Desk', district: 'soundcheck', look: 'door', knob: 'nexus', colors: NX,
    line: 'Office hours for makers.',
    note: 'Coaching, prices and terms stay on the coach pages. A drop-in queue comes later.',
    opens: [{ label: 'Coaching', href: '/coach' }],
  },
  {
    id: 'nx.buildfloor', name: 'The Build Floor', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Open benches; each opens Nexus Studio.',
    soon: STUDIO_SOON, opens: [],
  },
  {
    id: 'nx.ideawall', name: 'The Idea Wall', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Write a game in plain words and get a playable draft.',
    soon: 'The Idea Wall opens soon.', opens: [],
  },
  {
    id: 'nx.library', name: 'The Parts Library', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Shelves of reusable parts, made here or free to use.',
    soon: 'The Parts Library opens soon.', opens: [],
  },
  {
    id: 'nx.launchpad', name: 'The Launch Pad', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Publish, unpublish and restore, with the review step.',
    soon: 'The Launch Pad opens soon, once publishing opens.', opens: [],
  },
  {
    id: 'nx.arcade', name: 'The Arcade of Made Games', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Cabinets for published player-made games. Practice only.',
    soon: PUBLISH_SOON, opens: [],
  },
  {
    id: 'nx.jamstage', name: 'The Jam Stage', district: 'soundcheck', look: 'soon', knob: 'nexus', colors: NX_SOON,
    line: 'Game jams: a theme board, a countdown and a showcase night.',
    soon: 'Opening soon: the first jam is announced on the Show Board.', opens: [],
  },
  // ── The Broadcast House [PLACEHOLDER] and the house screens (§4f "Promos and the studio"; city.promos). No video yet ──
  {
    id: 'bc.house', name: 'The Broadcast House [PLACEHOLDER]', district: 'crossroads', look: 'door', knob: 'promos', colors: BC,
    line: 'FEL\'s own channel. Nothing streams yet: the guide is on the Live page.',
    opens: [{ label: 'The Live page', href: '/live' }, { label: 'The schedule', href: '/live/schedule', flag: 'liveSchedule' }],
  },
  {
    id: 'bc.showboard', name: 'The Show Board', district: 'crossroads', look: 'board', knob: 'promos', colors: POSTER, promo: true,
    line: 'What is on: the weekly show, the live slots and events.',
    opens: [{ label: 'The Live page', href: '/live' }, { label: 'The schedule', href: '/live/schedule', flag: 'liveSchedule' }],
    paths: PROMO_PATHS,
  },
  {
    id: 'xr.tallscreen', name: 'The Tall Screen', district: 'crossroads', look: 'screen', knob: 'promos', colors: POSTER, promo: true,
    line: 'The channel\'s big screen over the square. Posters for now; no video yet.',
    opens: [{ label: 'The Live page', href: '/live' }],
    paths: PROMO_PATHS,
  },
];

/** The promo surfaces built by rule (cityHouse.ts places them): a billboard on the square and in three districts, and a panel at
 *  every Lantern Line stop of the city's own districts (Venice's stop is Venice's code). Ids `xr.billboards.<n>` and
 *  `xr.stoppanels.<stop>`. */
export const BILLBOARD_IDS: readonly string[] = ['xr.billboards.square', 'xr.billboards.soundcheck', 'xr.billboards.market', 'xr.billboards.commons'];
export const STOP_PANEL_STOPS: readonly string[] = ['crossroads', 'soundcheck', 'commons', 'stormside', 'market', 'floodlight', 'dawnline', 'cedar', 'harbor', 'yard', 'skyfield', 'highpine'];
const DISTRICT_OF_BILLBOARD: Readonly<Record<string, string>> = { square: 'crossroads', soundcheck: 'soundcheck', market: 'market', commons: 'commons' };

function promoSurface(id: string): HouseCard | undefined {
  const b = /^xr\.billboards\.([a-z]+)$/.exec(id), s = /^xr\.stoppanels\.([a-z]+)$/.exec(id);
  if (b && BILLBOARD_IDS.includes(id)) {
    return { id, name: 'A billboard', district: DISTRICT_OF_BILLBOARD[b[1]], look: 'billboard', knob: 'promos', colors: POSTER, promo: true,
      line: 'FEL\'s own poster: our modes, events and makers. No ads, no tracking.', opens: [], paths: PROMO_PATHS };
  }
  if (s && STOP_PANEL_STOPS.includes(s[1])) {
    return { id, name: 'The stop panel', district: s[1], look: 'panel', knob: 'promos', colors: POSTER, promo: true,
      line: 'Next on the channel, and a poster of FEL\'s own.', opens: [{ label: 'The Live page', href: '/live' }], paths: PROMO_PATHS };
  }
  return undefined;
}

/** Every promo surface's card, in a fixed order. */
export const PROMO_SURFACE_IDS: readonly string[] = [...BILLBOARD_IDS, ...STOP_PANEL_STOPS.map((s) => `xr.stoppanels.${s}`)];
export const HOUSE_IDS: readonly string[] = [...HOUSE_CARDS.map((c) => c.id), ...PROMO_SURFACE_IDS];
export function houseCardById(id: string | null | undefined): HouseCard | undefined {
  if (!id) return undefined;
  return HOUSE_CARDS.find((c) => c.id === id) ?? promoSurface(id);
}
/** Every house card (the surfaces included). */
export const allHouseCards = (): HouseCard[] => HOUSE_IDS.map((id) => houseCardById(id)!);
/** The house ids built under these switches (cityArches: their places leave the dark arches). */
export const houseIdsOn = (o: Partial<Record<HouseKnob, boolean>>): string[] => HOUSE_IDS.filter((id) => !!o[houseCardById(id)!.knob]);
