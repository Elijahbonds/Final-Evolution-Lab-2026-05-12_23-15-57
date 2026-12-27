/**
 * LANTERNSIDE — THE ROOMS' DRESSING, AS DATA (quality pass 11, docs/PASS-LEDGER.md: audit Phase 11, "interiors"). Each room you can
 * go into today (23: the arts' nine, the sports' five, the edges' two, the Corner Store, Evolution Hall's four, the Nexus' two) takes
 * one of ten THEMES for the room dressing kit (interior/roomDress.ts): a palette that matches its district's street dressing
 * (cityDressDistricts.ts, cityDressSpecs.ts), a motif in words, and pieces placed by rule. `city.dressRooms` (ships 0) turns it on.
 *
 * Adding a room's dressing is one line in ROOM_THEME_OF; a new look is one more theme here. No builder code.
 *
 * assumption: every colour, count and place to try is a first guess. Nobody has seen any of it. Not final art.
 */
import type { RoomDressPiece, RoomDressTheme, RoomWall } from './interior/roomDress';

const CORNERS = [0.05, 0.95, 0.2, 0.8, 0.35, 0.65] as const;
const SPREAD = [0.3, 0.7, 0.5, 0.15, 0.85, 0.4, 0.6, 0.22, 0.78] as const;
const band = (col: string, walls: readonly RoomWall[] = ['back', 'west', 'east']): RoomDressPiece[] => walls.map((wall) => ({ kind: 'band', wall, cols: [col] }));
const RUG_SPOTS = [[0.5, 0.62], [0.26, 0.6], [0.74, 0.6], [0.24, 0.3], [0.76, 0.3], [0.5, 0.2]] as const;

