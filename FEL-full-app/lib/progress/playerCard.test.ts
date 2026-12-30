// quality pass 5, item #51: the player card carries the current builder look, no personal field can reach it, and it is shared
// only after the opt-in (and never from an account that is not a verified adult).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  PERSONAL_KEYS, PLAYER_CARD_FIELDS, PLAYER_CARD_OPT_IN_KEY, buildPlayerCard, canSharePlayerCard, playerCardShareText, readShareOptIn,
  sharePlayerCard, writeShareOptIn, type CardStorage, type PlayerCardInput,
} from './playerCard';
import { PROGRESS_PLAYER_CARD, playerCardOn } from './switches';

const mem = (init: Record<string, string> = {}): CardStorage => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };

/** A full device look and build, with every personal thing a careless caller could pass along. */
const SECRET = ['MARISOL', 'Okafor', 'Fresno', 'California', 'Lincoln High', '2011', 'kid@example.com', 'https://img.example/face.jpg', 'usr_123', 'my-slug', 'REF99'];
const input = (): PlayerCardInput => ({
  build: { position: 'wing', heightIn: 76, ratings: { speed: 70, handle: 66, shooting: 81, finishing: 72, defense: 60 }, displayName: 'MARISOL', city: 'Fresno', age: 15, dobYear: 2011 } as never,
  look: {
    face: { skinTone: '#8d5524', hairColor: '#0B0B0B', hairStyle: 'Fade', faceShape: 'Oval', photo: 'https://img.example/face.jpg', name: 'MARISOL' },
    equipped: { headwear: 'band_flow', tops: 'top_bonds', shorts: 'shorts_court', shoes: 'shoes_evo', accessory: null },
    jersey: { number: 23, name: 'MARISOL' },
    plate: 'MARISOL', location: 'Fresno', school: 'Lincoln High', email: 'kid@example.com', userId: 'usr_123', slug: 'my-slug', refCode: 'REF99', state: 'California', lastName: 'Okafor',
  } as never,
  bests: { hoops1v1: 11, threePoint: 22, soccer: 9, name: 'MARISOL' },
  grades: { hoops1v1: { letter: 'B+' }, hoops3v3: { letter: 'Z' }, dunkContest: null },
});

const keysOf = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.add(k); keysOf(x, out); }
  return out;
};

describe('the card renders the current builder look', () => {
  it('the build label, the swatches, what is worn, the number and the results come from what the device holds', () => {
    const card = buildPlayerCard(input());
    expect(card).toEqual({
      v: 1,
      buildLabel: 'Wing · Shooting build',
      playingHeight: `6'4"`,
      look: {
        skinTone: '#8D5524', hairColor: '#0B0B0B', hairStyle: 'Fade', jerseyNumber: 23,
        worn: [
          { slot: 'headwear', name: 'Flow Headband', accent: '#00FF9D' },
          { slot: 'tops', name: 'Bonds Signature Jersey', accent: '#FFD700' },
          { slot: 'shorts', name: 'Court Shorts', accent: '#00E5FF' },
          { slot: 'shoes', name: 'Evolution Low-Tops', accent: '#00E5FF' },   // the display label, as the closet shows it
        ],
      },
      bests: [{ mode: 'hoops1v1', label: '1v1', score: 11 }, { mode: 'threePoint', label: '3-point contest', score: 22 }],
      grades: [{ mode: 'hoops1v1', label: '1v1', letter: 'B+' }],
    });
  });
  it('a changed look changes the card (it is read each time, never cached)', () => {
    const next = input();
    (next.look!.equipped as Record<string, string | null>).tops = 'top_lab';
    (next.build as { position: string }).position = 'big';
    (next.build as { ratings: Record<string, number> }).ratings.defense = 95;
    const card = buildPlayerCard(next);
    expect(card.buildLabel).toBe('Big · Defense build');
    expect(card.look.worn.find((w) => w.slot === 'tops')!.name).toBe('Lab Compression Tee');
  });
  it('nothing yet: an empty card, not a broken one', () => {
    expect(buildPlayerCard({})).toEqual({ v: 1, buildLabel: null, playingHeight: null, look: { skinTone: null, hairColor: null, hairStyle: null, jerseyNumber: null, worn: [] }, bests: [], grades: [] });
    expect(buildPlayerCard({ build: null, look: null, bests: null, grades: null }).buildLabel).toBeNull();
  });
});

