// lane/made-mp (WORLD-LOCATIONS-SPEC §4e Stage A): A PLAYER-MADE GAME IN THE PARTY ROOM — the shelf and the seats.
//
// The room's shelf gains a row per APPROVED made game (lib/nexus-studio/madeGames.ts; empty today) when `made.partyRow` is on (0: the
// shelf is PARTY_MODES itself, the same array). When such a row starts, the TV runs the game's host match on its own screen
// (components/nexus-studio/made-room-game.tsx, the test pad with every seat a pad) and each seated phone or pad drives ITS seat
// through modeBridge.ts toMadeSeat / felToMadeSeat into the pad state kept here. No new server, no netd, no deploy change: it is the
// room's own Controller Link. Practice only: the room never posts a session for any game, and a made game pays nothing.

import { feel } from '@/lib/feel-panel/feel';
import { approvedMadeGames, type ServedMadeGame } from '@/lib/nexus-studio/madeGames';
import { PLAYER_LIMITS } from '@/lib/nexus-studio/modeDef';
import { newMadeSeatPad, type MadeSeatPad } from '@/lib/controller-link/modeBridge';
import { partyShelf, type PartyMode } from './catalog';

/** made.partyRow: 1 = approved made games on the party room's shelf. Ships 0 (nothing is approved, and /studio is held). */
export const MADE_PARTY_ROW = 0;
export const madePartyRowOn = (): boolean => feel('made.partyRow', MADE_PARTY_ROW) >= 0.5;

/** The room's shelf now (read once when the room opens). */
export function roomShelf(on: boolean = madePartyRowOn(), approved: readonly ServedMadeGame[] = on ? approvedMadeGames() : []): readonly PartyMode[] {
  return partyShelf(on, approved.map((g) => ({ token: g.token, ver: g.ver, title: g.title, maker: g.maker, def: g.def })));
}

export interface MadeRoomGame { game: ServedMadeGame; seats: number; labels: string[] }

/** The made game the room is playing, and each seat's pad (read by the board every frame). */
class MadeRoomStore {
  private cur: MadeRoomGame | null = null;
  private pads = new Map<number, MadeSeatPad>();
  /** A made row started with `seats` players (capped at the room's four pads). */
  begin(row: PartyMode, seats: number, labels: string[]): MadeRoomGame | null {
    const game = row.made ? approvedMadeGames().find((g) => g.def.id === row.made!.def && g.ver === row.made!.ver) ?? null : null;
    this.pads.clear();
    this.cur = game ? { game, seats: Math.max(1, Math.min(PLAYER_LIMITS.sameRoom, seats)), labels } : null;
    return this.cur;
  }
  /** For a test or a probe: play this served game. */
  beginWith(game: ServedMadeGame, seats: number, labels: string[]): void { this.pads.clear(); this.cur = { game, seats, labels }; }
  current(): MadeRoomGame | null { return this.cur; }
  pad(seat: number): MadeSeatPad {
    let p = this.pads.get(seat);
    if (!p) { p = newMadeSeatPad(); this.pads.set(seat, p); }
    return p;
  }
  end(): void { this.cur = null; this.pads.clear(); }
}
export const madeRoom = new MadeRoomStore();
