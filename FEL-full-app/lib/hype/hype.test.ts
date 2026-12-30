// quality pass 15 (audit Phase 12, last third): Tournament Hype. Headless: nothing here has been seen. These pin the rules: the
// calendar, a meter that is deterministic and bounded and never falls for resting, the stages and flags, the switch, the words.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  HYPE_BANNER_DAYS, HYPE_EVENTS, HYPE_FINAL_DAYS, HYPE_LEAD_DAYS, HYPE_MAX, HYPE_SETTLE_DAYS, HYPE_STAGES, NO_FACTS, factsPart, hypeBoard, hypeFor, lastDay,
  nextDay, timePart, type HypeFacts,
} from './hype';
import { CARD_LINES, HYPE_COPY, PEOPLE_LINES, POSTER_LINES, STAGE_WORDS, allHypeLines, cardLine, peopleLine, posterLine, whenWords } from './lines';
import { REP_HYPE, hypeSwitchOn } from './switches';
import { bigStageToday, hypeAt, hypeCardRows, hypeFactsAt, hypeFlags, hypeOn, hypePeopleLine, hypeReads, hypeToday } from './index';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { applyEvent, dayOf, emptyRepState, type RepState } from '@/lib/reputation/ledger';
import { REP_PLACES } from '@/lib/reputation/places';
import { RIVAL_CAST, emptyRivalState, meetRival, type RivalState } from '@/lib/reputation/rivals';
import { REP_STORE_KEY, writeSaved, type RepStorage } from '@/lib/reputation/store';
import { reputationView } from '@/lib/reputation/view';
import { ReputationCardView } from '@/components/reputation/reputation-card';
import { BANNED_WORDING } from '@/lib/mirror-loop/wording';

const ROOT = join(__dirname, '..', '..');
const CUP = HYPE_EVENTS[0];
/** A day the cup falls on, far from 1970. */
const CUP_DAY = nextDay(CUP, 20_800);
const MS = 86_400_000;

class SpyStore implements RepStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
function switchesOn(...ids: string[]): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  if (!ids.includes('rep.reputation')) setFeelOverride('rep.reputation', 0);   // it ships 1 since 2026-12-30: here it is on only when named
  for (const id of ids) setFeelOverride(id, 1);
}
afterEach(() => resetFeelForTests());

/** A device that has played at the Commons Courts for a week: the place known, Ace a live rival with wins on the board. */
function playedStore(today: number): SpyStore {
  let rep: RepState = emptyRepState();
  let rivals: RivalState = emptyRivalState();
  for (let d = 6; d >= 0; d--) {
    for (let i = 0; i < 4; i++) rep = applyEvent(rep, { kind: 'game', place: 'com.courts', won: true, quality: 0.9 }, today - d).state;
    rivals = meetRival(rivals, { rivalId: 'ace', won: d % 2 === 0, score: d % 2 === 0 ? 11 : 9, opponentScore: 10 }, today - d).state;
  }
  const st = new SpyStore();
  writeSaved({ rep, rivals }, st);
  st.sets = 0;
  return st;
}

