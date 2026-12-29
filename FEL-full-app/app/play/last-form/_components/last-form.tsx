'use client';
// LAST FORM STANDING — the bracket screen (lane/hoops-online, 2026-12-08). Pick 1v1 or 3v3, four or eight teams and how tough the
// bots start; the bracket draws, the bots' games settle themselves, and each of your games opens the real mode against the bot's
// level. Its end comes back here (lib/hoops/lastFormStore). Lose and you are out; win the FINAL FORM game and you are the last
// form standing. Nothing here is posted or paid beyond the games themselves (each is a normal game against the AI).
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
import {
  CUP_SIZES, alive, isHumanMatch, lastFormOn, makeCup, matchHref, nextHumanMatch, scoreLine, seeded,
  simulateBots, teamById, type Cup, type CupMode, type CupSize,
} from '@/lib/hoops/lastForm';
import { Bracket } from '@/components/hoops/last-form-bracket';
import { loadCup, saveCup } from '@/lib/hoops/lastFormStore';
import { TIERS, type Tier } from '@/lib/babylon/core/Difficulty';
import { useCourtMenuMusic } from '@/components/hoops/court-menu-music';   // lane/hoops-sound: the bracket's own groove
import { Title } from '@/components/ui/fel/title';

const GOLD = '#facc15', CYAN = '#22d3ee', PINK = '#f43f5e';
const MODE_LABEL: Record<CupMode, string> = { onevone: '1V1', threevthree: '3V3' };

function Pick<T extends string | number>({ label, value, options, onPick, name }: { label: string; value: T; options: readonly T[]; onPick: (v: T) => void; name: (v: T) => string }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">{label}</p>
      <div className="flex gap-2">
        {options.map((o) => (
          <button key={String(o)} type="button" onClick={() => onPick(o)} aria-pressed={o === value}
            className={`rounded-full border px-4 py-1.5 text-sm font-black ${o === value ? 'border-fel-them bg-fel-them text-black' : 'border-fel-wire-25 text-fel-white-80 hover:bg-fel-wash-10'}`}>
            {name(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LastFormStanding({ playerName }: { playerName: string }) {
  const [cup, setCup] = useState<Cup | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<CupMode>('onevone');
  const [size, setSize] = useState<CupSize>(8);
  const [tier, setTier] = useState<Tier>('pro');
  useEffect(() => { setCup(loadCup()); setLoaded(true); }, []);
  const me = useMemo(() => cup?.teams.find((t) => t.human) ?? null, [cup]);
  useCourtMenuMusic(cup ? 1 : 0, !!cup?.champion && cup.champion === me?.id, lastFormOn());   // lane/hoops-sound: calm before the draw, the groove once it is live

  if (!lastFormOn()) return <main className="p-6 text-fel-white-70">Last Form Standing is switched off.</main>;

  const start = () => {
    const c = simulateBots(makeCup({ id: `lf${Date.now().toString(36)}`, mode, size, humans: [{ name: playerName }], tier, seed: Date.now() & 0x7fffffff }), seeded(Date.now() & 0xffff));
    saveCup(c); setCup(c);
  };
  const quit = () => { saveCup(null); setCup(null); };
  const out = !!cup && !!me && !alive(cup, me.id);
  const champ = cup?.champion ? teamById(cup, cup.champion) : null;

  return (
    <main data-last-form className="min-h-screen bg-[#05060a] px-4 pb-24 pt-6 text-white" style={{ fontFamily: 'var(--fel-font-display, ui-monospace)' }}>
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="space-y-1">
          <p className="text-[12px] font-black tracking-[0.35em] text-fel-dim">HOOPS · TOURNAMENT</p>
          <Title>LAST FORM STANDING</Title>
          <p className="text-sm text-fel-white-65">Single elimination. Win and you evolve to the next round; lose and you are out. Bots fill every empty spot.</p>
        </header>

        {!loaded ? null : !cup ? (
          <section className="space-y-4 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4">
            <Pick label="GAME" value={mode} options={['onevone', 'threevthree'] as const} onPick={setMode} name={(m) => MODE_LABEL[m]} />
            <Pick label="TEAMS" value={size} options={CUP_SIZES} onPick={setSize} name={(n) => `${n} TEAMS`} />
            <Pick label="BOTS START AT" value={tier} options={TIERS} onPick={setTier} name={(t) => t.toUpperCase()} />
            <p className="text-[12px] text-fel-white-50">{size === 8 ? 'Three games to the title: FIRST FORM, EVOLVED, FINAL FORM.' : 'Two games to the title: EVOLVED, then FINAL FORM.'} The top seeds play a level above where the bots start.</p>
            <button type="button" data-last-form-start onClick={start} className="rounded-full px-6 py-2 text-sm font-black text-black" style={{ background: GOLD }}>DRAW THE BRACKET</button>
            <p className="text-[12px] text-fel-dim">With friends: start a party, then pick Last Form Standing under Start together (friends only).</p>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-black tracking-[0.2em] text-fel-white-60">
              <span className="rounded-full border border-fel-wire-20 px-3 py-1">{MODE_LABEL[cup.mode]}</span>
              <span className="rounded-full border border-fel-wire-20 px-3 py-1">{cup.size} TEAMS</span>
              {me ? <span className="rounded-full px-3 py-1 text-black" style={{ background: CYAN }}>{me.name}</span> : null}
            </div>
            {champ ? (
              <div data-last-form-champion className="flex items-center gap-3 rounded-2xl border p-4" style={{ borderColor: GOLD, background: `${GOLD}18` }}>
                <Trophy className="h-8 w-8" style={{ color: GOLD }} />
                <div>
                  <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-60">LAST FORM STANDING</p>
                  <p className="text-xl font-black" style={{ color: champ.human ? CYAN : 'white' }}>{champ.human ? `${champ.name} — YOU TOOK IT ALL` : champ.name}</p>
                </div>
              </div>
            ) : out ? (
              <div className="rounded-2xl border p-4" style={{ borderColor: PINK, background: `${PINK}14` }}>
                <p className="text-lg font-black">KNOCKED OUT</p>
                <p className="text-sm text-fel-white-65">{cup.matches.filter((m) => m.winner && (m.a === me?.id || m.b === me?.id)).map((m) => scoreLine(cup, m)).at(-1)}</p>
              </div>
            ) : null}
            <Bracket cup={cup} onPlay={(i) => { window.location.assign(matchHref(cup, i)); }} />
            <div className="flex flex-wrap gap-2">
              {(champ || out) ? <button type="button" onClick={quit} className="rounded-full px-5 py-2 text-sm font-black text-black" style={{ background: GOLD }}>NEW BRACKET</button> : null}
              {!champ && !out ? <button type="button" onClick={quit} className="rounded-full border border-fel-wire-25 px-5 py-2 text-sm font-black text-fel-white-80">LEAVE THE BRACKET</button> : null}
              <Link href="/play" className="rounded-full border border-fel-wire-25 px-5 py-2 text-sm font-black text-fel-white-80">ALL GAMES</Link>
            </div>
            {!champ && !out && nextHumanMatch(cup) !== null ? (
              <p className="text-[12px] text-fel-dim">Your next game is gold. {cup.matches.some((m) => !m.winner && !isHumanMatch(cup, m) && m.a && m.b) ? '' : 'The other games settle while you play.'}</p>
            ) : null}
          </section>
        )}
      </div>
    </main>
  );
}
