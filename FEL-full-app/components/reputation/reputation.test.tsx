// quality pass 14: the Reputation card and the end card's note as markup (no screen was seen: these check structure and words, not
// looks). With every switch at its shipped 0 the mounted pieces draw nothing and never touch the device store.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ReputationCard, ReputationCardView } from './reputation-card';
import { ReputationRunFeed, ReputationRunNote, runForReputation } from './run-feed';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { REP_TIERS, applyEvent, emptyRepState, type RepState } from '@/lib/reputation/ledger';
import { REP_COPY } from '@/lib/reputation/lines';
import { emptyRivalState, meetRival, type RivalState } from '@/lib/reputation/rivals';
import { REP_STORE_KEY, type RepStorage } from '@/lib/reputation/store';
import { reputationView } from '@/lib/reputation/view';
import type { RunOutcome } from '@/lib/reputation';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el).replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const ROOT = join(__dirname, '..', '..');
const D = 20_000;

function switchesOn(...ids: Array<'rep.reputation' | 'rep.rivalries' | 'rep.card'>): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  for (const id of ids) setFeelOverride(id, 1);
}
afterEach(() => resetFeelForTests());

/** A played-in state: the Commons Courts and the Ring Hall known, Ace and Grit live rivals. */
function played(): { rep: RepState; rivals: RivalState; today: number } {
  let rep = emptyRepState();
  let rivals = emptyRivalState();
  for (let d = 0; d < 6; d++) {
    for (let i = 0; i < 4; i++) rep = applyEvent(rep, { kind: 'game', place: 'com.courts', won: i % 2 === 0, quality: 0.8 }, D + d).state;
    rep = applyEvent(rep, { kind: 'game', place: 'cs.ringhall', won: true }, D + d).state;
    rivals = meetRival(rivals, { rivalId: 'ace', won: d % 2 === 0, score: d % 2 === 0 ? 11 : 9, opponentScore: 10 }, D + d).state;
    if (d % 2 === 0) rivals = meetRival(rivals, { rivalId: 'grit', won: d === 0, score: 3, opponentScore: 2 }, D + d).state;
  }
  return { rep, rivals, today: D + 5 };
}