describe('quality pass 15: the calendar', () => {
  it('every event is at a real reputation place, under its own name, and opens a real route', () => {
    expect(HYPE_EVENTS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(HYPE_EVENTS.map((e) => e.id)).size).toBe(HYPE_EVENTS.length);
    expect(new Set(HYPE_EVENTS.map((e) => e.place)).size).toBe(HYPE_EVENTS.length);   // one big game a venue
    for (const e of HYPE_EVENTS) {
      const place = REP_PLACES.find((p) => p.id === e.place);
      expect(place, e.id).toBeTruthy();
      expect(e.venue).toBe(place!.name);
      expect(existsSync(join(ROOT, 'app', ...e.href.split('?')[0].split('/').filter(Boolean), 'page.tsx')), e.href).toBe(true);
      // the route is the game of a rival whose home the venue is: that is the game played on the day
      expect(RIVAL_CAST.some((r) => r.place === e.place && r.href === e.href), e.id).toBe(true);
      expect(e.everyDays).toBeGreaterThan(HYPE_LEAD_DAYS);   // one lead-up never runs into the next
      expect(e.firstDay % 7).toBe(2);                         // a Saturday (1970-01-03)
      expect(e.everyDays % 7).toBe(0);
    }
  });
  it('the next day and the last day are a period apart, and today counts as the next', () => {
    for (const e of HYPE_EVENTS) for (let t = 20_800; t < 20_800 + 90; t++) {
      const n = nextDay(e, t), l = lastDay(e, t);
      expect(n).toBeGreaterThanOrEqual(t); expect(n - t).toBeLessThan(e.everyDays);
      expect(l).toBeLessThan(t); expect(n - l).toBe(e.everyDays);
      expect((n - e.firstDay) % e.everyDays).toBe(0);
    }
    expect(nextDay(CUP, CUP_DAY)).toBe(CUP_DAY);
  });
  it('the day is the reputation ledger\'s day', () => {
    for (const ms of [0, 1, MS - 1, MS, 1_797_000_000_000]) expect(hypeToday({ now: () => ms })).toBe(dayOf(ms));
  });
});

