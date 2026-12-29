'use client';

// lane/made-mp (WORLD-LOCATIONS-SPEC §4e): PLAYING A PLAYER-MADE GAME — on this screen (the test pad: you, a second player on the
// same keys / a second gamepad, bots in the other seats) or online in the party's made-game room (Stage B: `net` given, this page
// reads its netd seat). The board is made-game-board.tsx; the rules run in the host's match (modeMatch.ts) — here for a local game,
// on the host's page for an online one (lib/net/madeGame.ts: the others send Intent and draw the host's frames).
//
// SAFETY (§4e, unchanged): no chat, no free text from a player anywhere here; practice only (no session, no pay, nothing posted);
// never recorded (nothing is kept). The only text shown is the game's own (screened) and the seat labels.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioModeDef } from '@/lib/nexus-studio/modeDef';
import { modeSeats } from '@/lib/nexus-studio/modeDef';
import { viewOfMatch, type MadeView } from '@/lib/nexus-studio/madeSync';
import { P1_KEYS, P2_KEYS, createTestPad, keysToVel, stickToVel, type SeatInput, type TestPadRun } from '@/lib/nexus-studio/testPad';
import { MadeNetGame, type MadeNetStatus } from '@/lib/net/madeGame';
import { NetdTransport } from '@/lib/net/NetdTransport';
import { MadeGameBoard } from './made-game-board';
import { readPad } from '@/lib/input/profiles';

export interface MadeNetSeat { url: string; room: string; peer: string }

export interface MadeGamePlayProps {
  def: StudioModeDef;
  ver: number;
  title: string;
  maker?: string | null;
  /** online: the party's made-game room and this page's seat (null: play on this screen) */
  net?: MadeNetSeat | null;
  seed?: number;
  /** a local game: a second player on this screen, and bots in the empty seats (default on) */
  local2?: boolean;
  bots?: boolean;
  /** a probe's handle (scripts/probes/made-mp/): nothing in the app passes it */
  probe?: (api: MadeProbeApi) => void;
}

export interface MadeProbeApi {
  status(): MadeNetStatus | { role: 'local'; done: boolean };
  view(): MadeView | null;
  aim(x: number, y: number): void;
  press(): void;
  start(): boolean;
}

/** A fixed seed per page open: the round is the same for every seat (the host's). */
const SEED = 20261217;

