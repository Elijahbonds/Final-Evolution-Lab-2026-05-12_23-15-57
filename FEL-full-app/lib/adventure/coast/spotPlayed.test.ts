// OPEN-WORLD PASS, phase 8 (lane/open-world-2): a sports spot's game counts as played only from its end screen. Phase D counted
// any arrival at /play/coast?spot=<id>: typing that address finished the beach net's quest without a match.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import {
  COAST_PLAYED_KEY, COAST_PLAYED_PROOF, COAST_RETURN_KEY, PLAYED_TTL_MS, arrivalPlayed, coastReturnHref, consumeCoastReturnHref, launchHref, spotFromSearch,
  storeWorks, writePlayed, writeReturn, type StoreLike,
} from './spotReturn';
import { SPORT_SPOTS, sportSpotById } from './zoneTown';
import { playedFlag, questFlag, readPlayed, withPlayed, withQuestTaken, withQuestsChecked } from './zoneQuests';

const mem = (): StoreLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
};
const net = sportSpotById('volley.net')!;
const T0 = 1_800_000_000_000;

/** The mode's rule on arrival (CoastZoneMode load): mark the spot played when the proof is off, or the arrival has its ticket. */
const arrive = (save: ReturnType<typeof emptyAdventureSave>, search: string, now: number, store: StoreLike | null, proof = true) => {
  const back = spotFromSearch(search);
  if (!back || (proof && !arrivalPlayed(back, now, store))) return save;
  return withPlayed(save, back, (id) => !!sportSpotById(id)) ?? save;
};