describe('no personal details', () => {
  it('every key on the card is on the fixed list, and no personal key is', () => {
    const keys = keysOf(buildPlayerCard(input()));
    for (const k of keys) expect(PLAYER_CARD_FIELDS, k).toContain(k);
    for (const k of PERSONAL_KEYS) { expect(keys.has(k), k).toBe(false); expect(PLAYER_CARD_FIELDS, k).not.toContain(k); }
    for (const k of ['name', 'location', 'age']) expect(Object.keys(buildPlayerCard(input())), k).not.toContain(k);   // the plan's three
  });
  it('no name, location, age or other personal value passed in comes out, on the card or in the shared words', () => {
    const card = buildPlayerCard(input());
    const all = `${JSON.stringify(card)}\n${playerCardShareText(card)}`;
    for (const s of SECRET) expect(all, s).not.toContain(s);
    expect(all).not.toMatch(/\b15\b/);   // the age passed in
  });
  it('free text can never ride in: an unknown hair style, a typed colour, a made-up item, a typed position are all dropped', () => {
    const card = buildPlayerCard({
      build: { position: 'Marisol from Fresno', heightIn: 76, ratings: { speed: 99 } },
      look: { face: { skinTone: 'Marisol', hairColor: 'javascript:alert(1)', hairStyle: 'Marisol, 15, Fresno' }, equipped: { tops: 'Marisol', shoes: 'top_lab' }, jersey: { number: 1500, name: 'MARISOL' } },
      bests: { hoops1v1: 'Marisol' }, grades: { hoops1v1: { letter: 'Marisol' } },
    });
    expect(JSON.stringify(card)).not.toMatch(/Marisol|Fresno|alert/i);
    expect(card.look.worn).toEqual([]);   // a top in the shoes slot is not worn there
    expect(card.look.jerseyNumber).toBeNull();
    expect(card.buildLabel).toBeNull();
  });
  it('the shared words are the build, what is worn and the results: no height, no link, no plate', () => {
    const text = playerCardShareText(buildPlayerCard(input()));
    expect(text).toBe([
      'My FEL player card',
      'Wing · Shooting build',
      'Wearing: Flow Headband, Bonds Signature Jersey, Court Shorts, Evolution Low-Tops',
      'Best: 1v1 11 · 3-point contest 22',
      'Grades: 1v1 B+',
    ].join('\n'));
    expect(text).not.toMatch(/6'4|http|www\.|\?ref=|@/);
  });
  it('the card code reads no account, uploads nothing and never reads the name plate', () => {
    const lib = readFileSync('lib/progress/playerCard.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(lib).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|prisma|session\.user|\.plate|jersey\.name|\.displayName|\.dobYear/);   // (PERSONAL_KEYS names them, as words to refuse)
    const ui = readFileSync('components/progress/player-card.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(ui.match(/fetch\(/g)?.length).toBe(1);                       // the one read: the player's own hoops build
    expect(ui).toContain("fetch('/api/v1/creator/hoops', { credentials: 'same-origin' })");
    expect(ui).not.toMatch(/method:\s*'(POST|PUT|PATCH|DELETE)'|displayName|session|\.plate|jersey\.name/);
  });
});

describe('private by default, shared only after opt-in', () => {
  it('the opt-in is off until this device stores an explicit yes; unticking closes it', () => {
    const st = mem();
    expect(readShareOptIn(st)).toBe(false);
    expect(readShareOptIn(null)).toBe(false);
    expect(readShareOptIn(mem({ [PLAYER_CARD_OPT_IN_KEY]: 'true' }))).toBe(false);   // only the exact value counts
    expect(readShareOptIn({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toBe(false);
    writeShareOptIn(true, st); expect(readShareOptIn(st)).toBe(true);
    writeShareOptIn(false, st); expect(readShareOptIn(st)).toBe(false);
    expect(() => writeShareOptIn(true, { getItem: () => null, setItem: () => { throw new Error('blocked'); } })).not.toThrow();
  });
  it('the gate: a verified adult AND the opt-in, nothing less', () => {
    expect(canSharePlayerCard({ adult: true, optIn: true })).toBe(true);
    for (const g of [{ adult: true, optIn: false }, { adult: false, optIn: true }, { adult: false, optIn: false }, { adult: null, optIn: true }, { adult: undefined, optIn: true }, { adult: 'true', optIn: true }, { adult: 1, optIn: true }, { adult: true, optIn: 'yes' }, { adult: true, optIn: undefined }]) {
      expect(canSharePlayerCard(g), JSON.stringify(g)).toBe(false);
    }
  });
  it('no share without opt-in: the share sheet and the clipboard are never called', async () => {
    const card = buildPlayerCard(input());
    const send = vi.fn(async () => {}), copy = vi.fn(async () => {});
    expect(await sharePlayerCard(card, { adult: true, optIn: false }, { send, copy })).toBe('blocked');
    expect(await sharePlayerCard(card, { adult: false, optIn: true }, { send, copy })).toBe('blocked');    // a teen who ticked a box somewhere
    expect(await sharePlayerCard(card, { adult: null, optIn: true }, { send, copy })).toBe('blocked');     // an unknown age
    expect(send).not.toHaveBeenCalled(); expect(copy).not.toHaveBeenCalled();
  });
  it('after opt-in an adult shares exactly the card words; with no share sheet it copies them; a closed sheet is not an error', async () => {
    const card = buildPlayerCard(input());
    const send = vi.fn(async (_d: { title: string; text: string }) => {}), copy = vi.fn(async (_t: string) => {});
    expect(await sharePlayerCard(card, { adult: true, optIn: true }, { send, copy })).toBe('shared');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toEqual({ title: 'My FEL player card', text: playerCardShareText(card) });
    expect(copy).not.toHaveBeenCalled();
    expect(await sharePlayerCard(card, { adult: true, optIn: true }, { send: null, copy })).toBe('copied');
    expect(copy).toHaveBeenCalledWith(playerCardShareText(card));
    expect(await sharePlayerCard(card, { adult: true, optIn: true }, { send: async () => { throw new Error('AbortError'); } })).toBe('failed');
    expect(await sharePlayerCard(card, { adult: true, optIn: true }, {})).toBe('failed');
  });
  it('the page gives the card the server\'s verified-adult answer, and reads no age while the switch is off', () => {
    const page = readFileSync('app/creator/hoops/page.tsx', 'utf8');
    expect(page).toContain("const adult = cardOn && userId ? verifiedAdult(await readDobYear(prisma, userId, 'player_card_page')) : false;");
    expect(page).toContain('{cardOn && <PlayerCard adult={adult} />}');
    const ui = readFileSync('components/progress/player-card.tsx', 'utf8');
    expect(ui).toContain('disabled={!canSharePlayerCard(gate)}');
    expect(ui).toContain('sharePlayerCard(card, gate, {');
    expect(ui).toMatch(/\{adult \? \(/);   // the opt-in and the button exist only for an adult
  });
  it('ships on (owner, 2026-12-30: turn those switches on)', () => {
    expect(PROGRESS_PLAYER_CARD).toBe(1);
    expect(playerCardOn()).toBe(true);
  });
});
