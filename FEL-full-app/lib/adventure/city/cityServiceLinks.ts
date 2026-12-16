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
  flag?: 'liveSchedule' | 'coachStore' | 'gbShelf';   // lane/city-c4a: 'gbShelf', the arcade's Homebrew Shelf (BINJGB_SHELF_ENABLED)
}

export interface ServiceCard {
  id: string;
  name: string;
  district: string;
  /** How it stands: a door in a building's front, or a stand in the open (a board, a kiosk, a field's gate). */
  look: 'door' | 'stand';
  /** One line under the name: what it is (the spec card's "Looks"). */
  line: string;
  /** A second line where the place has a rule of its own (the page keeps it; the card only says so). */
  note?: string;
  opens: readonly ServiceOpen[];
  /** The façade's colours: the frame, the awning (or the stand's roof) and the lit opening (or the board's face). */
  colors: { frame: string; awning: string; lit: string };
}

/** The phase-3 places of the city's districts (docs/world-locations.json `phase: 3`; Venice's Juice Shack is Venice's own). */
export const SERVICE_CARDS: readonly ServiceCard[] = [
  // ── Crossroads Court (§3.1) ──
  {
    id: 'xr.board', name: 'The Callboard', district: 'crossroads', look: 'stand',
    line: 'This week\'s challenges pinned up, with the top three.',
    opens: [
      { label: 'Weekly challenges', href: '/signature' }, { label: 'Your challenges', href: '/profile/challenges' },
      { label: 'Duels', href: '/multiplayer' }, { label: 'Today\'s drill', href: '/train/today-drill' },
    ],
    colors: { frame: '#5A4632', awning: '#3A3D44', lit: '#C9A46A' },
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
export const serviceCardById = (id: string | null | undefined): ServiceCard | undefined => (id ? SERVICE_CARDS.find((c) => c.id === id) : undefined);

/** The server switches a service button may wait on (the city's page reads them on the server and hands them in). */
export interface ServiceFlags { liveSchedule: boolean; coachStore: boolean; gbShelf?: boolean }   // lane/city-c4a: gbShelf
export const SERVICE_FLAGS_OFF: ServiceFlags = { liveSchedule: false, coachStore: false, gbShelf: false };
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
/** Is `pathname` one of the door's pages (the route itself, or a page under it: a book under /press, a drill under /play/drills)? */
export function onServicePage(c: Pick<ServiceCard, 'opens'>, pathname: string): boolean {
  const p = clean(pathname);
  return c.opens.some((o) => { const r = clean(o.href); return p === r || p.startsWith(`${r}/`); });
}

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
export function serviceBackFor(pathname: string, search: string, now: number, mark: MarkLike | null): { href: string; spot: string; name: string } | null {
  const p = clean(pathname);
  if (never(p)) return null;
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { q = new URLSearchParams(); }
  const back = (c: ServiceCard) => ({ href: `${ROUTE}?${new URLSearchParams({ spot: c.id }).toString()}`, spot: c.id, name: c.name });
  const fromQuery = q.get('from') === FROM ? serviceCardById(q.get('spot')) : undefined;
  if (fromQuery && onServicePage(fromQuery, p)) return back(fromQuery);
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as { spot?: unknown; at?: unknown };
    const c = typeof m.spot === 'string' ? serviceCardById(m.spot) : undefined;
    if (!c || typeof m.at !== 'number' || now - m.at > TTL_MS || now < m.at) return null;
    return onServicePage(c, p) ? back(c) : null;
  } catch { return null; }
}

/** The chip was used, or the player left the door's pages for another page: the mark is spent (only a service door's mark, so a
 *  game's end screen still finds its own). */
export function spendServiceMark(mark: MarkLike | null): void {
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return;
    const m = JSON.parse(raw) as { spot?: unknown };
    if (typeof m.spot === 'string' && serviceCardById(m.spot)) mark?.removeItem(RETURN_KEY);
  } catch { /* convenience only */ }
}

/** Should the chip spend the mark on this page (a page that is not one of the marked door's, and not a sign-in page; the city
 *  itself counts as leaving: you are back)? */
export function leavesServicePages(pathname: string, mark: MarkLike | null): boolean {
  const p = clean(pathname);
  if (under(p, SIGN_IN)) return false;
  try {
    const raw = mark?.getItem(RETURN_KEY);
    if (!raw) return false;
    const m = JSON.parse(raw) as { spot?: unknown };
    const c = typeof m.spot === 'string' ? serviceCardById(m.spot) : undefined;
    return !!c && !onServicePage(c, p);
  } catch { return false; }
}
