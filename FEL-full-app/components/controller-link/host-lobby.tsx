'use client';

// Host-side lobby overlay — the thing on the TV that tells people how to join
// and shows who has. Mode-agnostic: it renders whatever HostSession reports.

import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { HostSession } from '@/lib/controller-link/host';
import { joinUrl } from '@/lib/controller-link/codes';
import type { ControlEvent, LinkState, LobbyPeer, ModeControllerConfig, PeerId, RoomState } from '@/lib/controller-link/types';
import type { FelInput, InputBus, PadInfo } from '@/lib/babylon/core/InputBus';
import { linkErrorText } from '@/lib/controller-link/transport/signaling';
import { InSlot } from '@/components/games/hud-zones';   // look-screens A3: the upright phone's "⋯" menu slot
import { cardOverlapFixes } from '@/lib/ui/firstRun';
import { USB_TITLE, USB_STEPS, PHONE_TITLE, PHONE_STEPS, usbStatusLine, typeInstead } from '@/lib/controller-link/connectHelp';
import { readDisplaySetting, writeDisplaySetting, displayBanner, MIRROR_FACTOR, type DisplaySetting } from '@/lib/controller-link/tvMode';

export interface HostLobbyProps {
  config: ModeControllerConfig;
  /** Where inputs go — usually toInputBus(bus) from modeBridge. */
  onInput: (ev: ControlEvent, slot: number, peerId: PeerId) => void;
  /** Collapse the panel once play starts; the badge stays visible. */
  collapsed?: boolean;
  /** Who is connected, for a host that needs a running order (see shootoutTurns). */
  onPeers?: (peers: LobbyPeer[]) => void;
  /** A controller paired to a PHONE, relayed as canonical FelInput (HostSession's binary pad relay), tagged by slot. */
  onPadInput?: (e: FelInput, slot: number, peerId: PeerId) => void;
  /**
   * Open no room until someone taps the badge (CONTROLLER-UNIVERSAL-MULTI). /try is the guest landing: a room per
   * page view would be a signaling poll for every visitor who never owns a second phone.
   */
  lazy?: boolean;
  /** Where the badge and panel sit on the stage (Tailwind position classes). */
  anchor?: string;
  /**
   * The mode's InputBus, so the lobby can teach USB beside the badge and say when a pad is in (CONTROLLER-USB-QR-HELP).
   * Read through onPads only — the lobby never polls a gamepad itself.
   */
  bus?: InputBus | null;
  /**
   * MUSIC-SUITE P6 phone-replay (2026-09-26): the room's live state for the phones (HostSession.sendState — sent on each
   * change, and to a phone whose link comes up). Only a config with `roomState: true` sends it; every other host passes
   * nothing, and nothing is sent.
   */
  roomState?: RoomState | null;
}

/** How long the "P1 … connected" line stays beside the badge after a pad joins mid-play. */
const JOINED_MS = 4000;

/** Phones cannot open the host's own loopback address — the QR would point them at themselves. */
function loopbackHost(): boolean {
  if (typeof window === 'undefined') return false;
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i.test(window.location.hostname);
}

