// quality pass 20: the crew card as markup (no screen was seen: these check structure and words, not looks). With every switch
// at its shipped 0 the mounted card draws nothing and never touches a device store.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CREW_EMBLEM_ICONS, CrewCard, CrewCardView, type CrewPicker } from './crew-card';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { crewPlaces } from '@/lib/crews';
import { CREW_COPY } from '@/lib/crews/lines';
import { CREW_COLOURS, CREW_EMBLEM_IDS, NO_REP, crewCard, type CrewRepRead, type CrewSource } from '@/lib/crews/model';
import type { CrewStorage } from '@/lib/crews/prefs';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;

class SpyStore implements CrewStorage {
  data = new Map<string, string>(); gets = 0; sets = 0;
  getItem(k: string): string | null { this.gets++; return this.data.get(k) ?? null; }
  setItem(k: string, v: string): void { this.sets++; this.data.set(k, v); }
}
afterEach(() => resetFeelForTests());

const PLACES = crewPlaces();
const TEAM: CrewSource = { id: 'grp_9', kind: 'team', name: "St. Mary's U-16", color: 'violet', members: 14, homeCourt: { ref: 'venue:venicebeach', name: 'Venice Beach Court' } };
const REP: CrewRepRead = {
  on: true, placeTiers: { 'com.courts': 3 }, tierNames: ['New here', 'Seen around', 'Regular', 'Known', 'Local legend'],
  rivals: [{ id: 'halo', name: 'Halo', venue: 'The Clay Courts', href: '/play/tennis', heat: 4, heatName: 'Hot' }, { id: 'ace', name: 'Ace', venue: 'The Commons Courts', href: '/play/onevone', heat: 2, heatName: 'Warm' }],
  rivalHomes: { halo: 'fh.clay', ace: 'com.courts' },
};
const noop: CrewPicker = { places: PLACES, onColour() {}, onEmblem() {}, onHome() {}, onReset() {} };

describe('the mounted card and its switch', () => {
  it('with crew.card at its shipped 0: nothing is drawn and no store is touched', () => {
    const prefs = new SpyStore(); const rep = new SpyStore();
    expect(html(h(CrewCard, { group: TEAM, device: { prefs, rep: { store: rep } } }))).toBe('');
    expect([prefs.gets, prefs.sets, rep.gets, rep.sets]).toEqual([0, 0, 0, 0]);
  });
  it('with the switch on, the server render and the first paint still draw nothing (the device is read after mount)', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('crew.card', 1);
    const prefs = new SpyStore();
    expect(html(h(CrewCard, { group: TEAM, device: { prefs } }))).toBe('');
    expect([prefs.gets, prefs.sets]).toEqual([0, 0]);
  });
});

