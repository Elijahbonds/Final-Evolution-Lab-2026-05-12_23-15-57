// lane/made-mp (WORLD-LOCATIONS-SPEC §4e Stage A): a made game in the party room — the shelf, the layout, the pads as seats; and the
// approved list it reads (empty today, every entry checked).
import { describe, expect, it } from 'vitest';
import { PARTY_MODES, madePartyRow, partyShelf, playersBadge, styleLine } from './catalog';
import { partyControllerConfig } from './controls';
import { MADE_PARTY_ROW, madeRoom, roomShelf } from './madeRoom';
import { PARTY_CAPACITY } from './seats';
import { felToMadeSeat, newMadeSeatPad, takeSeat, toMadeSeat } from '@/lib/controller-link/modeBridge';
import { MODE_CONTROLLERS } from '@/lib/controller-link/schemas/registry';
import { APPROVED_MADE_GAMES, approvedMadeByToken, approvedMadeGames, readApproved, type ApprovedMadeGame } from '@/lib/nexus-studio/madeGames';
import { newModeDef, sanitizeModeDef } from '@/lib/nexus-studio/modeDef';
import { AIM_SPEED, createTestPad } from '@/lib/nexus-studio/testPad';

const TOKEN = 'A'.repeat(32);
const def = sanitizeModeDef({
  ...newModeDef('Party Pops', undefined, 'mode_pp1'),
  targets: [{ id: 'a', kind: 'still', at: [-2, 1.2], size: 0.6, points: 10 }, { id: 'b', kind: 'still', at: [2, 1.2], size: 0.6, points: 10 }],
  params: { round: { shots: 3 }, winLine: 0 }, players: { min: 1, max: 6 },
})!;
const entry: ApprovedMadeGame = { token: TOKEN, ver: 2, title: 'Party Pops', maker: 'Ana', def };

describe('the approved list (nothing is approved yet; every entry is checked as at review)', () => {
  it('is empty, so nothing is listed and no link opens a made game', () => {
    expect(APPROVED_MADE_GAMES).toEqual([]);
    expect(approvedMadeGames()).toEqual([]);
    expect(approvedMadeByToken(TOKEN)).toBeNull();
  });
  it('a good entry serves, sanitised; a bad token, a bad version, a word that is not allowed, nothing to do: never served', () => {
    expect(approvedMadeByToken(TOKEN, [entry])!.def.id).toBe('mode_pp1');
    expect(readApproved({ ...entry, token: 'short' }).ok).toBe(false);
    expect(readApproved({ ...entry, ver: 0 }).ok).toBe(false);
    expect(readApproved({ ...entry, title: 'shit pops' }).ok).toBe(false);
    expect(readApproved({ ...entry, def: { ...def, name: 'fuck' } }).ok).toBe(false);
    expect(readApproved({ ...entry, def: { ...def, targets: [] } }).ok).toBe(false);
    expect(readApproved({ ...entry, def: 'nope' }).ok).toBe(false);
  });
});

