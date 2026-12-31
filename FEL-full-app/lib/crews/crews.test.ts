// quality pass 20 (audit Phase 14): crews. Headless: nothing here has been seen. These pin the rules: a crew is a group seen as a
// crew, the colour and emblem lists are closed, the standing is a bounded read of one member (this device), the device store is
// versioned, capped and safe to corrupt, the switches ship 0 and touch nothing, and no file of the pass can reach another person.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { VENUES } from '@/lib/game-data';
import { GROUP_COLORS, MAX_GROUPS_PER_USER, MAX_MEMBERS } from '@/lib/groups/types';
import { checkGroupName, homeCourtOptions } from '@/lib/groups/rules';
import { BANNED_WORDING } from '@/lib/mirror-loop/wording';
import { buildCrewCard, pickCrewLook, resetCrewLook } from './index';
import { CREW_COPY, allCrewLines } from './lines';
import {
  CREW_COLOURS, CREW_DEFAULT_EMBLEM, CREW_EMBLEMS, CREW_EMBLEM_IDS, CREW_MEMBERS_MAX, CREW_NAME_MAX, CREW_RIVALS_MAX, NO_REP, VENUE_HOME_PLACE,
  crewCard, crewHome, crewName, crewRivals, crewStanding, isCrewColour, isCrewEmblem, placeOfHomeCourt, type CrewRepRead, type CrewSource,
} from './model';
import {
  CREW_PREFS_KEY, CREW_PREFS_MAX, CREW_PREFS_MAX_CHARS, CREW_PREFS_VERSION, cleanCrewPrefs, readCrewPrefs, subscribeCrewPrefs, writeCrewPrefs, type CrewStorage,
} from './prefs';
import { crewPlaces, crewRepRead } from './rivalry';
import { CREW_CARD, CREW_IDENTITY, CREW_RIVALRY, crewCardOn, crewIdentityOn, crewRivalryOn } from './switches';

const ROOT = join(__dirname, '..', '..');
const MS = 86_400_000;
const D = 20_800;
const now = () => D * MS + 1000;

class SpyStore implements CrewStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
function switchesOn(...ids: string[]): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  for (const id of ['crew.card', 'crew.identity', 'crew.rivalry', 'rep.reputation', 'rep.rivalries', 'rep.card']) setFeelOverride(id, ids.includes(id) ? 1 : 0);   // they ship 1 since 2026-12-30: what is not named is off
}
beforeEach(() => switchesOn());
afterEach(() => resetFeelForTests());

const PLACES = crewPlaces();
const SQUAD: CrewSource = { id: 'grp_1', kind: 'squad', name: 'Swift Falcons', color: 'gold', members: 5, homeCourt: { ref: 'venue:venicebeach', name: 'Venice Beach Court' } };
const REP: CrewRepRead = {
  on: true, placeTiers: { 'com.courts': 2, 'fh.clay': 1 }, tierNames: ['New here', 'Seen around', 'Regular', 'Known', 'Local legend'],
  rivals: [
    { id: 'halo', name: 'Halo', venue: 'The Clay Courts', href: '/play/tennis', heat: 4, heatName: 'Hot' },
    { id: 'ace', name: 'Ace', venue: 'The Commons Courts', href: '/play/onevone', heat: 2, heatName: 'Warm' },
    { id: 'grit', name: 'Grit', venue: 'The Ring Hall', href: '/play/karate-vs', heat: 1, heatName: 'Mild' },
  ],
  rivalHomes: { halo: 'fh.clay', ace: 'com.courts', grit: 'cs.ringhall' },
};

/** This device's reputation, as lib/reputation/store.ts keeps it (written by hand: this file may not import lib/reputation). */
function repStore(): SpyStore {
  const place = (pts: number, peak: number) => ({ pts, peak, last: D, settled: D, day: D, n: {}, got: {}, total: 0 });
  const rival = (heat: number) => ({ wins: 2, losses: 1, met: 3, heat, streak: 1, lastDay: D, lastResult: 'won', lastMargin: 'close', live: true, day: D, dayHeat: 0, cooled: 0, settled: false, eased: false });
  const s = new SpyStore();
  s.data.set('fel.reputation.v1', JSON.stringify({
    v: 1,
    rep: { places: { 'com.courts': place(35, 2), 'fh.clay': place(14, 1) }, cityDay: D, cityTotal: 0, streak: { last: D, run: 1, paid: 0 }, seen: [] },
    rivals: { rivals: { ace: rival(2), halo: rival(4) } },
  }));
  return s;
}

