'use client';

// quality pass 5, item #51: the player card on the hoops builder page: the build label, the look this device holds, the best
// results. Private: drawn on the device from what the device already has, uploaded nowhere. Sharing is a second step that needs a
// verified adult AND the opt-in tick (lib/progress/playerCard.ts). Behind progress.playerCard (0 = nothing drawn, nothing read).
//
// The look is shown as swatches and the names of what is worn, not as a 3D render (no second engine on this page).
import { useEffect, useMemo, useState } from 'react';
import { readLocalLook } from '@/lib/creator/localLook';
import { lastGrade } from '@/lib/performance-grade/store';
import { readChallengeState } from '@/lib/progress/challenges';
import {
  CARD_MODES, PLAYER_CARD_COPY, buildPlayerCard, canSharePlayerCard, readShareOptIn, sharePlayerCard, writeShareOptIn,
  type PlayerCardData, type PlayerCardInput, type ShareOutcome,
} from '@/lib/progress/playerCard';
import { playerCardOn } from '@/lib/progress/switches';
// quality wave 12 (progress.playerCardFigure, 0): a small drawn figure of the look beside the build label
import { figureSpec, playerCardFigureOn } from '@/lib/progress/playerCardFigure';
import { PlayerCardFigure } from './player-card-figure';

/** The card itself: pure markup from the card's data (the tests render this). */
export function PlayerCardView({ card, figure = false }: { card: PlayerCardData; /** progress.playerCardFigure */ figure?: boolean }) {
  const { look } = card;
  const head = (
    <>
      <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-fel-white-60">{PLAYER_CARD_COPY.title}</p>
      <p data-card-build className="mt-1 text-[18px] font-bold text-white">{card.buildLabel ?? PLAYER_CARD_COPY.noBuild}</p>
      {card.playingHeight && <p className="text-[14px] text-fel-white-70">Playing height {card.playingHeight}</p>}
    </>
  );
  return (
    <div data-player-card className="rounded-2xl border border-fel-wire-10 bg-white/[0.04] p-4">
      {figure ? <div className="flex items-start gap-4"><PlayerCardFigure spec={figureSpec(card)} /><div className="min-w-0">{head}</div></div> : head}
      <div className="mt-3 flex flex-wrap items-center gap-2" data-card-look>
        {look.skinTone && <span className="h-6 w-6 rounded-full border border-fel-wire-20" style={{ background: look.skinTone }} role="img" aria-label="Skin tone" />}
        {look.hairColor && <span className="h-6 w-6 rounded-full border border-fel-wire-20" style={{ background: look.hairColor }} role="img" aria-label="Hair colour" />}
        {look.hairStyle && <span className="rounded-full border border-fel-wire-15 px-2 py-0.5 text-[12px] text-fel-white-80">{look.hairStyle}</span>}
        {look.jerseyNumber !== null && <span className="rounded-full border border-fel-wire-15 px-2 py-0.5 text-[12px] font-bold text-fel-white-80">#{look.jerseyNumber}</span>}
        {look.worn.map((w) => (
          <span key={w.slot} data-card-worn={w.slot} className="inline-flex items-center gap-1.5 rounded-full border border-fel-wire-15 px-2 py-0.5 text-[12px] text-fel-white-80">
            <span className="h-2 w-2 rounded-full" style={{ background: w.accent }} aria-hidden />{w.name}
          </span>
        ))}
      </div>
      {card.bests.length + card.grades.length === 0
        ? <p className="mt-3 text-[14px] text-fel-white-70">{PLAYER_CARD_COPY.noResults}</p>
        : (
          <ul className="mt-3 grid gap-1 text-[14px] text-fel-white-85" data-card-results>
            {card.bests.map((b) => <li key={`b-${b.mode}`}>{b.label}: best score {b.score}</li>)}
            {card.grades.map((g) => <li key={`g-${g.mode}`}>{g.label}: last grade {g.letter}</li>)}
          </ul>
        )}
    </div>
  );
}

export function PlayerCard({ adult }: { adult: boolean }) {
  const on = playerCardOn();
  const [input, setInput] = useState<PlayerCardInput | null>(null);
  const [optIn, setOptIn] = useState(false);
  const [note, setNote] = useState<ShareOutcome | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const grades: Record<string, { letter: string } | null> = {};
    for (const m of CARD_MODES) grades[m] = lastGrade(m);
    const device: PlayerCardInput = { look: readLocalLook(), bests: readChallengeState(Date.now()).bests, grades };
    setInput(device);
    setOptIn(readShareOptIn());
    // the build is the account's own, read the way the builder on this page reads it
    fetch('/api/v1/creator/hoops', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j?.hoops) setInput({ ...device, build: j.hoops }); }).catch(() => {});
    return () => { live = false; };
  }, [on]);
  const card = useMemo(() => (input ? buildPlayerCard(input) : null), [input]);
  if (!on || !card) return null;
  const gate = { adult, optIn };
  const share = async () => {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    setNote(await sharePlayerCard(card, gate, {
      send: nav && typeof nav.share === 'function' ? (d) => nav.share(d) : null,
      copy: nav?.clipboard ? (t) => nav.clipboard.writeText(t) : null,
    }));
  };
  return (
    <section className="mx-auto max-w-3xl px-4 py-6 text-white" data-testid="player-card">
      <PlayerCardView card={card} figure={playerCardFigureOn()} />
      <p className="mt-2 text-[14px] text-fel-white-70">{PLAYER_CARD_COPY.private}</p>
      {adult ? (
        <div className="mt-2">
          <label className="flex min-h-11 items-center gap-2 text-[14px] text-fel-white-85">
            <input type="checkbox" className="h-5 w-5" checked={optIn} onChange={(e) => { writeShareOptIn(e.target.checked); setOptIn(e.target.checked); setNote(null); }} />
            {PLAYER_CARD_COPY.optIn}
          </label>
          <p className="text-[14px] text-fel-white-60">{PLAYER_CARD_COPY.optInAbout}</p>
          <button type="button" disabled={!canSharePlayerCard(gate)} onClick={() => { void share(); }}
            className="mt-2 inline-flex min-h-11 items-center justify-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold disabled:opacity-50">
            {PLAYER_CARD_COPY.share}
          </button>
          {note === 'shared' && <p className="mt-1 text-[14px] text-fel-white-70" role="status">{PLAYER_CARD_COPY.shared}</p>}
          {note === 'copied' && <p className="mt-1 text-[14px] text-fel-white-70" role="status">{PLAYER_CARD_COPY.copied}</p>}
        </div>
      ) : <p className="mt-2 text-[14px] text-fel-white-60">{PLAYER_CARD_COPY.notForYou}</p>}
    </section>
  );
}