describe('quality pass 15: the meter', () => {
  const FULL: HypeFacts = { placeTier: 4, rivalWins: 99, rivalHeat: 5 };
  it('is deterministic: the same day and facts give the same read', () => {
    for (let t = CUP_DAY - 20; t <= CUP_DAY + 10; t++) expect(hypeFor(CUP, t, FULL)).toEqual(hypeFor(CUP, t, FULL));
    expect(hypeBoard(CUP_DAY - 2).map((r) => r.id)).toEqual(hypeBoard(CUP_DAY - 2).map((r) => r.id));
  });
  it('is bounded: whole, inside 0..100, on every day and with any facts handed in', () => {
    const wild: HypeFacts[] = [NO_FACTS, FULL, { placeTier: 1e9, rivalWins: 1e9, rivalHeat: 1e9 }, { placeTier: -5, rivalWins: -5, rivalHeat: -5 }, { placeTier: NaN, rivalWins: Infinity, rivalHeat: NaN }];
    for (const e of HYPE_EVENTS) for (const f of wild) for (let t = 20_800; t < 20_800 + 120; t++) {
      const r = hypeFor(e, t, f);
      expect(Number.isInteger(r.hype)).toBe(true);
      expect(r.hype).toBeGreaterThanOrEqual(0); expect(r.hype).toBeLessThanOrEqual(HYPE_MAX);
      expect(HYPE_STAGES).toContain(r.stage);
    }
    expect(hypeFor(CUP, CUP_DAY, FULL).hype).toBe(HYPE_MAX);
    expect(factsPart({ placeTier: 1e9, rivalWins: 1e9, rivalHeat: 1e9 })).toBe(factsPart(FULL));
    expect(factsPart({ placeTier: NaN, rivalWins: -1, rivalHeat: NaN })).toBe(0);
    expect(hypeFor(CUP, NaN, FULL).hype).toBeGreaterThanOrEqual(0);
  });
  it('NEVER FALLS FOR RESTING: with nothing done, every day of the lead-up is at least the day before, and the last three climb fastest', () => {
    const days = Array.from({ length: HYPE_LEAD_DAYS + 1 }, (_, i) => hypeFor(CUP, CUP_DAY - HYPE_LEAD_DAYS + i, NO_FACTS).hype);
    for (let i = 1; i < days.length; i++) expect(days[i]).toBeGreaterThan(days[i - 1]);
    const early = days[1] - days[0], late = days[days.length - 1] - days[days.length - 2];
    expect(late).toBeGreaterThan(early * 2);
    expect(timePart(HYPE_LEAD_DAYS + 1)).toBe(0);
    expect(timePart(HYPE_FINAL_DAYS)).toBeLessThan(timePart(0));
  });
  it('what you bring only ever adds: a higher step, more games taken off a rival, a hotter rivalry', () => {
    const t = CUP_DAY - 5;
    const base = hypeFor(CUP, t, NO_FACTS).hype;
    for (let tier = 1; tier <= 4; tier++) expect(hypeFor(CUP, t, { ...NO_FACTS, placeTier: tier }).hype).toBeGreaterThan(hypeFor(CUP, t, { ...NO_FACTS, placeTier: tier - 1 }).hype);
    for (let w = 1; w <= 6; w++) expect(hypeFor(CUP, t, { ...NO_FACTS, rivalWins: w }).hype).toBeGreaterThan(hypeFor(CUP, t, { ...NO_FACTS, rivalWins: w - 1 }).hype);
    for (let heat = 1; heat <= 5; heat++) expect(hypeFor(CUP, t, { ...NO_FACTS, rivalHeat: heat }).hype).toBeGreaterThan(hypeFor(CUP, t, { ...NO_FACTS, rivalHeat: heat - 1 }).hype);
    expect(hypeFor(CUP, t, { ...NO_FACTS, rivalWins: 50 }).hype).toBe(hypeFor(CUP, t, { ...NO_FACTS, rivalWins: 6 }).hype);   // capped: cannot be farmed
    expect(base).toBeGreaterThan(0);
    // a loss is not a fact the model takes: there is nothing to hand in that lowers it
    expect(Object.keys(NO_FACTS).sort()).toEqual(['placeTier', 'rivalHeat', 'rivalWins']);
  });
  it('the stages in order through one round of the calendar: quiet or winding down, posted, building, high, today, after', () => {
    const seen: string[] = [];
    for (let t = CUP_DAY - CUP.everyDays + 1; t <= CUP_DAY + HYPE_BANNER_DAYS + 1; t++) { const s = hypeFor(CUP, t, NO_FACTS).stage; if (seen[seen.length - 1] !== s) seen.push(s); }
    expect(seen).toEqual(['after', 'posted', 'building', 'high', 'today', 'after', 'posted']);
    // a calendar with a longer gap goes quiet in between
    const open = HYPE_EVENTS.find((e) => e.id === 'ringhall-open')!, od = nextDay(open, 20_800);
    expect(hypeFor(open, od + HYPE_BANNER_DAYS + 1, NO_FACTS).stage).toBe('quiet');
    expect(hypeFor(open, od + HYPE_BANNER_DAYS + 1, NO_FACTS).hype).toBe(0);
    // the last three days are high whatever you have done, and a known player with a hot rival gets there sooner
    for (let d = 1; d <= HYPE_FINAL_DAYS; d++) expect(hypeFor(CUP, CUP_DAY - d, NO_FACTS).stage).toBe('high');
    expect(hypeFor(CUP, CUP_DAY - 6, NO_FACTS).stage).not.toBe('high');
    expect(hypeFor(CUP, CUP_DAY - 6, { placeTier: 4, rivalWins: 6, rivalHeat: 5 }).stage).toBe('high');
  });
  it('the flags the city reads: a poster from the first day, a countdown once it is building, banners near the day and after', () => {
    const posted = hypeFor(CUP, CUP_DAY - HYPE_LEAD_DAYS, NO_FACTS);
    expect([posted.stage, posted.poster, posted.countdown, posted.banner]).toEqual(['posted', true, null, false]);
    const high = hypeFor(CUP, CUP_DAY - 2, NO_FACTS);
    expect([high.poster, high.countdown, high.banner, high.daysUntil]).toEqual([true, 2, true, 2]);
    const day = hypeFor(CUP, CUP_DAY, NO_FACTS);
    expect([day.stage, day.countdown, day.banner]).toEqual(['today', 0, true]);
    const after = hypeFor(CUP, CUP_DAY + 1, NO_FACTS);
    expect([after.stage, after.poster, after.banner, after.daysUntil, after.daysSince]).toEqual(['after', false, true, null, 1]);
  });
  it('after the day it settles over three days, win or lose, and never jumps back up', () => {
    const on = hypeFor(CUP, CUP_DAY, NO_FACTS).hype;
    let last = on;
    for (let d = 1; d <= HYPE_SETTLE_DAYS; d++) { const r = hypeFor(CUP, CUP_DAY + d, NO_FACTS); expect(r.stage).toBe('after'); expect(r.hype).toBeLessThan(last); last = r.hype; }
    expect(last).toBe(0);
  });
  it('the board lists every event, the liveliest first', () => {
    const b = hypeBoard(CUP_DAY);
    expect(b.map((r) => r.id).sort()).toEqual(HYPE_EVENTS.map((e) => e.id).sort());
    expect(b[0].id).toBe('commons-cup'); expect(b[0].stage).toBe('today');
  });
});