describe('the closed sets', () => {
  it('the colours are exactly the group colour keys: no new colour, and nothing else passes', () => {
    expect([...CREW_COLOURS]).toEqual(Object.keys(GROUP_COLORS));
    expect(CREW_COLOURS).toHaveLength(8);
    expect(Object.isFrozen(CREW_COLOURS)).toBe(true);
    for (const bad of ['#ff0000', 'red', '', 'GOLD', 'constructor', 'toString', '__proto__', null, 3, {}]) expect(isCrewColour(bad), String(bad)).toBe(false);
    for (const c of CREW_COLOURS) expect(isCrewColour(c)).toBe(true);
  });
  it('the emblems are a fixed list of twelve ids with plain one-word labels, and nothing else passes', () => {
    expect(CREW_EMBLEM_IDS).toEqual(['star', 'bolt', 'flame', 'shield', 'crown', 'wave', 'mountain', 'rocket', 'leaf', 'anchor', 'compass', 'sun']);
    expect(new Set(CREW_EMBLEM_IDS).size).toBe(12);
    expect(Object.isFrozen(CREW_EMBLEMS)).toBe(true); expect(Object.isFrozen(CREW_EMBLEM_IDS)).toBe(true);
    for (const e of CREW_EMBLEMS) { expect(e.id).toMatch(/^[a-z]{3,8}$/); expect(e.label).toMatch(/^[A-Z][a-z]{2,7}$/); }
    for (const bad of ['', 'Star', 'skull', 'http://x', '<svg>', 'data:image/png', null, 1]) expect(isCrewEmblem(bad), String(bad)).toBe(false);
    expect(isCrewEmblem(CREW_DEFAULT_EMBLEM)).toBe(true);
  });
  it('every home court a group can have maps to a real city place, and the table names no other venue', () => {
    const ids = new Set(PLACES.map((p) => p.id));
    expect(PLACES).toHaveLength(14);
    for (const [venue, place] of Object.entries(VENUE_HOME_PLACE)) { expect(ids.has(place), venue).toBe(true); expect(VENUES.some((v) => v.key === venue), venue).toBe(true); }
    for (const o of homeCourtOptions()) expect(placeOfHomeCourt(o.ref, PLACES), o.ref).not.toBeNull();
    expect(Object.isFrozen(VENUE_HOME_PLACE)).toBe(true);
  });
  it('the caps are the group rules own limits', () => {
    expect(CREW_MEMBERS_MAX).toBe(MAX_MEMBERS.team); expect(CREW_PREFS_MAX).toBe(MAX_GROUPS_PER_USER); expect(CREW_NAME_MAX).toBe(32); expect(CREW_RIVALS_MAX).toBe(2);
  });
});