describe('the Reputation card', () => {
  it('a new player: the first step, how to start, and both empty states with one real way in', () => {
    const m = html(h(ReputationCardView, { view: reputationView(emptyRepState(), emptyRivalState(), D, true) }));
    expect(m).toContain('data-testid="reputation-card"'); expect(m).toContain('data-rep-tier="0"');
    expect(m).toContain(REP_COPY.title); expect(m).toContain('New here');
    expect(m).toContain(REP_COPY.toNext.start('Seen around'));
    expect(m).toContain(REP_COPY.noPlaces); expect(m).toContain(REP_COPY.noRivals);
    expect(m).toContain('href="/play"'); expect(m).toContain(REP_COPY.findGame);
    expect(m).toContain(REP_COPY.onDevice);
    expect(m).not.toContain('data-rep-rival='); expect(m).not.toContain('data-rep-place=');
  });
  it('a played-in player: the step, the way to the next one in words, the places, and each rival with a rematch link to the real game', () => {
    const { rep, rivals, today } = played();
    const view = reputationView(rep, rivals, today, true);
    const m = html(h(ReputationCardView, { view }));
    expect(m).toContain(`data-rep-tier="${view.tier}"`); expect(m).toContain(view.tierName); expect(m).toContain(view.words);
    expect([...m.matchAll(/data-rep-place="([\w.]+)"/g)].map((x) => x[1])).toEqual(['com.courts', 'cs.ringhall']);
    expect(m).toContain('The Commons Courts'); expect(m).toContain('The Ring Hall');
    expect(view.places[0].tier).toBeGreaterThan(view.places[1].tier);
    expect(m).toContain(REP_TIERS[view.places[0].tier].name);
    expect([...m.matchAll(/data-rep-rival="(\w+)"/g)].map((x) => x[1])).toEqual(view.rivals.map((r) => r.id));
    expect(view.rivals.map((r) => r.id).sort()).toEqual(['ace', 'grit']);
    expect(m).toContain('You 3, Ace 3'); expect(m).toContain('Ace won the last one.');
    expect(m).toContain('href="/play/onevone"'); expect(m).toContain('Rematch at The Commons Courts');
    expect(m).toContain('href="/play/karate-vs"'); expect(m).toContain('Rematch at The Ring Hall');
    for (const r of view.rivals) { expect(m).toContain(r.line); expect(m).toContain(r.heatName); }
    expect(m).not.toContain(REP_COPY.noRivals); expect(m).not.toContain(REP_COPY.noPlaces);
  });
  it('never shows the number: no points, no heat figure, only names and words', () => {
    const { rep, rivals, today } = played();
    const view = reputationView(rep, rivals, today, true);
    const text = html(h(ReputationCardView, { view })).replace(/<[^>]+>/g, ' ');
    const pts = rep.places['com.courts'].pts;
    expect(text).not.toContain(String(pts));
    expect(/\b\d+\s*(points|pts|%|of 100|\/\s*100)/i.test(text)).toBe(false);
    expect(JSON.stringify(view)).not.toContain('"pts"');
  });
  it('rivalries off: the card keeps the reputation half and lists no rival', () => {
    const { rep, rivals, today } = played();
    const m = html(h(ReputationCardView, { view: reputationView(rep, rivals, today, false) }));
    expect(m).toContain('data-rep-place="com.courts"'); expect(m).toContain(REP_COPY.noRivals); expect(m).not.toContain('data-rep-rival=');
  });
  it('a place you have been away from says it missed you, never anything cold', () => {
    const { rep, rivals, today } = played();
    const m = html(h(ReputationCardView, { view: reputationView(rep, rivals, today + 60, true) }));
    expect(m).toContain(REP_COPY.away);
  });
  it('every link on it goes somewhere real, and there is no button without a job', () => {
    const src = readFileSync(join(__dirname, 'reputation-card.tsx'), 'utf8') + readFileSync(join(__dirname, 'run-feed.tsx'), 'utf8');
    expect(/<button|<Button|href="#"|onClick=\{\s*\(\)\s*=>\s*\{\s*\}\s*\}/.test(src)).toBe(false);
    const { rep, rivals, today } = played();
    const m = html(h(ReputationCardView, { view: reputationView(rep, rivals, today, true) })) + html(h(ReputationCardView, { view: reputationView(emptyRepState(), emptyRivalState(), D, true) }));
    const hrefs = [...new Set([...m.matchAll(/href="([^"]+)"/g)].map((x) => x[1]))];
    expect(hrefs.sort()).toEqual(['/play', '/play/karate-vs', '/play/onevone']);
    for (const href of hrefs) expect(() => readFileSync(join(ROOT, 'app', ...href.split('/').filter(Boolean), 'page.tsx'), 'utf8'), href).not.toThrow();
  });
});

describe('switches off', () => {
  const spy = () => {
    const calls = { get: 0, set: 0 };
    const store: RepStorage = { getItem: () => { calls.get++; return null; }, setItem: () => { calls.set++; } };
    return { store, calls };
  };
  const run = { score: 11, opponentScore: 9, won: true, duration: 200 };
  const recap = { sessionId: 'abc' };
  it('the card and the end card piece draw nothing and never touch the store', () => {
    const { store, calls } = spy();
    expect(html(h(ReputationCard, { store }))).toBe('');
    expect(html(h(ReputationRunFeed, { mode: 'hoops1v1', run, live: null, recap, store }))).toBe('');
    expect(calls).toEqual({ get: 0, set: 0 });
  });
  it('the card switch alone is not enough (it needs rep.reputation), and the first paint is empty with it on (read after mount)', () => {
    const { store, calls } = spy();
    switchesOn('rep.card');
    expect(html(h(ReputationCard, { store }))).toBe('');
    switchesOn('rep.reputation', 'rep.card');
    expect(html(h(ReputationCard, { store }))).toBe('');   // server render and first paint: nothing, so no hydration mismatch
    expect(calls).toEqual({ get: 0, set: 0 });
  });
  it('the mounts are behind their switches in the source', () => {
    const shell = readFileSync(join(ROOT, 'components', 'games', 'game-shell.tsx'), 'utf8');
    expect(shell).toContain('{reputationOn() && !arenaRefused && <ReputationRunFeed ');
    expect(shell.match(/<ReputationRunFeed /g)?.length).toBe(1);
    const card = readFileSync(join(__dirname, 'reputation-card.tsx'), 'utf8');
    expect(card).toContain('if (!on || !view) return null;');
    expect(readFileSync(join(ROOT, 'app', 'train', 'page.tsx'), 'utf8')).toContain('<ReputationCard />');
    expect(readFileSync(join(ROOT, 'app', 'play', 'city', 'lifeTwo.tsx'), 'utf8')).toContain('recordCityErrand(place.id, place.district); onOpen(o.href);');
  });
});

describe('the end card piece', () => {
  it('reads a run as accepted only when the server answered, paid it and gave it an id', () => {
    const run = { score: 11, opponentScore: 9, won: true, duration: 200 };
    expect(runForReputation('hoops1v1', run, null, null).accepted).toBe(false);
    expect(runForReputation('hoops1v1', run, null, { sessionId: 'a', noPlay: true }).accepted).toBe(false);
    expect(runForReputation('hoops1v1', run, null, { sessionId: 'a', unpaid: 'CAP' }).accepted).toBe(false);
    expect(runForReputation('hoops1v1', run, null, { sessionId: '' }).accepted).toBe(false);
    const ok = runForReputation('hoops1v1', run, null, { sessionId: 'a' }, true);
    expect(ok).toMatchObject({ accepted: true, sessionId: 'a', won: true, score: 11, opponentScore: 9, versusPlayer: true });
    const q = ok.quality;
    expect(q === null || (typeof q === 'number' && q >= 0 && q <= 1)).toBe(true);
  });
  it('draws the step-up line and the rival with the rematch link; nothing to say draws nothing', () => {
    const place = { id: 'com.courts', name: 'The Commons Courts', district: 'commons', modes: [] };
    const quiet: RunOutcome = { place, gained: 2, tier: 0, stepUp: null, rival: null };
    expect(html(h(ReputationRunNote, { outcome: quiet }))).toBe('');
    const loud: RunOutcome = {
      place, gained: 4, tier: 2, stepUp: REP_COPY.stepUp(place.name, 'Regular'),
      rival: { id: 'ace', name: 'Ace', line: 'That was close. I want that one back.', heat: 3, rematch: { label: REP_COPY.rematch(place.name), href: '/play/onevone' } },
    };
    const m = html(h(ReputationRunNote, { outcome: loud }));
    expect(m).toContain('The Commons Courts: you are Regular now.');
    expect(m).toContain('data-rep-rival="ace"'); expect(m).toContain('That was close. I want that one back.');
    expect(m).toContain('href="/play/onevone"'); expect(m).toContain('Rematch at The Commons Courts');
    const settled: RunOutcome = { ...loud, stepUp: null, rival: { ...loud.rival!, rematch: null } };
    expect(html(h(ReputationRunNote, { outcome: settled }))).not.toContain('href=');
  });
  it('the store key is this lane own key', () => { expect(REP_STORE_KEY).toBe('fel.reputation.v1'); });
});