describe('quality pass 15: rep.hype, the switch', () => {
  it('ships off, and off means nothing: no reads, no rows, no flags, no line, and the device store is never looked at', () => {
    expect(REP_HYPE).toBe(0);
    expect([hypeSwitchOn(), hypeOn()]).toEqual([false, false]);
    const st = playedStore(CUP_DAY - 2), o = { store: st, now: () => (CUP_DAY - 2) * MS };
    st.gets = 0;
    expect(hypeReads(o)).toEqual([]); expect(hypeCardRows(o)).toEqual([]); expect(hypeFlags(o)).toEqual([]);
    expect(hypeAt('com.courts', o)).toBeNull(); expect(hypePeopleLine('com.courts', 0.2, o)).toBeNull(); expect(bigStageToday('hoops3v3', o)).toBe(false);
    expect([st.gets, st.sets]).toEqual([0, 0]);
  });
  it('needs rep.reputation too: hype alone is still nothing', () => {
    switchesOn('rep.hype');
    const st = playedStore(CUP_DAY - 2);
    st.gets = 0;
    expect(hypeOn()).toBe(false);
    expect(hypeReads({ store: st, now: () => (CUP_DAY - 2) * MS })).toEqual([]);
    expect(st.gets).toBe(0);
  });
  it('on: it reads the venue step and the rival there from this device, and never writes', () => {
    switchesOn('rep.reputation', 'rep.rivalries', 'rep.hype');
    const today = CUP_DAY - 5, st = playedStore(today), o = { store: st, now: () => today * MS };
    const facts = hypeFactsAt('com.courts', o);
    expect(facts.placeTier).toBeGreaterThan(0); expect(facts.rivalWins).toBeGreaterThan(0); expect(facts.rivalHeat).toBeGreaterThan(0);
    expect(hypeFactsAt('com.blossom', o)).toEqual(NO_FACTS);
    const played = hypeAt('com.courts', o)!, fresh = hypeFor(CUP, today, NO_FACTS);
    expect(played.hype).toBeGreaterThan(fresh.hype);   // the same day, a player the venue knows: more hype
    expect(played.hype).toBe(hypeFor(CUP, today, facts).hype);
    expect(st.sets).toBe(0);
    // a brand-new device still gets the calendar (time alone)
    const empty = new SpyStore();
    expect(hypeAt('com.courts', { store: empty, now: () => today * MS })!.hype).toBe(fresh.hype);
    expect(empty.sets).toBe(0);
    // no store at all (the server): the calendar, and no throw
    expect(hypeReads({ store: null, now: () => today * MS }).length).toBe(HYPE_EVENTS.length);
  });
  it('the big stage: the venue\'s own game on the day of its event, and only then', () => {
    switchesOn('rep.reputation', 'rep.hype');
    const at = (day: number) => ({ store: null, now: () => day * MS });
    expect(bigStageToday('hoops3v3', at(CUP_DAY))).toBe(true);
    expect(bigStageToday('hoops1v1', at(CUP_DAY))).toBe(true);    // the Commons Courts' other game
    expect(bigStageToday('hoops3v3', at(CUP_DAY - 1))).toBe(false);
    expect(bigStageToday('tennis', at(CUP_DAY))).toBe(false);
    expect(bigStageToday(null, at(CUP_DAY))).toBe(false);
    expect(readFileSync(join(ROOT, 'components', 'reputation', 'run-feed.tsx'), 'utf8')).toMatch(/stage: bigStageToday\(mode, opts\)/);
  });
});