describe('the crew model (pure)', () => {
  it('a crew is the group as it stands: its name, its count, its colour, its home court', () => {
    const c = crewCard(SQUAD, {}, PLACES, NO_REP);
    expect(c).toMatchObject({ id: 'grp_1', kind: 'squad', name: 'Swift Falcons', members: 5, membersWords: '5 members', colour: 'gold', colourHex: GROUP_COLORS.gold, emblem: 'star', emblemLabel: 'Star' });
    expect(c.home).toEqual({ id: 'com.courts', name: 'The Commons Courts', district: 'commons', from: 'group' });
    expect(c.standing).toBeNull(); expect(c.standingWords).toBe(CREW_COPY.standingOff); expect(c.rivals).toEqual([]);
  });
  it('the name is the group name the existing flow already allowed: folded, cut at 32, never rewritten', () => {
    expect(crewName('  Eastside   Hoops  ')).toBe('Eastside Hoops');
    expect(crewName('x'.repeat(80))).toHaveLength(32);
    for (const bad of [null, undefined, 4, '', '   ']) expect(crewName(bad)).toBe('Crew');
    const coachName = checkGroupName('team', "St. Mary's U-16 & Co");
    expect(coachName.ok && crewName(coachName.name)).toBe("St. Mary's U-16 & Co");
  });
  it('a count that is not a sane number is clamped; a bad colour or kind falls back to a listed one', () => {
    expect(crewCard({ ...SQUAD, members: 9999 }, {}, PLACES, NO_REP).members).toBe(60);
    expect(crewCard({ ...SQUAD, members: Number.NaN }, {}, PLACES, NO_REP).members).toBe(0);
    expect(crewCard({ ...SQUAD, members: 1 }, {}, PLACES, NO_REP).membersWords).toBe('1 member');
    const odd = crewCard({ ...SQUAD, color: 'url(javascript:1)', kind: 'gang' as never }, {}, PLACES, NO_REP);
    expect(odd.colour).toBe(CREW_COLOURS[0]); expect(odd.kind).toBe('squad');
  });
  it('the home place: a pick wins when it is a real place, else the group home court, else none', () => {
    expect(crewHome(SQUAD, { homePlace: 'fh.clay' }, PLACES)).toMatchObject({ id: 'fh.clay', from: 'picked' });
    expect(crewHome(SQUAD, { homePlace: 'zz.nowhere' }, PLACES)).toMatchObject({ id: 'com.courts', from: 'group' });
    expect(crewHome({ homeCourt: null }, {}, PLACES)).toBeNull();
    expect(crewHome({ homeCourt: { ref: 'venue:lumaveniceshop', name: 'x' } }, {}, PLACES)).toBeNull();
    for (const bad of ['venicebeach', 'venue:', 'venue:__proto__', 'venue:constructor', 'studio:abc', null, undefined]) expect(placeOfHomeCourt(bad as never, PLACES), String(bad)).toBeNull();
  });
  it('the crew standing is ONE member (the player on this device) at the home place, a step 0..4, and it says so', () => {
    const s = crewStanding(5, 'com.courts', REP)!;
    expect(s).toEqual({ tier: 2, tierName: 'Regular', counted: 1, of: 5, words: 'Counted from your games on this device: 1 of 5 members.' });
    expect(crewStanding(1, 'com.courts', REP)!.words).toBe('Counted from your games on this device.');
    expect(crewStanding(5, 'hp.lift', REP)).toMatchObject({ tier: 0, tierName: 'New here' });
    expect(crewStanding(5, null, REP)).toBeNull();
    expect(crewStanding(5, 'com.courts', NO_REP)).toBeNull();
    for (const wild of [99, -3, Number.NaN, Infinity]) {
      const t = crewStanding(5, 'com.courts', { ...REP, placeTiers: { 'com.courts': wild } })!.tier;
      expect(t >= 0 && t <= 4, String(wild)).toBe(true);
    }
    expect(crewStanding(100000, 'com.courts', REP)!.of).toBe(60);
    expect(crewCard({ ...SQUAD, homeCourt: null }, {}, PLACES, REP).standingWords).toBe(CREW_COPY.standingNoHome);
  });
  it('the standing never carries points: only a step, a name and words', () => {
    expect(Object.keys(crewStanding(5, 'com.courts', REP)!).sort()).toEqual(['counted', 'of', 'tier', 'tierName', 'words']);
  });
  it('crew rivals: the ones at the home place first, then the hottest, two at most, and none with the switch off', () => {
    expect(crewRivals('com.courts', REP, true).map((r) => [r.id, r.atHome])).toEqual([['ace', true], ['halo', false]]);
    expect(crewRivals(null, REP, true).map((r) => r.id)).toEqual(['halo', 'ace']);
    expect(crewRivals('com.courts', REP, false)).toEqual([]);
    expect(crewRivals('com.courts', NO_REP, true)).toEqual([]);
    expect(crewRivals('com.courts', REP, true)[0]).toMatchObject({ rematch: 'Rematch at The Commons Courts', href: '/play/onevone' });
  });
  it('with the look off the picks are ignored; with it on they are used', () => {
    const picks = { colour: 'rose', emblem: 'rocket', homePlace: 'fh.clay' } as const;
    expect(crewCard(SQUAD, picks, PLACES, REP, { identityOn: false, rivalryOn: false })).toMatchObject({ colour: 'gold', emblem: 'star', home: { id: 'com.courts' } });
    expect(crewCard(SQUAD, picks, PLACES, REP, { identityOn: true, rivalryOn: true })).toMatchObject({ colour: 'rose', emblem: 'rocket', home: { id: 'fh.clay', from: 'picked' }, standing: { tier: 1 } });
  });
});

