// lane/br-online: what the page says before, during and after an online battle royale, as plain data (app/play/adventure-br/online.tsx draws
// it). Pure: it only reads the link, so every line a player can meet is in one place and in a test.
import { BR_DEAD, brLinkLine, type BrLink, type BrLinkState } from './attach';
import { BR_PEOPLE, personId } from './online';

export interface LobbyRow { seat: number; name: string; you: boolean; status: 'READY' | 'LOADING' | 'AWAY' | 'BOT' }
export interface BrView {
  state: BrLinkState;
  /** The attempt is over: only the message and the ways out are drawn. */
  dead: boolean;
  /** Waiting for the match to start. */
  lobby: boolean;
  /** One line, or ''. */
  line: string;
  rows: LobbyRow[];
  people: number;
  bots: number;
  /** This page made the room and could start now. */
  canStart: boolean;
}

/** The running page silent this long: say so (the next page takes it over at 3 s). [new number] */
export const SAY_SILENT_MS = 1500;
/** A hand-over is told for this long. [new number] */
export const HANDOVER_SAY_MS = 4000;

export function brView(l: BrLink, handedOverMsAgo = Infinity): BrView {
  const o = l.online, state = l.state(), here = o.people(), fighters = o.match.fighters.length;
  const rows: LobbyRow[] = Array.from({ length: BR_PEOPLE }, (_, seat) => {
    const p = here.find((q) => q.seat === seat);
    return { seat, name: p ? o.nameOf(personId(seat)) ?? `PLAYER ${seat + 1}` : '', you: seat === o.seat, status: !p ? 'BOT' : p.hidden ? 'AWAY' : p.ready ? 'READY' : 'LOADING' };
  });
  const lobby = o.phase === 'gather', loading = rows.filter((r) => r.status === 'LOADING' || r.status === 'AWAY'), first = rows.find((r) => r.seat === 0);
  let line = brLinkLine(state);
  if (!line && lobby) {
    const s = o.startsInMs();
    if (!o.ready) line = 'Loading the island…';
    else if (loading.length) line = `Waiting for ${loading.map((r) => r.name).join(', ')}${s !== null ? `. It starts without them in ${Math.ceil(s / 1000)} s` : ''}.`;
    else if (here.length < 2 && s !== null) line = `Waiting for the others. It starts with bots in ${Math.ceil(s / 1000)} s.`;
    else line = 'Starting…';
    if (o.seat !== 0 && loading.length && first?.status === 'READY') line += ` ${first.name} can start it now.`;
  } else if (!line && o.phase === 'play') {
    const runner = o.runner ? o.peers.get(o.runner) : null;
    if (o.silentMs() > SAY_SILENT_MS) line = 'Waiting for the match…';
    else if (handedOverMsAgo < HANDOVER_SAY_MS) line = o.running ? 'The match runs on your page now.' : `The match runs on ${runner ? o.nameOf(personId(runner.seat)) : 'another'}’s page now.`;
  }
  return { state, dead: BR_DEAD.has(state), lobby, line, rows, people: here.length, bots: fighters - here.length, canStart: lobby && o.seat === 0 && o.ready && state === 'open' };
}

export interface EndRow { place: number; name: string; you: boolean; kos: number }
/** The end, for everyone alike: who won, and how the people did. Somebody who left is still named (a bot finished for them). */
export function brEnding(l: BrLink): { winner: string; rows: EndRow[] } {
  const m = l.online.match, here = new Set(l.online.people().map((p) => p.seat)), seats = new Set([...here, ...l.online.played.keys()]);
  const nameOf = (id: string): string => {
    const seat = m.fighter(id)?.seat ?? 0;
    if (l.online.played.has(seat) && !here.has(seat)) return `${l.online.played.get(seat)} (LEFT)`;
    return l.online.nameOf(id) ?? `BOT ${seat + 1}`;
  };
  const rows = m.fighters.filter((f) => f.human && f.place !== null && seats.has(f.seat)).map((f) => ({ place: f.place!, name: nameOf(f.id), you: f.id === l.online.me, kos: f.kos }));
  const won = m.fighters.filter((f) => f.place === 1).map((f) => (f.human && !seats.has(f.seat) ? `PLAYER ${f.seat + 1}` : nameOf(f.id)));
  return { winner: won.join(' & '), rows: rows.sort((a, b) => a.place - b.place) };
}