describe('the shelf: off = PARTY_MODES itself; on = a row per approved made game', () => {
  it('ships off, and off is the same array', () => {
    expect(MADE_PARTY_ROW).toBe(0);
    expect(roomShelf()).toBe(PARTY_MODES);
    expect(partyShelf(false, [entry])).toBe(PARTY_MODES);
    expect(partyShelf(true, [])).toBe(PARTY_MODES);
  });
  it('a made row: same time, its seats capped at the room\'s four pads, its page the share link, practice said', () => {
    const shelf = roomShelf(true, [approvedMadeByToken(TOKEN, [entry])!]);
    expect(shelf.slice(0, PARTY_MODES.length)).toEqual([...PARTY_MODES]);
    const row = shelf[shelf.length - 1];
    expect(row).toMatchObject({ id: 'made:mode_pp1', style: 'buzz', minPlayers: 1, maxPlayers: 4, href: `/play/shared/${TOKEN}`, made: { def: 'mode_pp1', ver: 2, token: TOKEN, maker: 'Ana' } });
    expect(playersBadge(row)).toBe('1–4 PLAYERS');
    expect(styleLine(row)).toBe('SAME TIME');
    expect(row.blurb).toMatch(/Practice/);
    expect(madePartyRow({ ...entry, def: { id: 'x', players: { min: 2, max: 2 } } }).maxPlayers).toBe(2);
  });
  it('a made row\'s phones get the made-game layout (aim + SHOOT), the room\'s capacity, not the answer buttons', () => {
    const row = madePartyRow(entry as never);
    const cfg = partyControllerConfig(row);
    expect(cfg.modeId).toBe(row.id);
    expect(cfg.maxPlayers).toBe(PARTY_CAPACITY);
    expect(cfg.schemas).toEqual(MODE_CONTROLLERS.made_game.schemas);
    // the shipped rows are unchanged
    for (const m of PARTY_MODES) expect(partyControllerConfig(m).modeId).toBe(m.id);
  });
});

describe('pads → seats (modeBridge toMadeSeat / felToMadeSeat), and the room\'s board', () => {
  it('the d-pad moves the reticle (held directions make a diagonal), the stick sets it, SHOOT counts presses; a release is nothing', () => {
    const pad = newMadeSeatPad();
    const send = toMadeSeat(pad, AIM_SPEED);
    send({ a: 'move', p: { dir: 'up', pressed: true }, t: 0 });
    send({ a: 'move', p: { dir: 'right', pressed: true }, t: 0 });
    expect(pad.vel).toEqual([AIM_SPEED, AIM_SPEED]);
    send({ a: 'move', p: { dir: 'up', pressed: false }, t: 0 });
    expect(pad.vel).toEqual([AIM_SPEED, 0]);
    send({ a: 'move', p: { x: -0.5, y: 2 }, t: 0 });
    expect(pad.vel).toEqual([-0.5 * AIM_SPEED, AIM_SPEED]);
    send({ a: 'shoot', t: 0 }); send({ a: 'shoot:down', t: 0 }); send({ a: 'shoot:up', t: 0 }); send({ a: 'B', t: 0 });
    expect(takeSeat(pad).presses).toBe(2);
    expect(pad.presses).toBe(0);
  });
  it('a gamepad\'s stick and A drive the same seat state', () => {
    const pad = newMadeSeatPad();
    const send = felToMadeSeat(pad, AIM_SPEED);
    send({ t: 'stick', side: 'L', x: 1, y: 0 });
    send({ t: 'button', btn: 'A', pressed: true }); send({ t: 'button', btn: 'A', pressed: false });
    expect(takeSeat(pad)).toEqual({ vel: [AIM_SPEED, 0], presses: 1 });
  });
  it('the room plays a made game with every seat a pad, no bots, to its end', () => {
    const served = approvedMadeByToken(TOKEN, [entry])!;
    madeRoom.beginWith(served, 3, ['ANA', 'BO', 'CY']);
    expect(madeRoom.current()!.seats).toBe(3);
    const run = createTestPad(served.def, 1, { pads: 3, seats: 3, bots: false });
    expect(run.seats).toEqual(['maker', 'local2', 'pad']);
    let i = 0;
    while (!run.done && i++ < 20000) {
      for (let s = 0; s < 3; s++) if (i % (30 + s * 7) === 0) toMadeSeat(madeRoom.pad(s), AIM_SPEED)({ a: 'shoot', t: 0 });
      run.step(1 / 60, new Map([0, 1, 2].map((s) => [s, takeSeat(madeRoom.pad(s))])));
    }
    const r = run.result()!;
    expect(r.reason).toBe('shots');
    for (const st of r.standings) expect(st.shots).toBe(3);
    madeRoom.end();
    expect(madeRoom.current()).toBeNull();
  });
});