export function HostLobby({ config, onInput, collapsed, onPeers, onPadInput, lazy = false, anchor = 'right-4 top-4', bus = null, roomState = null }: HostLobbyProps) {
  // Owner call 2026-09-05: on desktop the pairing panel is a badge until a phone joins or the player taps it — the
  // panel used to sit open beside play on every three-point load. A connected peer opens it on its own.
  // null = automatic (open while a phone is connected and play is not live); true / false = the player's own choice.
  const [open, setOpen] = useState<boolean | null>(null);
  const [armed, setArmed] = useState(!lazy);
  // TV MODE lives on the host because the host is what is being mirrored (tvMode.ts). The guess needs the browser,
  // so it is read after mount; the player's toggle is stored and read by the mode at its next attempt.
  const [display, setDisplay] = useState<DisplaySetting>({ mode: 'direct', factor: 1, chosen: false });
  useEffect(() => {
    setDisplay(readDisplaySetting({ userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints, width: window.innerWidth, height: window.innerHeight }));
  }, []);
  const toggleTv = () => {
    const mode = display.mode === 'mirrored' ? 'direct' : 'mirrored';
    writeDisplaySetting(mode, mode === 'mirrored' ? MIRROR_FACTOR : 1);
    setDisplay(readDisplaySetting());
  };
  const [code, setCode] = useState('');
  const [peers, setPeers] = useState<LobbyPeer[]>([]);
  const [state, setState] = useState<LinkState>('idle');
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A failed room is retryable: bumping this re-runs the session effect (the eye's one "Failed to fetch" used to be final).
  const [attempt, setAttempt] = useState(0);
  const [pads, setPads] = useState<PadInfo[]>([]);
  // A pad's first press also starts play (START-UNSTICK), which collapses the lobby in the same frame, so the
  // "P1 … connected" line beside the badge holds for JOINED_MS after a join even while playing.
  const [justJoined, setJustJoined] = useState(false);
  useEffect(() => {
    if (!bus) return undefined;
    let seen = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = bus.onPads((next) => {
      setPads(next);
      if (next.length > seen) {
        setJustJoined(true);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setJustJoined(false), JOINED_MS);
      }
      seen = next.length;
    });
    return () => { off(); if (timer) clearTimeout(timer); };
  }, [bus]);
  const sessionRef = useRef<HostSession | null>(null);
  // Keep the latest sink in a ref so the session is created once, not per render.
  const inputRef = useRef(onInput);
  inputRef.current = onInput;
  // same ref trick as the input sink: the session is created once, not per render
  const peersRef = useRef(onPeers);
  peersRef.current = onPeers;
  const padRef = useRef(onPadInput);
  padRef.current = onPadInput;
  // MUSIC-SUITE P6 phone-replay: the latest room state, for a session made after it was set (a retry, a lazy arm)
  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;

  useEffect(() => {
    if (!armed) return;
    let disposed = false;
    const session = new HostSession({
      config,
      onInput: (ev, slot, peerId) => inputRef.current(ev, slot, peerId),
      onPadInput: (e, slot, peerId) => padRef.current?.(e, slot, peerId),
      onLobby: (ps) => { setPeers(ps); peersRef.current?.(ps); },
      onState: setState,
    });
    sessionRef.current = session;
    if (roomStateRef.current) session.sendState(roomStateRef.current);

    session.start()
      .then((c) => { if (!disposed) setCode(c); })
      .catch((e) => { if (!disposed) setError(linkErrorText(e)); });

    return () => { disposed = true; session.dispose(); };
  }, [config, armed, attempt]);
  // …and each change after (the session drops an unchanged one; a config without `roomState: true` refuses it)
  useEffect(() => { if (roomState) sessionRef.current?.sendState(roomState); }, [roomState]);

  useEffect(() => {
    if (!code) return;
    QRCode.toDataURL(joinUrl(code), { margin: 1, width: 320 })
      .then(setQr)
      .catch(() => setQr(null));   // the code + URL alone are still enough to join
  }, [code]);

  const url = useMemo(() => (code ? joinUrl(code) : ''), [code]);
  const connected = peers.filter((p) => p.connected);

  const retry = () => { setError(null); setCode(''); setQr(null); setAttempt((a) => a + 1); };
  const openPanel = () => { if (error) retry(); setArmed(true); setOpen(true); };

  const hideRoomChip = process.env.NODE_ENV === 'production';
  const showPanel = open ?? (connected.length > 0 && !collapsed);
  if (!showPanel) {
    // The USB line sits under the badge until play starts: plugging a pad in needs no tap at all, only a button press.
    // CONTROLLER-TRY-FIX item 2 (C2): in play the "P1 … connected" line holds only JOINED_MS after a join, then clears — a trailing
    // `|| pads.length > 0` kept it up for the whole session, over the scoreboard (live walkthrough Part 4)
    // LOOK-SCREENS A3 (ui.cardOverlapFixes): before play, on an upright phone the line sat on the loading / READY card's venue line;
    // there it is drawn in the stage's "⋯" menu instead (the same words; the Stack it would sit in stays, empty). In play (the
    // "connected" line after a join), sideways, desktop and with no menu it is where it was.
    const usbLine = bus && (!collapsed || (justJoined && pads.length > 0)) ? (
      <InMenuWhen on={cardOverlapFixes() && !collapsed}><span
        data-testid="usb-connect-hint"
        className={`rounded-full px-3 py-0.5 text-[12px] ${pads.length ? 'text-[#22d3ee]' : 'text-fel-white-70'}`}
        style={{ background: '#000000aa' }}
      >
        {usbStatusLine(pads)}
      </span></InMenuWhen>
    ) : null;
    // HOOPS-TO-75 HP-2: a connected pad replaces the CONNECT badge; HP-3: no room code chip in prod
    if (pads.length > 0) {
      return usbLine ? <Stack anchor={anchor}>{usbLine}</Stack> : null;
    }
    if (hideRoomChip) {
      return usbLine ? <Stack anchor={anchor}>{usbLine}</Stack> : null;
    }
    if (error) {
      return (
        <Stack anchor={anchor}>
          <Badge tone="#ffd75e" onClick={openPanel}>CONTROLLER · phone link offline ({error}) · tap to retry</Badge>
          {usbLine}
        </Stack>
      );
    }
    if (armed && code && (collapsed || connected.length > 0)) {
      return (
        <Stack anchor={anchor}>
          <Badge tone={connected.length ? '#22d3ee' : '#6b7280'} onClick={openPanel}>
            {code} · {connected.length}/{config.maxPlayers} connected
            {connected[0]?.rttMs != null ? ` · ${connected[0].rttMs}ms` : ''}
            {display.mode === 'mirrored' ? ' · TV MODE' : ''}
          </Badge>
          {usbLine}
        </Stack>
      );
    }
    return (
      <Stack anchor={anchor}>
        <Badge tone="#00E5FF" onClick={openPanel}>
          CONNECT A CONTROLLER · USB or phone QR{armed && code ? ` · ${code}` : ''}{display.mode === 'mirrored' ? ' · TV MODE' : ''}
        </Badge>
        {usbLine}
      </Stack>
    );
  }

  return (
    <div data-testid="host-lobby-panel" className={`pointer-events-auto absolute ${anchor} z-[45] max-h-[calc(100vh-5rem)] w-[320px] overflow-y-auto rounded-xl border border-fel-wire-10 bg-fel-backdrop-80 p-4 font-mono text-xs text-white backdrop-blur`}>
      <div className="flex items-center justify-between">
        <span className="tracking-[0.25em] text-fel-white-50">CONNECT A CONTROLLER</span>
        <span className="flex items-center gap-2 text-fel-white-50">
          {state}
          <button type="button" aria-label="Close controller link" onClick={() => setOpen(false)} className="rounded px-1.5 text-fel-white-60 hover:bg-fel-wash-10 hover:text-white">×</button>
        </span>
      </div>

      {/* ① USB — needs no room, so it teaches even when the phone link is down */}
      <section data-testid="usb-connect-help" className="mt-3">
        <p className="font-bold text-white">① {USB_TITLE}</p>
        <Steps steps={USB_STEPS} />
        <p className={`mt-1.5 text-[12px] ${pads.length ? 'text-[#22d3ee]' : 'text-fel-white-50'}`}>
          {bus ? (pads.length ? usbStatusLine(pads) : 'Waiting for a button press…') : ''}
        </p>
      </section>

      {/* ② PHONE — the QR, and how to use it */}
      <section data-testid="qr-connect-help" className="mt-3 border-t border-fel-wire-10 pt-3">
        <p className="font-bold text-white">② {PHONE_TITLE}</p>
        {error ? (
          <div className="mt-2 rounded bg-[#ffd75e]/10 px-2 py-2 text-[12px] leading-snug text-[#ffd75e]">
            Phone link offline — {error}.
            <button type="button" data-testid="host-lobby-retry" onClick={retry} className="ml-2 rounded border border-[#ffd75e]/60 px-2 py-0.5 font-bold hover:bg-[#ffd75e]/10">RETRY</button>
          </div>
        ) : (
          <>
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} data-testid="host-lobby-qr" alt={`QR code to join — scan with your phone camera (code ${code})`} className="mx-auto mt-2 h-40 w-40 rounded bg-white p-1" />
            ) : (
              <div className="mx-auto mt-2 grid h-40 w-40 place-items-center rounded border border-fel-wire-10 text-[12px] text-fel-white-50">Opening a room…</div>
            )}
            <p className="mt-2 text-center text-3xl font-bold tracking-[0.25em] text-fel-cyan">
              {code || '····'}
            </p>
            <Steps steps={PHONE_STEPS} />
            <p className="mt-1.5 break-all text-[12px] text-fel-white-50">{typeInstead(url)}</p>
          </>
        )}
      </section>
      {loopbackHost() && (
        <p className="mt-2 rounded bg-[#ffd75e]/10 px-2 py-1 text-[12px] leading-snug text-[#ffd75e]">
          Phones cannot open localhost. Open this page on the host at its network address (http://&lt;this computer&apos;s IP&gt;:port) or the live site, then scan.
        </p>
      )}

      {/* TV MODE — the host is the screen being mirrored, so the switch lives with it */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-fel-wire-10 pt-3">
        <span className="text-[12px] leading-snug text-fel-white-55">{displayBanner(display)}</span>
        <button
          type="button"
          data-testid="tv-mode-toggle"
          onClick={toggleTv}
          className={`shrink-0 rounded-md border px-2 py-1 text-[12px] font-bold ${display.mode === 'mirrored' ? 'border-fel-cyan text-[#00E5FF]' : 'border-fel-wire-25 text-fel-white-70'}`}
        >
          {display.mode === 'mirrored' ? 'TV MODE ON' : 'TV MODE OFF'}
        </button>
      </div>
      <p className="mt-1 text-[12px] text-fel-white-50">AirPlay / screen mirroring? Turn it on — applies from the next attempt.</p>

      <div className="mt-3 border-t border-fel-wire-10 pt-3">
        <p className="text-fel-white-50">
          PLAYERS {connected.length}/{config.maxPlayers}
        </p>
        {peers.length === 0 && (
          <p className="mt-2 text-fel-white-50">Scan the code with a phone to join.</p>
        )}
        <ul className="mt-2 space-y-1">
          {peers.map((p) => (
            <li key={p.peerId} className="flex items-center justify-between">
              <span className={p.connected ? 'text-white' : 'text-fel-white-50'}>
                {p.slot !== null ? `P${p.slot + 1} ` : ''}{p.name}
              </span>
              <span className={p.connected ? 'text-[#22d3ee]' : 'text-[#ff6b3d]'}>
                {p.connected ? (p.rttMs != null ? `${p.rttMs}ms` : '—') : 'reconnecting'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** look-screens A3: `on`, the children in the upright phone's "⋯" menu slot when it is there (InSlot); otherwise, as they are. */
function InMenuWhen({ on, children }: { on: boolean; children: React.ReactNode }) {
  return on ? <InSlot name="menu" fallback={children}>{children}</InSlot> : <>{children}</>;
}

/**
 * QUALITY-PLAN phase 3 (owner 2026-12-26: "find a better answer than hiding the controller line while paused"). The lobby's
 * always-on line ("USB controller? Plug it in, then press any button", or who is connected) as plain text for the in-game
 * kit's pause sheet. Under the sheet the lobby itself stays folded (its own line is drawn over every layer and sat on the
 * sheet's title); this is the same line, the same words, inside the sheet. Read through onPads only, as the lobby does.
 */
export function PauseLobbyLine({ bus }: { bus: InputBus | null }) {
  const [pads, setPads] = useState<PadInfo[]>([]);
  useEffect(() => (bus ? bus.onPads(setPads) : undefined), [bus]);
  if (!bus) return null;
  return <p data-testid="pause-usb-line" className={`text-center text-[14px] leading-snug ${pads.length ? 'text-fel-cyan' : 'text-fel-dim'}`}>{usbStatusLine(pads)}</p>;
}

function Stack({ children, anchor }: { children: React.ReactNode; anchor: string }) {
  return <div className={`pointer-events-none absolute ${anchor} z-[45] flex flex-col items-start gap-1 font-mono`}>{children}</div>;
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="mt-1.5 space-y-1 text-[12px] leading-snug text-fel-white-75">
      {steps.map((s, i) => (
        <li key={i} className="flex gap-1.5"><span className="text-fel-cyan">{i + 1}.</span><span>{s}</span></li>
      ))}
    </ol>
  );
}

function Badge({ children, tone, onClick }: { children: React.ReactNode; tone: string; onClick?: () => void }) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      data-testid="host-lobby-badge"
      onClick={onClick}
      className={`${onClick ? 'pointer-events-auto inline-flex min-h-[44px] cursor-pointer items-center hover:bg-fel-wash-10' : 'pointer-events-none py-1'} rounded-full border px-3 font-mono text-[12px]`}
      style={{ borderColor: `${tone}55`, color: tone, background: '#000000aa' }}
    >
      {children}
    </div>
  );
}