describe('the crew look on this device', () => {
  it('writes one versioned key and reads back only listed values', () => {
    const s = new SpyStore();
    expect(writeCrewPrefs('grp_1', { colour: 'rose', emblem: 'bolt', homePlace: 'fh.clay' }, s)).toBe(true);
    expect([...s.data.keys()]).toEqual([CREW_PREFS_KEY]);
    expect(CREW_PREFS_KEY).toBe('fel.crews.v1');
    expect(JSON.parse(s.data.get(CREW_PREFS_KEY)!)).toEqual({ v: CREW_PREFS_VERSION, crews: [{ id: 'grp_1', colour: 'rose', emblem: 'bolt', homePlace: 'fh.clay' }] });
    expect(readCrewPrefs(s)).toEqual({ grp_1: { colour: 'rose', emblem: 'bolt', homePlace: 'fh.clay' } });
  });
  it('anything corrupt, of another version or of the wrong shape is a fresh start', () => {
    for (const raw of ['', 'not json', '{', 'null', '[]', '42', '{"v":2,"crews":[{"id":"a","colour":"rose"}]}', '{"v":1,"crews":{}}', '{"v":1}', 'x'.repeat(CREW_PREFS_MAX_CHARS + 1)]) {
      const s = new SpyStore(); s.data.set(CREW_PREFS_KEY, raw);
      expect(readCrewPrefs(s), raw.slice(0, 30)).toEqual({});
    }
    const throwing: CrewStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
    expect(readCrewPrefs(throwing)).toEqual({});
    expect(writeCrewPrefs('grp_1', { colour: 'rose' }, throwing)).toBe(false);
    expect(readCrewPrefs(null)).toEqual({}); expect(writeCrewPrefs('grp_1', { colour: 'rose' }, null)).toBe(false);
  });
  it('free text cannot get in or out: unlisted values and unknown fields are dropped', () => {
    const s = new SpyStore();
    s.data.set(CREW_PREFS_KEY, JSON.stringify({ v: 1, crews: [
      { id: 'grp_1', colour: 'call me 555 0100', emblem: '<img src=x>', homePlace: 'meet me at the park', motto: 'hello', name: 'typed' },
      { id: 'bad id with spaces', colour: 'rose' }, { id: 'grp_2', colour: 'mint', note: 'x' }, 'row', null,
    ] }));
    expect(readCrewPrefs(s)).toEqual({ grp_2: { colour: 'mint' } });
    expect(cleanCrewPrefs({ colour: 'rose', emblem: 'sun', homePlace: 'com.courts', extra: 'typed words' })).toEqual({ colour: 'rose', emblem: 'sun', homePlace: 'com.courts' });
    expect(writeCrewPrefs('bad id', { colour: 'rose' }, s)).toBe(false);
    expect(writeCrewPrefs('grp_3', { colour: 'nope' as never, emblem: 'typed' as never }, s)).toBe(true);
    expect(readCrewPrefs(s).grp_3).toBeUndefined();
  });
  it('is capped: ten crews at most, the newest kept, and never over the size limit', () => {
    const s = new SpyStore();
    for (let i = 0; i < 25; i++) expect(writeCrewPrefs(`g${i}`, { colour: 'rose', emblem: 'mountain', homePlace: 'sr.cypher' }, s)).toBe(true);
    const all = readCrewPrefs(s);
    expect(Object.keys(all)).toEqual(Array.from({ length: 10 }, (_, i) => `g${i + 15}`));
    expect(s.data.get(CREW_PREFS_KEY)!.length).toBeLessThan(CREW_PREFS_MAX_CHARS);
    writeCrewPrefs('g16', {}, s);
    expect(Object.keys(readCrewPrefs(s))).not.toContain('g16');
  });
  it('tells a listener when a look is kept, and stops when asked', () => {
    let n = 0; const stop = subscribeCrewPrefs(() => { n++; });
    writeCrewPrefs('grp_1', { colour: 'rose' }, new SpyStore()); expect(n).toBe(1);
    stop(); writeCrewPrefs('grp_1', { colour: 'mint' }, new SpyStore()); expect(n).toBe(1);
  });
  it('is safe on the server: no window, no store, no throw', () => {
    expect(typeof window).toBe('undefined');
    expect(readCrewPrefs()).toEqual({}); expect(writeCrewPrefs('grp_1', { colour: 'rose' })).toBe(false);
  });
});