describe('quality pass 15: the surfaces', () => {
  it('the card rows: at most two, each a stage in words, a line and a real way to the game', () => {
    switchesOn('rep.reputation', 'rep.hype');
    const o = { store: null, now: () => (CUP_DAY - 2) * MS };
    const rows = hypeCardRows(o);
    expect(rows.length).toBeGreaterThan(0); expect(rows.length).toBeLessThanOrEqual(2);
    expect(rows[0].id).toBe('commons-cup'); expect(rows[0].stageWords).toBe(STAGE_WORDS.high);
    expect(rows[0].line).toBe('The Commons Cup is in two days at The Commons Courts. The whole street is looking forward to it.');
    expect(rows[0].href).toBe('/play/threevthree'); expect(rows[0].play).toBe(HYPE_COPY.playThere('The Commons Courts'));
  });
  it('the reputation card draws them, and draws nothing new without them', () => {
    const view = reputationView(emptyRepState(), emptyRivalState(), CUP_DAY, false);
    const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
    const off = html(h(ReputationCardView, { view }));
    expect(off).not.toContain('data-rep-hype');
    expect(off).toBe(html(h(ReputationCardView, { view, hype: [] })));
    const on = html(h(ReputationCardView, { view, hype: [{ id: 'commons-cup', stage: 'high', stageWords: STAGE_WORDS.high, line: 'The Commons Cup is tomorrow at The Commons Courts.', href: '/play/threevthree', play: 'Play at The Commons Courts' }] }));
    expect(on).toContain('data-rep-hype-event="commons-cup"'); expect(on).toContain(STAGE_WORDS.high); expect(on).toContain(HYPE_COPY.title);
    expect(on).toContain('href="/play/threevthree"'); expect(on).toContain('The Commons Cup is tomorrow');
    expect(on).not.toMatch(/<button/);   // a link to a real route, nothing that could be dead
    const card = readFileSync(join(ROOT, 'components', 'reputation', 'reputation-card.tsx'), 'utf8');
    expect(card).toMatch(/setHype\(hypeCardRows\(opts\)\)/);
  });
  it('the flags per place, and what people there say', () => {
    switchesOn('rep.reputation', 'rep.hype');
    const o = { store: null, now: () => (CUP_DAY - 2) * MS };
    const flag = hypeFlags(o).find((f) => f.place === 'com.courts')!;
    expect([flag.poster, flag.countdown, flag.banner, flag.stage]).toEqual([true, 2, true, 'high']);
    expect(flag.line).toBe('The Commons Cup, in two days. Banners are up along the street.');
    expect(PEOPLE_LINES.high.map((l) => l.replace('{short}', 'the cup').replace('{when}', 'in two days'))).toContain(hypePeopleLine('com.courts', 0.4, o));
    expect(hypePeopleLine('com.courts', 0.4, o)).toBe(hypePeopleLine('com.courts', 0.4, o));
    expect(hypePeopleLine('nowhere', 0.4, o)).toBeNull(); expect(hypePeopleLine('', 0.4, o)).toBeNull(); expect(hypePeopleLine(null, 0.4, o)).toBeNull();
    // the day the poster goes up people have nothing to say yet
    expect(hypePeopleLine('com.courts', 0.4, { store: null, now: () => (CUP_DAY - HYPE_LEAD_DAYS) * MS })).toBeNull();
  });
});