export const ROOM_DRESS_THEMES: Readonly<Record<string, RoomDressTheme>> = {
  venice: {
    id: 'venice', identity: { palette: 'sand, sea teal and sunset orange', motif: 'the boardwalk indoors: pennants on the back wall, two palms by the door, a striped mat, a sand-coloured line round the floor' },
    palette: { sand: '#E7CF9B', teal: '#2E9C9A', sunset: '#F28A3C', rod: '#7A5B3A', pot: '#C98A5A', palm: '#3E9A56', deck: '#B98A58' },
    pieces: [
      { kind: 'inlay', cols: ['sand'] }, ...band('teal'),
      { kind: 'banner', wall: 'back', n: 3, tries: SPREAD, w: 0.7, cols: ['sunset', 'rod'] },
      { kind: 'plant', wall: 'door', n: 2, tries: CORNERS, cols: ['pot', 'palm'] },
      { kind: 'bench', wall: 'west', tries: [0.7, 0.8, 0.55, 0.4], cols: ['deck', 'rod'] },
      { kind: 'rug', spots: RUG_SPOTS, cols: ['teal', 'sand'] },
    ],
  },
  commons: {
    id: 'commons', identity: { palette: 'picnic red, cream and leaf green', motif: 'a clubhouse after a picnic: two checked rugs, plants in every free corner, a red bench each side, a shelf of things brought in from the lawn' },
    palette: { red: '#B93A32', cream: '#F3ECD9', leaf: '#4E9A52', pot: '#D8CFB8', wood: '#8A6A4A', path: '#C9B48C' },
    pieces: [
      { kind: 'inlay', cols: ['path'] }, ...band('cream'),
      { kind: 'rug', n: 2, spots: RUG_SPOTS, cols: ['red', 'cream'] },
      { kind: 'plant', wall: 'door', n: 2, tries: CORNERS, cols: ['pot', 'leaf'] },
      { kind: 'plant', wall: 'back', tries: CORNERS, cols: ['pot', 'leaf'] },
      { kind: 'bench', wall: 'west', tries: [0.7, 0.8, 0.55, 0.4, 0.25], cols: ['red', 'wood'] },
      { kind: 'bench', wall: 'east', tries: [0.7, 0.8, 0.55, 0.4, 0.25], cols: ['red', 'wood'] },
      { kind: 'shelf', wall: 'east', tries: [0.3, 0.2, 0.45, 0.6], cols: ['wood', 'red', 'leaf'] },
    ],
  },
  soundcheck: {
    id: 'soundcheck', identity: { palette: 'charcoal with magenta and cyan neon', motif: 'backstage: gig banners on the walls, a neon floor lamp in two corners, a merch counter, a shelf of records, a cyan line round the floor' },
    palette: { neonA: '#FF4FB3', neonB: '#39D5E0', char: '#2A2530', rod: '#15131A', violet: '#7C2BD0', gold: '#F5D23C' },
    pieces: [
      { kind: 'inlay', cols: ['neonB'] }, ...band('neonA'),
      { kind: 'banner', wall: 'back', n: 2, tries: SPREAD, cols: ['violet', 'rod'] },
      { kind: 'banner', wall: 'west', tries: SPREAD, cols: ['neonA', 'rod'] },
      { kind: 'lamp', wall: 'door', n: 2, tries: CORNERS, cols: ['char', 'neonA'] },
      { kind: 'counter', wall: 'east', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['char', 'neonB'] },
      { kind: 'shelf', wall: 'west', tries: [0.75, 0.6, 0.85, 0.45], cols: ['char', 'gold', 'neonB'] },
    ],
  },
  nexus: {
    id: 'nexus', identity: { palette: 'slate and white with the Nexus teal', motif: 'a workshop: two shelves of parts, a side bench to build on, cool floor lamps, a teal band round the walls' },
    palette: { teal: '#22B8C9', slate: '#3C4858', white: '#E8F2F6', cool: '#D8FBFF', part: '#F2A23C', dark: '#1E2630' },
    pieces: [
      { kind: 'inlay', cols: ['teal'] }, ...band('teal'),
      { kind: 'shelf', wall: 'east', tries: [0.75, 0.6, 0.85, 0.45], cols: ['slate', 'part', 'white'] },
      { kind: 'shelf', wall: 'west', tries: [0.75, 0.6, 0.85, 0.45], cols: ['slate', 'white', 'part'] },
      { kind: 'counter', wall: 'door', tries: [0.2, 0.8, 0.12, 0.88], cols: ['slate', 'white'] },
      { kind: 'lamp', wall: 'door', n: 2, tries: CORNERS, cols: ['dark', 'cool'] },
      { kind: 'banner', wall: 'back', tries: SPREAD, cols: ['teal', 'dark'] },
    ],
  },
  crossroads: {
    id: 'crossroads', identity: { palette: 'old gold, plum and cream', motif: 'a gallery: a gold line in the floor and a gold band on the walls, plum banners, two plants by the door, a warm lamp in two corners, a bench to sit and look' },
    palette: { gold: '#C9A24A', plum: '#5E3A7A', cream: '#F1E6CF', warm: '#FFE2A8', pot: '#A6553B', leaf: '#4E7F56', wood: '#6E4A2E', iron: '#3B3F45' },
    pieces: [
      { kind: 'inlay', cols: ['gold'] }, ...band('gold'),
      { kind: 'banner', wall: 'back', n: 2, tries: SPREAD, cols: ['plum', 'gold'] },
      { kind: 'plant', wall: 'door', n: 2, tries: [0.2, 0.8, 0.3, 0.7], cols: ['pot', 'leaf'] },
      { kind: 'lamp', wall: 'door', n: 2, tries: [0.04, 0.96], cols: ['iron', 'warm'] },
      { kind: 'bench', wall: 'door', tries: [0.32, 0.68, 0.34, 0.66], cols: ['wood', 'iron'] },
      { kind: 'rug', spots: [[0.24, 0.3], [0.76, 0.3], [0.5, 0.2]], w: 2.2, d: 1.6, cols: ['plum', 'cream'] },
    ],
  },
  floodlight: {
    id: 'floodlight', identity: { palette: 'the Hill blue and floodlight gold over concrete', motif: 'a club room: four pennants, a trophy shelf, a bench each side to lace up on, a blue band on the walls, a gold line in the floor' },
    palette: { blue: '#3F6FBF', gold: '#F2B134', concrete: '#9AA2AC', rod: '#4A5462', seat: '#7B5A3C', cup: '#FFD86B', glow: '#FFF3C4' },
    pieces: [
      { kind: 'inlay', cols: ['gold'] }, ...band('blue'),
      { kind: 'banner', wall: 'back', n: 2, tries: SPREAD, w: 0.8, cols: ['blue', 'rod'] },
      { kind: 'banner', wall: 'west', tries: SPREAD, w: 0.8, cols: ['gold', 'rod'] },
      { kind: 'banner', wall: 'east', tries: SPREAD, w: 0.8, cols: ['gold', 'rod'] },
      { kind: 'shelf', wall: 'east', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['rod', 'cup', 'gold'] },
      { kind: 'bench', wall: 'door', n: 2, tries: [0.22, 0.78, 0.12, 0.88], cols: ['seat', 'rod'] },
      { kind: 'lamp', wall: 'door', tries: [0.04, 0.96], cols: ['rod', 'glow'] },
    ],
  },
  cedar: {
    id: 'cedar', identity: { palette: 'dark wood and stone with one vermilion and paper white', motif: 'a quiet hall: two vermilion hangings, paper lamps in the corners, a low bench by the door, one small tree, a mat, a dark band under the ceiling' },
    palette: { wood: '#4E3A2C', stone: '#8D897E', red: '#C8442C', paper: '#FFEED0', moss: '#5F8748', pot: '#6A675F', mat: '#C9BE8E', matEdge: '#3F4A36' },
    pieces: [
      { kind: 'inlay', cols: ['stone'] }, ...band('wood'),
      { kind: 'banner', wall: 'back', n: 2, tries: [0.12, 0.88, 0.25, 0.75, 0.5], w: 0.7, cols: ['red', 'wood'] },
      { kind: 'lamp', wall: 'door', n: 2, tries: CORNERS, cols: ['wood', 'paper'] },
      { kind: 'bench', wall: 'door', tries: [0.25, 0.75, 0.15, 0.85], d: 0.5, cols: ['wood', 'stone'] },
      { kind: 'plant', wall: 'back', tries: CORNERS, cols: ['pot', 'moss'] },
      { kind: 'rug', spots: RUG_SPOTS, w: 2.8, d: 1.8, cols: ['matEdge', 'mat'] },
    ],
  },
  harbor: {
    id: 'harbor', identity: { palette: 'steel and tarmac with hazard yellow and dock blue', motif: 'a working bay: a hazard line round the floor and a hazard band on the walls, two parts shelves, a workbench, one sodium lamp, a bench by the door' },
    palette: { hazard: '#F5B921', steel: '#5B646E', blue: '#1F5E8A', sodium: '#FFA43A', dark: '#2A2D31', rust: '#B4462E', top: '#9AA2AC' },
    pieces: [
      { kind: 'inlay', w: 0.3, d: 0.7, cols: ['hazard'] }, ...band('hazard'),
      { kind: 'shelf', wall: 'west', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['steel', 'rust', 'blue'] },
      { kind: 'shelf', wall: 'east', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['steel', 'blue', 'rust'] },
      { kind: 'counter', wall: 'door', tries: [0.2, 0.8, 0.12, 0.88], w: 2, cols: ['steel', 'top'] },
      { kind: 'lamp', wall: 'door', tries: [0.96, 0.04], cols: ['dark', 'sodium'] },
      { kind: 'bench', wall: 'door', tries: [0.8, 0.2, 0.7, 0.3], cols: ['blue', 'dark'] },
    ],
  },
  highpine: {
    id: 'highpine', identity: { palette: 'dark timber and snow white with lodge red and a warm amber', motif: 'a warming lodge: a log bench, two red hangings, an amber lamp, a small pine in a pot, a red mat, a timber band under the ceiling' },
    palette: { timber: '#5A4330', snow: '#F2F7F9', red: '#B2322A', amber: '#FFCB7A', pine: '#2F6B3E', pot: '#7B5638', log: '#7B5638' },
    pieces: [
      { kind: 'inlay', d: 0.7, cols: ['snow'] }, ...band('timber'),
      { kind: 'bench', wall: 'west', tries: [0.7, 0.8, 0.55, 0.4, 0.25], cols: ['log', 'timber'] },
      { kind: 'banner', wall: 'back', n: 2, tries: [0.14, 0.86, 0.3, 0.7, 0.5], w: 0.7, cols: ['red', 'timber'] },
      { kind: 'lamp', wall: 'door', tries: [0.06, 0.94], cols: ['timber', 'amber'] },
      { kind: 'plant', wall: 'door', tries: [0.94, 0.06, 0.8, 0.2], cols: ['pot', 'pine'] },
      { kind: 'rug', spots: [[0.26, 0.6], [0.74, 0.6], [0.5, 0.25], [0.5, 0.6]], w: 2, d: 1.5, cols: ['red', 'snow'] },
    ],
  },
  stormside: {
    id: 'stormside', identity: { palette: 'grey-blue with one worn yellow and a cold light', motif: 'the corner store: two more shelves, a side counter, one yellow hanging, a cold lamp by the door, a grey band on the walls (grey on purpose, as the streets)' },
    palette: { grey: '#6F7B88', blue: '#3D5A7A', yellow: '#C7B24A', cold: '#DCEBFF', dark: '#33373C', tin: '#B9C0C8', red: '#A8483A' },
    pieces: [
      { kind: 'inlay', d: 0.7, cols: ['blue'] }, ...band('grey'),
      { kind: 'shelf', wall: 'west', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['dark', 'tin', 'red'] },
      { kind: 'shelf', wall: 'east', tries: [0.75, 0.6, 0.85, 0.45, 0.3], cols: ['dark', 'yellow', 'tin'] },
      { kind: 'counter', wall: 'door', tries: [0.18, 0.82, 0.1, 0.9], cols: ['blue', 'tin'] },
      { kind: 'banner', wall: 'back', tries: SPREAD, cols: ['yellow', 'dark'] },
      { kind: 'lamp', wall: 'door', tries: [0.95, 0.05], cols: ['dark', 'cold'] },
    ],
  },
};

