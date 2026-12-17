'use client';

// lane/made-mp (WORLD-LOCATIONS-SPEC §4e): THE BOARD of a player-made game, drawn flat. A Target Attack board IS flat — x across
// the goal mouth, y up from the ground (modeDef.ts) — so this draws it on one 2D canvas from the spot's point of view: the frame,
// the targets, every seat's reticle in its colour, the balls in the air, the meters, the scores and the clock.
//
// assumption: (flagged) a stand-in for the generic 3D StudioMode (NEXUS-ROADMAP §2.6), which is not built: no WebGL, no Babylon, no
// texture, so it costs a phone no draw call, mesh or texture memory. It draws a MadeView (madeSync.ts): whatever the host sent, and
// nothing it did not (a key missing from the def's sync list is a layer missing here — the maker sees it on the loopback).
// Practice only: no score is posted from here or anywhere in a made game.

import { useEffect, useRef } from 'react';
import type { StudioModeDef } from '@/lib/nexus-studio/modeDef';
import { modeSeats } from '@/lib/nexus-studio/modeDef';
import type { MadeView } from '@/lib/nexus-studio/madeSync';

/** A seat's colour: its team's, else the seat palette (the party room's four, then two more). */
export const MADE_SEAT_COLORS = ['#22d3ee', '#f43f5e', '#facc15', '#4ade80', '#a78bfa', '#fb923c'] as const;
export function seatColor(def: StudioModeDef, seat: number): string {
  const s = modeSeats(def);
  const t = s.teamOf[seat];
  return t !== null && t !== undefined ? s.teams[t].color : MADE_SEAT_COLORS[seat % MADE_SEAT_COLORS.length];
}

export interface BoardProps {
  def: StudioModeDef;
  view: MadeView | null;
  /** the seats played on this screen (their reticles drawn bold) */
  mine: readonly number[];
  /** the pointer aims seat `mine[0]` (board metres) */
  onAim?: (x: number, y: number) => void;
  /** a tap on the board (the pointer's press) */
  onPress?: () => void;
  /** seat labels (P1…, or the names the room shows); default P<n> */
  labels?: readonly string[];
}

/** Board metres ↔ canvas pixels for a canvas of w × h (the board fitted with a margin, its ground at the bottom third). */
export function boardFit(def: Pick<StudioModeDef, 'params'>, w: number, h: number) {
  const B = def.params.board;
  const s = Math.min((w * 0.86) / (2 * B.halfW), (h * 0.62) / (B.height + 0.6));
  const ox = w / 2, oy = h * 0.78;
  return {
    s, ox, oy,
    toPx: (x: number, y: number): [number, number] => [ox + x * s, oy - y * s],
    toBoard: (px: number, py: number): [number, number] => [(px - ox) / s, (oy - py) / s],
  };
}

export function MadeGameBoard({ def, view, mine, onAim, onPress, labels }: BoardProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef(view); viewRef.current = view;
  const mineRef = useRef(mine); mineRef.current = mine;
  const labelsRef = useRef(labels); labelsRef.current = labels;

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(g, w, h, def, viewRef.current, mineRef.current, labelsRef.current);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [def]);

  const aimFrom = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onAim || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const f = boardFit(def, r.width, r.height);
    const [x, y] = f.toBoard(e.clientX - r.left, e.clientY - r.top);
    onAim(x, y);
  };
  return (
    <canvas
      ref={ref}
      data-testid="made-board"
      className="block h-full w-full touch-none select-none"
      onPointerMove={aimFrom}
      onPointerDown={(e) => { aimFrom(e); onPress?.(); }}
    />
  );
}