export function MadeGamePlay({ def, ver, title, maker, net, seed = SEED, local2 = false, bots = true, probe }: MadeGamePlayProps) {
  const [view, setView] = useState<MadeView | null>(null);
  const [status, setStatus] = useState<MadeNetStatus | null>(null);
  const [p2, setP2] = useState(local2);
  const [round, setRound] = useState(0);
  const pad = useRef<TestPadRun | null>(null);
  const online = useRef<MadeNetGame | null>(null);
  const held = useRef(new Set<string>());
  const presses = useRef(new Map<number, number>());
  const pointer = useRef<[number, number] | null>(null);
  const padA = useRef<boolean[]>([false, false]);
  const multi = modeSeats(def).multiplayer;

  // the game: a local test pad, or the online seat
  useEffect(() => {
    if (net) {
      const g = new MadeNetGame({
        transport: new NetdTransport({ url: net.url, roomId: net.room, peerId: net.peer, mode: 'made' }),
        self: net.peer, defId: def.id, ver, def, seed, now: () => Date.now(),
      });
      online.current = g;
      return () => { g.close(); online.current = null; };
    }
    pad.current = createTestPad(def, seed + round, { local2: p2 && multi, bots });
    return () => { pad.current = null; };
  }, [def, ver, net, seed, p2, bots, multi, round]);

  const press = useCallback((seat = 0) => {
    if (online.current) { if (seat === 0) online.current.press(); return; }
    presses.current.set(seat, (presses.current.get(seat) ?? 0) + 1);
  }, []);
  const aim = useCallback((x: number, y: number) => {
    if (online.current) { online.current.aim(x, y); return; }
    pointer.current = [x, y];
  }, []);

  // keys: P1 arrows / WASD + Space, P2 I J K L + Enter
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      held.current.add(e.code);
      if ((P1_KEYS.press as readonly string[]).includes(e.code)) { e.preventDefault(); press(0); }
      if (e.code === P2_KEYS.press) { e.preventDefault(); press(1); }
    };
    const up = (e: KeyboardEvent) => { held.current.delete(e.code); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [press]);

  // the frame loop
  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      // gamepads: pad 1 is P1, pad 2 is P2 (the A button shoots, the left stick aims)
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      const stick: Array<[number, number]> = [[0, 0], [0, 0]];
      for (let i = 0; i < 2; i++) {
        const gp = pads[i];
        if (!gp) continue;
        const c = readPad(gp);   // the input layer's canonical pad (lib/input/profiles.ts): its own deadzone, any controller
        stick[i] = stickToVel(c.lx + (c.dpad.right ? 1 : 0) - (c.dpad.left ? 1 : 0), c.ly + (c.dpad.down ? 1 : 0) - (c.dpad.up ? 1 : 0), 0);
        const a = c.buttons.A;
        if (a && !padA.current[i]) press(i);
        padA.current[i] = a;
      }
      const g = online.current;
      if (g) {
        const kv = keysToVel(held.current, P1_KEYS);
        const v: [number, number] = [kv[0] + stick[0][0], kv[1] + stick[0][1]];
        const me = g.view()?.players?.[g.status().seat ?? -1];
        if ((v[0] || v[1]) && me) g.aim(me.aim[0] + v[0] * dt, me.aim[1] + v[1] * dt);
        g.step(dt);
        acc += dt;
        if (acc > 0.05) { acc = 0; setView(g.view()); setStatus(g.status()); }
        return;
      }
      const run = pad.current;
      if (!run) return;
      const input = new Map<number, SeatInput>();
      const k1 = keysToVel(held.current, P1_KEYS), k2 = keysToVel(held.current, P2_KEYS);
      input.set(0, { ...(pointer.current ? { at: pointer.current } : { vel: [k1[0] + stick[0][0], k1[1] + stick[0][1]] as [number, number] }), presses: presses.current.get(0) ?? 0 });
      input.set(1, { vel: [k2[0] + stick[1][0], k2[1] + stick[1][1]], presses: presses.current.get(1) ?? 0 });
      pointer.current = null;
      presses.current.clear();
      const snap = run.step(dt, input);
      acc += dt;
      if (acc > 0.033 || run.done) { acc = 0; const r = run.result(); setView(viewOfMatch(snap, def, r?.reason ?? null, r ? { winners: r.winners, winnerTeam: r.winnerTeam } : null)); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [def, press]);

  useEffect(() => {
    probe?.({
      status: () => online.current?.status() ?? { role: 'local', done: !!pad.current?.done },
      view: () => online.current?.view() ?? (pad.current ? viewOfMatch(pad.current.match.snapshot(), def, pad.current.result()?.reason ?? null, null) : null),
      aim, press: () => press(0),
      start: () => online.current?.start() ?? false,
    });
  }, [probe, aim, press, def]);

  const mine = useMemo(() => {
    if (net) return status?.seat !== null && status?.seat !== undefined ? [status.seat] : [];
    return p2 && multi ? [0, 1] : [0];
  }, [net, status, p2, multi]);

  const line = net ? onlineLine(status, def) : multi ? (p2 ? 'You (arrows + Space) and player 2 (I J K L + Enter); bots fill the other seats.' : 'You against bots in the other seats.') : 'Aim with the arrows or the pointer; Space starts the meter and lets the shot go.';

  return (
    <div className="fixed inset-0 flex flex-col bg-[#05070c] text-white" data-testid="made-game" data-role={status?.role ?? 'local'}>
      <header className="flex items-center gap-3 px-3 py-2 text-[13px]">
        <p className="min-w-0 flex-1 truncate"><b>{title}</b>{maker ? <span className="text-fel-white-60"> · made by {maker}</span> : null}</p>
        <span className="rounded bg-fel-wash-10 px-2 py-0.5 text-[12px] font-bold tracking-widest text-fel-white-70">PRACTICE</span>
      </header>
      <div className="relative min-h-0 flex-1">
        <MadeGameBoard def={def} view={view} mine={mine} onAim={aim} onPress={() => press(0)} />
      </div>
      <footer className="flex flex-wrap items-center gap-2 px-3 py-2">
        <p className="min-w-0 flex-1 basis-full text-[12px] text-fel-white-70 sm:basis-0" role="status" data-testid="made-status">{line}</p>
        {net && status?.role === 'host' && !status.started && (
          <button type="button" data-testid="made-start" className="h-11 rounded-xl bg-emerald-400 px-5 font-bold text-black disabled:opacity-40"
            disabled={status.present < modeSeats(def).min} onClick={() => online.current?.start()}>Start ({status.present}/{modeSeats(def).max})</button>
        )}
        {!net && multi && <button type="button" className="h-11 rounded-xl border border-fel-wire-20 px-4 text-[13px]" aria-pressed={p2} onClick={() => setP2((v) => !v)}>{p2 ? 'Player 2: on' : 'Add player 2'}</button>}
        {!net && view?.end && <button type="button" className="h-11 rounded-xl border border-fel-wire-20 px-4 text-[13px]" onClick={() => setRound((r) => r + 1)}>Play again</button>}
        {(!net || status?.role !== 'watcher') && <button type="button" data-testid="made-shoot" className="h-12 min-w-28 rounded-xl bg-cyan-400 px-6 font-black text-black" onClick={() => press(0)}>SHOOT</button>}
      </footer>
    </div>
  );
}

function onlineLine(s: MadeNetStatus | null, def: StudioModeDef): string {
  if (!s) return 'Connecting to your party’s game…';
  if (s.problem === 'host_left') return 'The host left, so the game has ended. Practice only: nothing was saved.';
  if (s.problem === 'watch_full') return 'Watching is full for this game.';
  if (s.problem === 'bad_game') return 'This game could not be loaded here.';
  if (!s.ready) return 'Loading the game from the host…';
  if (s.end) return 'Round over. Practice only: nothing is ranked, posted or saved.';
  if (s.role === 'watcher') return 'Watching. You can see the game; you cannot move anyone.';
  if (!s.started) return s.role === 'host' ? `Your party joins from the invite. ${s.present} of ${modeSeats(def).max} seats taken.` : 'Waiting for the host to start.';
  return s.seat !== null ? `You are P${s.seat + 1}. Aim, then SHOOT twice: once for the meter, once to let it go.` : 'Watching: the round started before you came in.';
}