/** Every room you can go into today, and its theme (its district's, but the Nexus' two rooms have their own). */
export const ROOM_THEME_OF: Readonly<Record<string, string>> = {
  'ven.arcade': 'venice', 'com.clubhouse': 'commons',
  'sr.studio': 'soundcheck', 'sr.cypher': 'soundcheck', 'sr.theatre': 'soundcheck', 'sr.cinema': 'soundcheck', 'sr.records': 'soundcheck', 'sr.maker': 'soundcheck', 'sr.chair': 'soundcheck',
  'nx.classroom': 'nexus', 'nx.helpdesk': 'nexus',
  'ev.hall': 'crossroads', 'ev.walls': 'crossroads', 'ev.print': 'crossroads', 'ev.teachers': 'crossroads',
  'fh.arena': 'floodlight', 'fh.banners': 'floodlight',
  'cs.dojo': 'cedar', 'cs.ringhall': 'cedar', 'cs.cage': 'cedar',
  'hb.garage': 'harbor', 'hp.lift': 'highpine', 'sts.cornerstore': 'stormside',
};
/** A room's theme by the room's id (undefined: the room has no dressing). */
export const roomDressThemeOf = (id: string | null | undefined): RoomDressTheme | undefined => (id ? ROOM_DRESS_THEMES[ROOM_THEME_OF[id] ?? ''] : undefined);