function paint(g: CanvasRenderingContext2D, w: number, h: number, def: StudioModeDef, v: MadeView | null, mine: readonly number[], labels?: readonly string[]) {
  const f = boardFit(def, w, h);
  const B = def.params.board;
  g.fillStyle = '#05070c';
  g.fillRect(0, 0, w, h);
  // the ground and the frame
  g.fillStyle = '#0b2a1a';
  g.fillRect(0, f.oy, w, h - f.oy);
  const [lx, ty] = f.toPx(-B.halfW, B.height), [rx, by] = f.toPx(B.halfW, 0);
  g.fillStyle = 'rgba(255,255,255,0.04)';
  g.fillRect(lx, ty, rx - lx, by - ty);
  g.strokeStyle = '#e5e7eb'; g.lineWidth = Math.max(2, f.s * 0.12);
  g.beginPath(); g.moveTo(lx, by); g.lineTo(lx, ty); g.lineTo(rx, ty); g.lineTo(rx, by); g.stroke();
  if (!v) {
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = '600 15px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('Waiting for the game…', w / 2, h * 0.4);
    return;
  }
  // the targets
  for (const t of v.objects?.targets ?? []) {
    if (t.down) continue;
    const [x, y] = f.toPx(t.x, t.y);
    const r = Math.max(3, t.size * f.s);
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (t.up) { g.fillStyle = '#fef3c7'; g.fill(); g.lineWidth = Math.max(2, r * 0.25); g.strokeStyle = '#ef4444'; g.stroke(); g.beginPath(); g.arc(x, y, r * 0.4, 0, Math.PI * 2); g.fillStyle = '#ef4444'; g.fill(); }
    else { g.setLineDash([4, 4]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(254,243,199,0.35)'; g.stroke(); g.setLineDash([]); }
  }
  // the balls in the air (bigger as they leave the spot, smaller as they reach the board)
  for (const b of v.objects?.balls ?? []) {
    const [x, y] = f.toPx(b.x, b.y);
    const r = Math.max(3, f.s * 0.11 * (1 + (1 - b.k) * 2.5));
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    g.lineWidth = 2; g.strokeStyle = seatColor(def, b.seat); g.stroke();
  }
  // the reticles and the meters
  const players = v.players ?? [];
  players.forEach((p, i) => {
    if (p.phase === 'out') return;
    const col = seatColor(def, i);
    const [x, y] = f.toPx(p.aim[0], p.aim[1]);
    const bold = mine.includes(i);
    const r = bold ? 14 : 10;
    g.strokeStyle = col; g.lineWidth = bold ? 3 : 2;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x - r - 6, y); g.lineTo(x + r + 6, y); g.moveTo(x, y - r - 6); g.lineTo(x, y + r + 6); g.stroke();
    if (p.phase === 'power') {
      const bh = 54, bw = 8, bx = x + r + 10, byy = y - bh / 2;
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(bx, byy, bw, bh);
      g.fillStyle = p.meter > 0.88 ? '#ef4444' : col; g.fillRect(bx, byy + bh * (1 - p.meter), bw, bh * p.meter);
    }
  });
  // the scores, the clock and the lines
  g.textAlign = 'left'; g.font = '700 14px system-ui, sans-serif';
  const sc = v.score?.seats ?? [];
  const n = Math.max(sc.length, players.length);
  for (let i = 0; i < n; i++) {
    if (players[i]?.phase === 'out' && !(sc[i]?.score || sc[i]?.hits || sc[i]?.misses)) continue;
    const col = seatColor(def, i);
    const label = labels?.[i] ?? `P${i + 1}`;
    const shots = v.timer?.shotsLeft[i];
    const txt = `${label}${sc[i] ? ` ${sc[i].score}` : ''}${shots !== undefined && shots >= 0 ? ` · ${shots} left` : ''}`;
    g.fillStyle = col; g.fillText(txt, 12, 22 + i * 20);
  }
  if (v.score?.teams.length) { g.fillStyle = '#e5e7eb'; g.fillText(`Teams ${v.score.teams.join(' – ')}`, 12, 22 + n * 20); }
  if (v.timer && v.timer.timeLeft >= 0) { g.textAlign = 'right'; g.fillStyle = '#e5e7eb'; g.font = '800 20px system-ui, sans-serif'; g.fillText(`${Math.ceil(v.timer.timeLeft)}`, w - 14, 28); }
  const lines = v.score?.lines ?? [];
  if (lines.length) { g.textAlign = 'center'; g.font = '800 16px system-ui, sans-serif'; g.fillStyle = '#fde68a'; g.fillText(lines[lines.length - 1], w / 2, 26); }
  if (v.end) {
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(0, h * 0.3, w, 76);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 24px system-ui, sans-serif';
    const wins = v.score?.winners ?? null;
    const who = wins === null ? 'Round over' : wins.length ? `${wins.map((s) => labels?.[s] ?? `P${s + 1}`).join(' & ')} win${wins.length === 1 ? 's' : ''}` : 'Nobody reached the line';
    g.fillText(who, w / 2, h * 0.3 + 34);
    g.font = '600 13px system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText('Practice: nothing is ranked, posted or saved.', w / 2, h * 0.3 + 58);
  }
}