describe('coast.playedProof', () => {
  it('ships ON', () => { expect(COAST_PLAYED_PROOF).toBe(1); });

  it('the mode asks for the ticket before it marks a spot played, under the knob', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../babylon/modes/CoastZoneMode.ts'), 'utf8');
    expect(src).toMatch(/if \(back && \(feel\('coast\.playedProof', COAST_PLAYED_PROOF\) < 0\.5 \|\| arrivalPlayed\(back, Date\.now\(\)\)\)\) log\.update\(\(sv\) => withPlayed\(/);
    expect(src.match(/withPlayed\(/g)!.length).toBe(1);   // the only place a spot is marked played
  });
});

describe('the hole: a typed address', () => {
  it('REGRESSION: /play/coast?spot=volley.net with no game played does not finish the beach net\'s quest', () => {
    const store = mem();
    let save = withQuestTaken(emptyAdventureSave(0), 'q.net')!;
    save = arrive(save, '?spot=volley.net', T0, store);
    expect(save.story.flags[playedFlag('volley.net')]).toBeUndefined();
    expect(withQuestsChecked(save)).toBeNull();
    expect(save.story.flags[questFlag('q.net')]).toBe(1);
  });

  it('CONTROL: with the proof off (phase D\'s rule) the same typed address does finish it', () => {
    let save = withQuestTaken(emptyAdventureSave(0), 'q.net')!;
    save = arrive(save, '?spot=volley.net', T0, mem(), false);
    expect(save.story.flags[playedFlag('volley.net')]).toBe(1);
    expect(withQuestsChecked(save)!.finished.map((q) => q.id)).toEqual(['q.net']);
  });
});

describe('the real round trip', () => {
  it('the spot, the game, its end screen, back to the coast: the quest is done', () => {
    const store = mem();
    let save = withQuestTaken(emptyAdventureSave(0), 'q.net')!;
    // the spot's Play button
    writeReturn(net, T0, store);
    const game = new URL(launchHref(net), 'https://x.test');
    expect(game.pathname).toBe(net.route);
    // ... the match is played; five minutes on, its end screen asks for the way back
    const href = consumeCoastReturnHref(game.pathname, game.search, T0 + 5 * 60_000, store);
    expect(href).toBe('/play/coast?spot=volley.net');
    expect(store.data.has(COAST_RETURN_KEY)).toBe(false);
    expect(JSON.parse(store.data.get(COAST_PLAYED_KEY)!)).toEqual({ spot: 'volley.net', at: T0 + 5 * 60_000 });
    // the coast loads
    save = arrive(save, new URL(href!, 'https://x.test').search, T0 + 5 * 60_000 + 4000, store);
    expect(save.story.flags[playedFlag('volley.net')]).toBe(1);
    expect(withQuestsChecked(save)!.finished.map((q) => q.id)).toEqual(['q.net']);
    expect(readPlayed(save, SPORT_SPOTS.map((s) => s.id))).toEqual(['volley.net']);
  });

  it('the page dropped the query: the end screen still finds the spot from the mark, and still leaves the ticket', () => {
    const store = mem();
    writeReturn(net, T0, store);
    expect(consumeCoastReturnHref(net.route, '', T0 + 60_000, store)).toBe('/play/coast?spot=volley.net');
    expect(arrivalPlayed('volley.net', T0 + 61_000, store)).toBe(true);
  });

  it('the zone can load twice for one arrival (a double mount): the ticket is not used up by reading it', () => {
    const store = mem();
    writePlayed('volley.net', T0, store);
    expect(arrivalPlayed('volley.net', T0 + 1000, store)).toBe(true);
    expect(arrivalPlayed('volley.net', T0 + 1200, store)).toBe(true);
  });

  it('looking at the way back without ending the game (coastReturnHref) leaves no ticket', () => {
    const store = mem();
    writeReturn(net, T0, store);
    expect(coastReturnHref(net.route, '?from=coast&spot=volley.net', T0 + 1000, store)).toBe('/play/coast?spot=volley.net');
    expect(store.data.has(COAST_PLAYED_KEY)).toBe(false);
    expect(arrivalPlayed('volley.net', T0 + 2000, store)).toBe(false);
  });
});

describe('a ticket is for one spot, for a short while', () => {
  it('another spot\'s ticket does not count; an old one does not; one from the future does not', () => {
    const store = mem();
    writePlayed('surf.break', T0, store);
    expect(arrivalPlayed('volley.net', T0 + 1000, store)).toBe(false);
    expect(arrivalPlayed('surf.break', T0 + 1000, store)).toBe(true);
    expect(arrivalPlayed('surf.break', T0 + PLAYED_TTL_MS + 1, store)).toBe(false);
    expect(arrivalPlayed('surf.break', T0 - 1, store)).toBe(false);
  });

  it('setting out for the next game spends the last game\'s ticket', () => {
    const store = mem();
    writePlayed('volley.net', T0, store);
    writeReturn(net, T0 + 60_000, store);
    expect(arrivalPlayed('volley.net', T0 + 61_000, store)).toBe(false);   // back by the browser's Back, mid-match: not played
  });

  it('a ticket is only ever written for a real sports spot, and rubbish in the store reads as no ticket', () => {
    const store = mem();
    writePlayed('npc.kid', T0, store);
    expect(store.data.has(COAST_PLAYED_KEY)).toBe(false);
    for (const bad of ['', '{', 'null', '{"spot":"volley.net"}', '{"spot":7,"at":1}']) { store.data.set(COAST_PLAYED_KEY, bad); expect(arrivalPlayed('volley.net', T0, store)).toBe(false); }
    expect(arrivalPlayed('not.a.spot', T0, store)).toBe(false);
  });
});

describe('a browser that cannot keep a ticket', () => {
  it('no storage, or storage that throws or drops writes: the arrival counts, as shipped (nobody is locked out of the quest)', () => {
    const throws: StoreLike = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
    const drops: StoreLike = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };
    for (const store of [null, throws, drops]) {
      expect(storeWorks(store)).toBe(false);
      expect(arrivalPlayed('volley.net', T0, store)).toBe(true);
      expect(() => writePlayed('volley.net', T0, store)).not.toThrow();
      expect(() => writeReturn(net, T0, store)).not.toThrow();
    }
    const good = mem();
    expect(storeWorks(good)).toBe(true);
    expect(good.data.size).toBe(0);   // the probe cleans up after itself
  });
});

describe('the page\'s "played here"', () => {
  it('lists the spots a save has marked, in the spots\' order, and nothing else', () => {
    let save = emptyAdventureSave(0);
    const ids = SPORT_SPOTS.map((s) => s.id);
    expect(readPlayed(save, ids)).toEqual([]);
    save = withPlayed(save, 'kart.start', (id) => !!sportSpotById(id))!;
    save = withPlayed(save, 'surf.break', (id) => !!sportSpotById(id))!;
    expect(readPlayed(save, ids)).toEqual(['surf.break', 'kart.start']);
  });
});