describe('quality pass 15: every word', () => {
  /** Whole words that may not appear (pass 14's list: insult, threat, crime, money and stakes, who the player is, rough words). */
  const BANNED = [
    'loser', 'losers', 'stupid', 'dumb', 'idiot', 'trash', 'garbage', 'pathetic', 'weak', 'worthless', 'useless', 'lame', 'clown', 'scrub', 'noob', 'bum',
    'suck', 'sucks', 'sucked', 'embarrass', 'embarrassing', 'embarrassed', 'shame', 'ashamed', 'cry', 'crying', 'baby', 'coward', 'scared', 'afraid', 'fear',
    'hate', 'ugly', 'fat', 'slow', 'fail', 'failed', 'failure', 'quit', 'quitter', 'lazy', 'bad',
    'kill', 'killed', 'die', 'dead', 'death', 'destroy', 'destroyed', 'crush', 'crushed', 'smash', 'hurt', 'pain', 'blood', 'bleed', 'break', 'broke',
    'beatdown', 'punish', 'punished', 'revenge', 'payback', 'enemy', 'war', 'fight', 'attack', 'threat', 'watch your back', 'shut up', 'own you', 'owned',
    'wanted', 'police', 'cop', 'cops', 'crime', 'steal', 'stole', 'rob', 'gun', 'weapon', 'chase', 'gang', 'jail', 'arrest',
    'bet', 'bets', 'wager', 'gamble', 'money', 'cash', 'pay', 'paid', 'prize', 'prizes', 'coins', 'credits', 'stake', 'stakes', 'buy', 'fee', 'jackpot', 'pot',
    'kid', 'kiddo', 'boy', 'girl', 'son', 'age', 'old', 'young', 'address', 'school',
    'damn', 'hell', 'crap', 'heck', 'freaking', 'wtf', 'omg',
  ];
  const hit = (line: string): string | null => {
    const low = ` ${line.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')} `;
    return BANNED.find((w) => low.includes(` ${w} `)) ?? null;
  };
  const lines = allHypeLines(HYPE_EVENTS);
  it('the sweep catches a banned word and passes a clean line (the control)', () => {
    expect(hit('Winner takes the prize.')).toBe('prize');
    expect(hit('I bet you cannot.')).toBe('bet');
    expect(hit('Nothing is at stake.')).toBe('stake');
    expect(hit('The poster is up. See you there.')).toBeNull();
  });
  it('covers every pool, on every day of a lead-up', () => {
    expect(lines.length).toBeGreaterThan(150);
    for (const e of HYPE_EVENTS) for (let t = CUP_DAY - 20; t <= CUP_DAY + 20; t++) {
      const r = hypeFor(e, t, NO_FACTS);
      for (const l of [cardLine(r), posterLine(r), peopleLine(r, 0), peopleLine(r, 0.5), peopleLine(r, 0.999)]) if (l) expect(lines, l).toContain(l);
    }
    for (const s of HYPE_STAGES) if (s !== 'quiet') { expect(CARD_LINES[s]).toBeTruthy(); expect(POSTER_LINES[s]).toBeTruthy(); }
  });
  it('is clean of every banned word, short, plain, and never shouts or leaves a blank unfilled', () => {
    expect(lines.map((line) => ({ line, word: hit(line) })).filter((x) => x.word)).toEqual([]);
    for (const l of lines) {
      expect(l.trim().length, l).toBeGreaterThan(0);
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(24);
      expect(/[A-Z]{4,}/.test(l), l).toBe(false);
      expect(/[{}]|!!|[’'"]/.test(l), l).toBe(false);
      for (const re of BANNED_WORDING) expect(l, l).not.toMatch(new RegExp(re.source, 'i'));
    }
  });
  it('what a person says fits pass 13\'s chip: one short sentence or two, no digits, no name, nothing cold', () => {
    const cold = /\b(lose|lost|worse|worst|sick|must|should|late|missed|finally|home|name|win|free|dare)\b/i;
    for (const e of HYPE_EVENTS) for (let d = 0; d <= 14; d++) for (const pool of Object.values(PEOPLE_LINES)) for (const raw of pool) {
      const l = raw.replace('{short}', e.short).replace('{when}', whenWords(d));
      expect(l.length, l).toBeLessThanOrEqual(72);
      expect(l, l).toMatch(/^[A-Z][A-Za-z ,.]*[.!?]$/);
      expect(l, l).not.toMatch(cold);
    }
    expect([whenWords(0), whenWords(1), whenWords(3), whenWords(14), whenWords(15), whenWords(null), whenWords(NaN)]).toEqual(['today', 'tomorrow', 'in three days', 'in fourteen days', 'soon', 'soon', 'soon']);
  });
  it('no line scolds for resting or staying away, and none promises anything to take home', () => {
    for (const l of lines) expect(l, l).not.toMatch(/\b(where were you|you missed|too late|skipped|reward|trophy|earn|winnings)\b/i);
  });
});

describe('quality pass 15: hype is clean (it pays nothing and changes no stat)', () => {
  const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  const importsOf = (src: string): string[] => [...src.matchAll(/(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
  const FORBIDDEN = /(^|\/)(wallet|payments?|payouts?|stripe[\w-]*|economy[\w-]*|credits|studio-credits|ladder-payouts|session-payout|rewards|shop|seller|fees|entitlements|shard-packs|cosmetics|progression|player-level|mastery|season|streak|prq[\w-]*|arena[\w-]*|competition|sessions|db|prisma|auth|api)(\/|\.ts$|$)|attribute|xp\b|payout|wallet/i;
  it('found the files', () => { expect(files.sort()).toEqual(['hype.ts', 'index.ts', 'lines.ts', 'switches.ts']); });
  it('the scan knows a forbidden module (the control)', () => {
    for (const bad of ['@/lib/wallet/dailyKey', '@/lib/progression', '@/lib/session-payout', '@/lib/hoops/attributes', '@/lib/db']) expect(FORBIDDEN.test(bad), bad).toBe(true);
    for (const ok of ['./hype', '@/lib/reputation', '@/lib/reputation/switches', '@/lib/feel-panel/feel']) expect(FORBIDDEN.test(ok), ok).toBe(false);
  });
  it('nothing in lib/hype imports a module that decides XP, money, a rating or a payout, or talks to a server', () => {
    for (const f of files) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      for (const spec of importsOf(src)) expect(FORBIDDEN.test(spec), `${f} -> ${spec}`).toBe(false);
      expect(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|['"]use server['"]|\/api\/|localStorage|setItem\(/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')), f).toBe(false);
    }
  });
  it('the model and the words are pure: their own folder only, no clock, no storage, no random', () => {
    for (const f of ['hype.ts', 'lines.ts']) {
      const src = readFileSync(join(__dirname, f), 'utf8');
      for (const spec of importsOf(src)) expect(spec.startsWith('./'), `${f} -> ${spec}`).toBe(true);
      expect(/\bDate\.now\b|\bnew Date\b|Math\.random|\bwindow\b/.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')), f).toBe(false);
    }
  });
  it('a read never changes what is stored', () => {
    switchesOn('rep.reputation', 'rep.rivalries', 'rep.hype');
    const st = playedStore(CUP_DAY), before = st.data.get(REP_STORE_KEY);
    const o = { store: st, now: () => CUP_DAY * MS };
    hypeReads(o); hypeCardRows(o); hypeFlags(o); hypePeopleLine('com.courts', 0.3, o); bigStageToday('hoops3v3', o);
    expect(st.sets).toBe(0);
    expect(st.data.get(REP_STORE_KEY)).toBe(before);
  });
});