describe('the card, state by state', () => {
  it('the plain card: the group name, the count, the home place from the group, no standing while reputation is off', () => {
    const out = html(h(CrewCardView, { card: crewCard(TEAM, {}, PLACES, NO_REP) }));
    expect(out).toContain('data-testid="crew-card"');
    expect(out).toContain('data-crew-kind="team"'); expect(out).toContain('data-crew-colour="violet"'); expect(out).toContain('data-crew-emblem="star"');
    expect(out).toContain("St. Mary's U-16"); expect(out).toContain('14 members');
    expect(out).toContain('data-crew-home="com.courts"'); expect(out).toContain('data-crew-home-from="group"'); expect(out).toContain(CREW_COPY.homeFromTeam);
    expect(out).not.toContain('data-crew-standing='); expect(out).toContain(CREW_COPY.standingOff);
    expect(out).not.toContain('data-crew-rivals'); expect(out).not.toContain(CREW_COPY.rivals);
    expect(out).not.toContain('data-crew-picker');
    expect(out).toContain(CREW_COPY.onDevice);
    expect(out).toContain('aria-label="Star emblem"');
  });
  it('no home place: says so, and asks for one before a standing', () => {
    const out = html(h(CrewCardView, { card: crewCard({ ...TEAM, homeCourt: null }, {}, PLACES, REP) }));
    expect(out).toContain('data-crew-no-home'); expect(out).toContain(CREW_COPY.noHome); expect(out).toContain(CREW_COPY.standingNoHome);
    expect(out).not.toContain('data-crew-standing=');
  });
  it('a standing: the step by name and "1 of N members" in words, never a number of points', () => {
    const out = html(h(CrewCardView, { card: crewCard(TEAM, {}, PLACES, REP) }));
    expect(out).toContain('data-crew-standing="3"'); expect(out).toContain('data-testid="crew-standing-tier"'); expect(out).toContain('Known');
    expect(out).toContain('Counted from your games on this device: 1 of 14 members.');
    expect(out).not.toMatch(/\b\d+\s*(pts|points)\b/i);
  });
  it('rivals shown and empty: the empty note', () => {
    const out = html(h(CrewCardView, { card: crewCard(TEAM, {}, PLACES, REP, { identityOn: false, rivalryOn: false }), showRivals: true }));
    expect(out).toContain('data-testid="crew-no-rivals"'); expect(out).toContain(CREW_COPY.noRivals);
  });
  it('rivals: the one at the home place first, each with a link to the real game and nothing else to press', () => {
    const out = html(h(CrewCardView, { card: crewCard(TEAM, {}, PLACES, REP, { identityOn: false, rivalryOn: true }), showRivals: true }));
    expect(out.indexOf('data-crew-rival="ace"')).toBeLessThan(out.indexOf('data-crew-rival="halo"'));
    expect(out).toContain('data-crew-rival-home="1"'); expect(out).toContain(CREW_COPY.rivalAtHome);
    expect(out).toContain('href="/play/onevone"'); expect(out).toContain('Rematch at The Commons Courts'); expect(out).toContain('href="/play/tennis"');
    expect(count(out, /<a\b/g)).toBe(2); expect(count(out, /<button\b/g)).toBe(0);
    for (const m of out.matchAll(/href="([^"]*)"/g)) expect(m[1]).toMatch(/^\/play\/[a-z-]+$/);
  });
  it('the look picker: eight colours, twelve emblems, the city places, one reset; every control is a button or the one select', () => {
    const card = crewCard(TEAM, { colour: 'rose', emblem: 'rocket', homePlace: 'fh.clay' }, PLACES, REP, { identityOn: true, rivalryOn: false });
    const out = html(h(CrewCardView, { card, picker: noop }));
    expect(out).toContain('data-crew-picker'); expect(out).toContain('data-crew-colour="rose"'); expect(out).toContain('data-crew-emblem="rocket"');
    expect(count(out, /data-crew-pick-colour=/g)).toBe(8); expect(count(out, /data-crew-pick-emblem=/g)).toBe(12);
    for (const c of CREW_COLOURS) expect(out).toContain(`data-crew-pick-colour="${c}"`);
    for (const e of CREW_EMBLEM_IDS) expect(out).toContain(`data-crew-pick-emblem="${e}"`);
    expect(count(out, /aria-checked="true"/g)).toBe(2);
    expect(count(out, /<option\b/g)).toBe(PLACES.length + 1);
    expect(out).toContain('data-crew-home-from="picked"'); expect(out).toContain('The Clay Courts');
    expect(count(out, /<button\b/g)).toBe(8 + 12 + 1); expect(count(out, /type="button"/g)).toBe(21);
    expect(count(out, /<select\b/g)).toBe(1);
    expect(out).not.toMatch(/<input\b|<textarea\b|contenteditable/i);
  });
  it('the picker calls back with listed values only', () => {
    // the handlers are wired in the source: each control hands its own listed id (read from the file, since effects and clicks do not run here)
    const src = readFileSync(join(__dirname, 'crew-card.tsx'), 'utf8');
    expect(src).toContain('onClick={() => picker.onColour(c)}'); expect(src).toContain('onClick={() => picker.onEmblem(e.id)}');
    expect(src).toContain('onChange={(ev) => picker.onHome(ev.target.value || null)}'); expect(src).toContain('onClick={() => picker.onReset()}');
  });
  it('there is one picture for every emblem id and no other', () => {
    expect(Object.keys(CREW_EMBLEM_ICONS).sort()).toEqual([...CREW_EMBLEM_IDS].sort());
  });
  it('no member is named on the card: it is handed a count', () => {
    const out = html(h(CrewCardView, { card: crewCard({ ...TEAM, members: 3 }, {}, PLACES, REP, { identityOn: true, rivalryOn: true }), picker: noop, showRivals: true }));
    expect(out).toContain('3 members');
    expect(out).not.toMatch(/userId|data-buddy|@/);
  });
});