describe('the switches', () => {
  it('ship 1 (owner, 2026-12-30: turn those switches on), and the look and the rivals need the card', () => {
    resetFeelForTests();
    expect([CREW_CARD, CREW_IDENTITY, CREW_RIVALRY]).toEqual([1, 1, 1]);
    expect([crewCardOn(), crewIdentityOn(), crewRivalryOn()]).toEqual([true, true, true]);
    switchesOn('crew.identity', 'crew.rivalry');
    expect([crewCardOn(), crewIdentityOn(), crewRivalryOn()]).toEqual([false, false, false]);
    switchesOn('crew.card');
    expect([crewCardOn(), crewIdentityOn(), crewRivalryOn()]).toEqual([true, false, false]);
    switchesOn('crew.card', 'crew.identity', 'crew.rivalry');
    expect([crewCardOn(), crewIdentityOn(), crewRivalryOn()]).toEqual([true, true, true]);
  });
  it('the three rows are in the panel, in their group, with no quote mark in a label or hint', () => {
    const rows = FEEL_KNOBS.filter((k) => k.group === 'Social · quality pass 20');
    expect(rows.map((k) => k.id)).toEqual(['crew.card', 'crew.identity', 'crew.rivalry']);
    for (const k of rows) { expect(k.def).toBe(1); expect(`${k.label}${k.hint ?? ''}`).not.toMatch(/['"`’‘“”]/); }
  });
  it('with everything off: no card, no store is read or written, a pick is refused', () => {
    const prefs = new SpyStore(); const rep = repStore();
    expect(buildCrewCard(SQUAD, { prefs, rep: { store: rep, now } })).toBeNull();
    expect(pickCrewLook('grp_1', { colour: 'rose' }, { prefs })).toBe(false);
    expect(resetCrewLook('grp_1', { prefs })).toBe(false);
    expect(crewRepRead({ store: rep, now })).toBe(NO_REP);
    expect([prefs.gets, prefs.sets, rep.gets, rep.sets]).toEqual([0, 0, 0, 0]);
  });
  it('the card alone: the group look, no standing while reputation is off, and neither store is read', () => {
    switchesOn('crew.card');
    const prefs = new SpyStore(); const rep = repStore();
    prefs.data.set(CREW_PREFS_KEY, JSON.stringify({ v: 1, crews: [{ id: 'grp_1', colour: 'rose' }] }));
    const c = buildCrewCard(SQUAD, { prefs, rep: { store: rep, now } })!;
    expect(c).toMatchObject({ colour: 'gold', emblem: 'star', standing: null, standingWords: CREW_COPY.standingOff, rivals: [] });
    expect(pickCrewLook('grp_1', { colour: 'mint' }, { prefs })).toBe(false);
    expect([prefs.gets, prefs.sets, rep.gets, rep.sets]).toEqual([0, 0, 0, 0]);
  });
});

describe('the card on a device (through the reputation read API)', () => {
  it('reads the local step at the home place; rivals only with both rivalry switches', () => {
    switchesOn('crew.card', 'rep.reputation');
    const rep = repStore();
    const c = buildCrewCard(SQUAD, { prefs: new SpyStore(), rep: { store: rep, now } })!;
    expect(c.standing).toMatchObject({ tier: 2, tierName: 'Regular', counted: 1, of: 5 });
    expect(c.rivals).toEqual([]);
    expect(rep.sets).toBe(0);

    switchesOn('crew.card', 'crew.rivalry', 'rep.reputation');
    expect(buildCrewCard(SQUAD, { prefs: new SpyStore(), rep: { store: rep, now } })!.rivals).toEqual([]);   // rep.rivalries is off

    switchesOn('crew.card', 'crew.rivalry', 'rep.reputation', 'rep.rivalries');
    const r = buildCrewCard(SQUAD, { prefs: new SpyStore(), rep: { store: rep, now } })!.rivals;
    expect(r.map((x) => [x.id, x.atHome, x.href])).toEqual([['ace', true, '/play/onevone'], ['halo', false, '/play/tennis']]);
    expect(rep.sets).toBe(0);
  });
  it('a pick is kept on the device and changes the card; an unknown place is not kept; reset gives the group look back', () => {
    switchesOn('crew.card', 'crew.identity', 'rep.reputation');
    const prefs = new SpyStore(); const o = { prefs, rep: { store: repStore(), now } };
    expect(pickCrewLook('grp_1', { colour: 'rose', emblem: 'rocket' }, o)).toBe(true);
    expect(pickCrewLook('grp_1', { homePlace: 'fh.clay' }, o)).toBe(true);
    expect(buildCrewCard(SQUAD, o)).toMatchObject({ colour: 'rose', emblem: 'rocket', home: { id: 'fh.clay', from: 'picked' }, standing: { tier: 1 } });
    pickCrewLook('grp_1', { homePlace: 'zz.nowhere' }, o);
    expect(readCrewPrefs(prefs).grp_1.homePlace).toBe('fh.clay');
    pickCrewLook('grp_1', { homePlace: null }, o);
    expect(buildCrewCard(SQUAD, o)!.home).toMatchObject({ id: 'com.courts', from: 'group' });
    expect(resetCrewLook('grp_1', o)).toBe(true);
    expect(buildCrewCard(SQUAD, o)).toMatchObject({ colour: 'gold', emblem: 'star' });
    expect([...prefs.data.keys()]).toEqual([CREW_PREFS_KEY]);
  });
});

describe('the words', () => {
  it('no line uses a banned word, promises contact, or names a number of points', () => {
    for (const line of allCrewLines()) {
      for (const re of BANNED_WORDING) expect(new RegExp(re.source, 'i').test(line), line).toBe(false);
      expect(/\b(chat|message|messages|dm|dms|invite|invites|add friend|friend request|follow|strangers?|nearby|find players|points?|pts|xp|coins?|credits?|shards?|wanted|gang|turf|beef|enemy|enemies|war)\b/i.test(line), line).toBe(false);
      expect(line.length).toBeLessThanOrEqual(90);
    }
    expect(allCrewLines().length).toBeGreaterThanOrEqual(24);
  });
});

describe('the source of the pass: no way to reach a person, no server, one door to reputation', () => {
  const files = [
    ...readdirSync(join(ROOT, 'lib', 'crews')).map((f) => join('lib', 'crews', f)),
    ...readdirSync(join(ROOT, 'components', 'crews')).map((f) => join('components', 'crews', f)),
  ].filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => f.split('\\').join('/'));
  const code = (f: string): string => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g, '$1');
  const importsOf = (src: string): string[] => [...src.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);

  it('found the files', () => {
    expect(files.sort()).toEqual(['components/crews/crew-card.tsx', 'components/crews/when-on.tsx', 'lib/crews/index.ts', 'lib/crews/lines.ts', 'lib/crews/model.ts', 'lib/crews/prefs.ts', 'lib/crews/rivalry.ts', 'lib/crews/switches.ts']);
  });
  it('none makes a network call or names a route (control: the scanner sees one)', () => {
    const NET = /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeerConnection|BroadcastChannel|postMessage|navigator\.share|['"]use server['"]|\/api\//;
    expect(NET.test("await fetch('/x')")).toBe(true); expect(NET.test("new WebSocket(u)")).toBe(true); expect(NET.test("'/api/groups'")).toBe(true);
    for (const f of files) expect(NET.test(code(f)), f).toBe(false);
  });
  it('none has a place to type or upload: no text box, no file input, no editable element (the one select lists city places)', () => {
    const TYPED = /<input\b|<textarea\b|contentEditable|type=["']file["']|FileReader|createObjectURL|<form\b|clipboard/i;
    expect(TYPED.test('<input value={x} />')).toBe(true);
    for (const f of files) expect(TYPED.test(code(f)), f).toBe(false);
    const card = code('components/crews/crew-card.tsx');
    expect(card.match(/<select\b/g)).toHaveLength(1);
    expect(card).toMatch(/picker\.places\.map\(\(p\) => <option key=\{p\.id\} value=\{p\.id\}>\{p\.name\}<\/option>\)/);
  });
  it('none imports a server, account, party, invite, money or age module; only rivalry.ts reads lib/reputation', () => {
    const BAD = /(^|\/)(db|prisma|auth|api|party|net|mp|social|share|coach|wallet|payments?|stripe[\w-]*|economy[\w-]*|rewards|progression|age|privacy|consent|server)(\/|$)|groups\/(server|store|gates)|next-auth/;
    for (const bad of ['@/lib/db', '@/lib/groups/server', '@/lib/party/social/state', '@/lib/age/ageRules', 'next-auth/react']) expect(BAD.test(bad.replace(/^@\//, '')), bad).toBe(true);
    for (const ok of ['@/lib/groups/types', '@/lib/feel-panel/feel', '@/lib/reputation', './prefs', 'react', 'lucide-react', '@/components/ui/fel']) expect(BAD.test(ok.replace(/^@\//, '')), ok).toBe(false);
    for (const f of files) {
      const specs = importsOf(readFileSync(join(ROOT, f), 'utf8'));
      for (const spec of specs) expect(BAD.test(spec.replace(/^@\//, '')), `${f} -> ${spec}`).toBe(false);
      expect(specs.some((s) => /(^|\/)reputation(\/|$)/.test(s)), f).toBe(f === 'lib/crews/rivalry.ts');
    }
    expect(importsOf(readFileSync(join(ROOT, 'lib/crews/rivalry.ts'), 'utf8')).filter((s) => s.includes('reputation'))).toEqual(['@/lib/reputation']);
  });
  it('the pure model reads no clock, storage, switch or random number', () => {
    const src = code('lib/crews/model.ts');
    expect(/\bDate\.now\b|\bnew Date\b|localStorage|sessionStorage|Math\.random|\bwindow\b|feel\(/.test(src)).toBe(false);
    expect(importsOf(readFileSync(join(ROOT, 'lib/crews/model.ts'), 'utf8')).sort()).toEqual(['./lines', '@/lib/groups/types']);
  });
  it('only prefs.ts touches storage, and only its one key', () => {
    for (const f of files) expect(/localStorage|sessionStorage|indexedDB|document\.cookie/.test(code(f)), f).toBe(f === 'lib/crews/prefs.ts');
    expect(code('lib/crews/prefs.ts').match(/fel\.[\w.]+/g)).toEqual(['fel.crews.v1']);
  });
  it('the group page mounts the card with the group own fields and a COUNT, never the member list', () => {
    const g = readFileSync(join(ROOT, 'components/groups/group-screen.tsx'), 'utf8');
    expect(g).toContain("<CrewCard group={{ id: g.id, kind: g.kind, name: g.name, color: g.color, members: g.members.length, homeCourt: g.homeCourt }} />");
    expect(g.match(/<CrewCard\b/g)).toHaveLength(1);
  });
  it('no route, page or schema file belongs to the pass', () => {
    const all = (dir: string, out: string[] = []): string[] => {
      for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        if (e.isDirectory()) all(join(dir, e.name), out); else if (/\.tsx?$/.test(e.name)) out.push(join(dir, e.name).split('\\').join('/'));
      }
      return out;
    };
    const importers = all('app').filter((f) => /['"]@\/(lib|components)\/crews(\/|['"])/.test(readFileSync(join(ROOT, f), 'utf8')));
    expect(importers).toEqual([]);
  });
});
