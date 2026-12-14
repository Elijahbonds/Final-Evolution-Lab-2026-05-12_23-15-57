'use client';
// LAST FORM STANDING's bracket, drawn (lane/hoops-online, 2026-12-08): the rounds side by side — FIRST FORM, EVOLVED, FINAL FORM —
// the people's teams in cyan, the bots with their level, the next game with a person in it in gold. Used by /play/last-form and by
// the party's Start together card (the friends' bracket).
import React from 'react';
import { nextHumanMatch, roundName, rounds, teamById, type Cup } from '@/lib/hoops/lastForm';

const GOLD = '#facc15', CYAN = '#22d3ee';

export function Bracket({ cup, onPlay, playLabel = 'PLAY THIS GAME' }: { cup: Cup; onPlay?: (index: number) => void; playLabel?: string }) {
  const next = nextHumanMatch(cup);
  return (
    <div data-last-form-bracket className="flex gap-3 overflow-x-auto pb-2">
      {Array.from({ length: rounds(cup.size) }, (_, r) => (
        <div key={r} className="flex min-w-[12.5rem] flex-1 flex-col justify-around gap-3">
          <p className="text-center text-[12px] font-black tracking-[0.3em]" style={{ color: r === rounds(cup.size) - 1 ? GOLD : 'rgba(255,255,255,0.55)' }}>{roundName(cup.size, r)}</p>
          {cup.matches.map((m, i) => ({ m, i })).filter(({ m }) => m.round === r).map(({ m, i }) => {
            const rows = [m.a, m.b].map((id, k) => {
              const t = teamById(cup, id);
              const won = !!m.winner && m.winner === id, lost = !!m.winner && !!id && m.winner !== id;
              return (
                <div key={k} className={`flex items-center justify-between gap-2 px-3 py-1.5 ${lost ? 'opacity-40' : ''}`}>
                  <span className="truncate text-[13px] font-black" style={{ color: t?.human ? CYAN : 'white' }}>{t ? t.name : '—'}{t && !t.human ? <span className="ml-1 text-[12px] font-bold text-fel-quiet">{t.tier.toUpperCase()}</span> : null}</span>
                  <span className="tabular-nums text-[13px] font-black" style={{ color: won ? GOLD : 'rgba(255,255,255,0.5)' }}>{m.score ? m.score[k] : ''}</span>
                </div>
              );
            });
            const up = i === next;
            return (
              <div key={i} data-cup-match={i} className="overflow-hidden rounded-xl border bg-white/[0.04]" style={{ borderColor: up ? GOLD : 'rgba(255,255,255,0.12)' }}>
                {rows}
                {up && onPlay ? (
                  <button type="button" data-cup-play onClick={() => onPlay(i)} className="w-full py-1.5 text-[12px] font-black tracking-[0.2em] text-black" style={{ background: GOLD }}>{playLabel}</button>
                ) : m.simulated ? <p className="px-3 pb-1 text-[12px] text-fel-quiet">played on another court</p> : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

