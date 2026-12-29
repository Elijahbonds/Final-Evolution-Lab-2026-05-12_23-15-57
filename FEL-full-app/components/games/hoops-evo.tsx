'use client';
// lane/hoops-powers: the FORMS, the EVOLUTIONS and the RULE CARD on screen (1v1 and 3v3). Earned in play only: nothing here buys,
// links to a store or unlocks anything — the READY screen picks a form and the card switch, the HUD shows the meter and the card.
//
//   HoopsEvoReady  the READY screen: your form (strengths AND weaknesses, its evolution and the counter) and RULE CARDS on / off.
//                  Remembered on this device (evoCourt FORM_KEY, ruleCards RULE_CARDS_KEY); the mode reads both at the tip.
//                  Not drawn on a score-settled run (?arena / ?mp / ?c / ?signature / ?ranked): no forms, no cards there.
//   HoopsEvoHud    the HUD: the EVO chip (your meter; tap it to evolve — the same press as L3 / V), the other evolved men on the
//                  court, and the card's reveal before the tip.
import React, { useEffect, useState } from 'react';
import { ARCHETYPES, ARCHETYPE_IDS, POWERS, evoRun, scoreSettledRun, type Archetype } from '@/lib/babylon/hoops/evolutions';
import { RULE_CARDS, readRuleCardsPick, ruleCardsOn, writeRuleCardsPick, type RuleCardId } from '@/lib/babylon/hoops/ruleCards';
import { FORM_KEY, readFormPick, writeFormPick } from '@/lib/babylon/hoops/evoCourt';
import { evoChipCompactOn, evoPillText, evoTraitShown } from '@/lib/babylon/hoops/evoChip';   // lane/fel-quality-phase1 T1.9a (hud.evoChipCompact, ships 0 = the card as before)

const chipOn = (hex: string): React.CSSProperties => ({ borderColor: hex, background: hex, color: '#000' });

export function HoopsEvoReady({ modeId }: { modeId: string }) {
  const [ready, setReady] = useState(false);
  const [evo, setEvo] = useState(false);
  const [cardsOffered, setCardsOffered] = useState(false);
  const [form, setForm] = useState<Archetype | null>(null);
  const [cards, setCards] = useState(true);
  useEffect(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    setEvo(evoRun(search));
    setCardsOffered(ruleCardsOn() && !scoreSettledRun(search));
    setForm(readFormPick());
    setCards(readRuleCardsPick());
    setReady(true);
  }, []);
  if (!ready || (modeId !== 'onevone' && modeId !== 'threevthree') || (!evo && !cardsOffered)) return null;
  const pick = (a: Archetype | null) => {
    if (a) writeFormPick(a); else { try { localStorage.removeItem(FORM_KEY); } catch { /* the default stands */ } }
    setForm(a);
  };
  const shown = form ?? null;
  const def = shown ? ARCHETYPES[shown] : null;
  const power = def ? POWERS[def.power] : null;
  return (
    <div className="mt-3 flex w-full max-w-[28rem] flex-col items-center gap-1.5" data-hoops-evo-ready>
      {evo && (
        <>
          <p className="text-[12px] font-black tracking-[0.3em] text-white/50">YOUR FORM</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            <button type="button" onClick={() => pick(null)} aria-pressed={form === null}
              className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider ${form === null ? 'border-white bg-white text-black' : 'border-white/30 text-white/80 hover:bg-white/10'}`}>
              FROM YOUR PLAYER
            </button>
            {ARCHETYPE_IDS.map((a) => {
              const p = POWERS[ARCHETYPES[a].power];
              return (
                <button key={a} type="button" onClick={() => pick(a)} aria-pressed={form === a} data-form={a}
                  style={form === a ? chipOn(p.color) : { borderColor: `${p.color}88` }}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider ${form === a ? '' : 'text-white/85 hover:bg-white/10'}`}>
                  {ARCHETYPES[a].name}
                </button>
              );
            })}
          </div>
          {def && power ? (
            <div className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-left" data-form-card={def.id}>
              <p className="text-[12px] font-black tracking-wider text-white/90">{def.tagline}</p>
              <div className="mt-1 grid grid-cols-2 gap-x-3 text-[12px] leading-tight">
                <div>{def.strengths.map((s) => <p key={s} className="text-emerald-300">+ {s}</p>)}</div>
                <div>{def.weaknesses.map((s) => <p key={s} className="text-rose-300">− {s}</p>)}</div>
              </div>
              <p className="mt-1 text-[12px] leading-tight text-white/75">
                <span className="font-black" style={{ color: power.color }}>{power.name}</span> — {power.does}. Charged by good plays, L3 / V / tap EVO to use.
              </p>
              <p className="text-[12px] leading-tight text-white/55">Beat it: <span className="font-black text-white/75">{power.counterName}</span> — {power.counter}.</p>
            </div>
          ) : (
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-white/50">Your builder ratings choose your form. Pick one to lean into it — every form has a weakness.</p>
          )}
        </>
      )}
      {cardsOffered && (
        <button type="button" role="switch" aria-checked={cards} data-rule-cards-switch
          onClick={() => { const next = !cards; writeRuleCardsPick(next); setCards(next); }}
          className={`mt-1 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${cards ? 'border-[var(--fel-gold)] bg-[var(--fel-gold)] text-black' : 'border-white/30 text-white/80 hover:bg-white/10'}`}>
          RULE CARDS · {cards ? 'ON' : 'OFF'}
        </button>
      )}
    </div>
  );
}

type Hud = Record<string, unknown>;
const powerColorByName = (name: string): string => Object.values(POWERS).find((p) => p.name === name)?.color ?? '#ffffff';
/** 'FORM|POWER|meter|left;…' → the men in it. */
function team(line: unknown): { form: string; power: string; meter: number; left: number }[] {
  if (typeof line !== 'string' || !line) return [];
  return line.split(';').map((s) => { const [form, power, meter, left] = s.split('|'); return { form, power, meter: Number(meter) || 0, left: Number(left) || 0 }; });
}

/** The card's reveal: through the countdown and the first seconds of play. */
function useCardReveal(card: string, phase: string): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!card) { setShow(false); return; }
    if (phase === 'ready' || phase === 'countdown') { setShow(true); return; }
    if (phase === 'playing') { setShow(true); const t = setTimeout(() => setShow(false), 3500); return () => clearTimeout(t); }
    setShow(false);
  }, [card, phase]);
  return show;
}

export function HoopsEvoHud({ hud, phase, onEvolve }: { hud: Hud; phase: string; onEvolve: () => void }) {
  const cardId = typeof hud.ruleCard === 'string' ? hud.ruleCard : '';
  const card = cardId && cardId in RULE_CARDS ? RULE_CARDS[cardId as RuleCardId] : null;
  const reveal = useCardReveal(card ? cardId : '', phase);
  const me = typeof hud.evoMe === 'string' && hud.evoMe ? hud.evoMe : '';
  const k = Math.max(0, Math.min(100, Number(hud.evoMeK ?? 0)));
  const on = hud.evoMeOn === true, readyNow = hud.evoMeReady === true;
  const color = typeof hud.evoMeColor === 'string' ? hud.evoMeColor : '#ffffff';
  // T1.9a (hud.evoChipCompact): the chip as one pill; its trait line opens on a tap (the tap still evolves)
  const compact = evoChipCompactOn();
  const [traitOpen, setTraitOpen] = useState(false);
  const others = [...team(hud.evoUs).map((m) => ({ ...m, us: true })), ...team(hud.evoThem).map((m) => ({ ...m, us: false }))].filter((m) => m.left > 0);
  return (
    <>
      {card && reveal && (
        <div className="pointer-events-none absolute inset-x-0 top-[22%] flex justify-center px-4" data-rule-card={card.id}>
          <div className="rounded-2xl border-2 border-[var(--fel-gold)] bg-black/80 px-6 py-3 text-center shadow-2xl">
            <p className="text-[12px] font-black tracking-[0.35em] text-[var(--fel-gold)]">TONIGHT&rsquo;S RULE</p>
            <p className="text-2xl font-black tracking-wider text-white">{card.title}</p>
            <p className="text-[13px] font-bold text-white/80">{card.line}</p>
          </div>
        </div>
      )}
      {phase === 'playing' && card && !reveal && (
        <div className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 rounded-full border border-fel-gold/70 bg-black/60 px-2.5 py-0.5 text-[12px] font-black tracking-wider text-[var(--fel-gold)]" data-rule-card-chip>
          {card.title}
        </div>
      )}
      {phase === 'playing' && me && (
        <div className="absolute left-3 top-[4.5rem] flex flex-col items-start gap-1" data-evo-hud>
          {compact ? (
            <button type="button" onPointerDown={(e) => { e.preventDefault(); setTraitOpen((o) => !o); onEvolve(); }} aria-label={`Evolve — ${me}`}
              data-evo-chip={on ? 'on' : readyNow ? 'ready' : 'charging'} data-evo-compact
              className="pointer-events-auto relative flex min-h-11 min-w-11 items-center bg-transparent text-left">
              <span className={`relative overflow-hidden rounded-full border bg-black/70 px-2 py-0.5 text-[12px] font-black tracking-wider text-white ${readyNow ? 'animate-pulse' : ''}`}
                style={{ borderColor: on || readyNow ? color : `${color}66`, boxShadow: on ? `0 0 14px ${color}` : undefined }}>
                {evoPillText(typeof hud.evoMeForm === 'string' ? hud.evoMeForm : 'EVO', me)}
                <span aria-hidden="true" data-evo-meter className="absolute bottom-0 left-0 h-[2px]" style={{ width: `${k}%`, background: color }} />
              </span>
            </button>
          ) : (
          <button type="button" onPointerDown={(e) => { e.preventDefault(); onEvolve(); }} aria-label={`Evolve — ${me}`}
            data-evo-chip={on ? 'on' : readyNow ? 'ready' : 'charging'}
            className={`pointer-events-auto relative min-h-11 overflow-hidden rounded-xl border-2 bg-black/70 px-3 py-1 text-left ${readyNow ? 'animate-pulse' : ''}`}
            style={{ borderColor: on || readyNow ? color : `${color}66`, boxShadow: on ? `0 0 14px ${color}` : undefined }}>
            <span className="absolute inset-y-0 left-0 opacity-35" style={{ width: `${k}%`, background: color }} />
            <span className="relative block text-[12px] font-black tracking-[0.25em] text-white/60">{typeof hud.evoMeForm === 'string' ? hud.evoMeForm : 'EVO'}{readyNow ? ' · TAP / L3' : hud.evoMeRally === true && !on ? ' · RALLY' : ''}</span>
            <span className="relative block text-[13px] font-black tracking-wider text-white">{me}</span>
          </button>
          )}
          {typeof hud.evoMeTrait === 'string' && hud.evoMeTrait && evoTraitShown(compact, traitOpen, readyNow) && <span className="rounded bg-black/50 px-1.5 text-[12px] font-bold text-white/60">{hud.evoMeTrait}</span>}
          {others.map((m, i) => (
            <span key={`${m.form}${i}`} className="rounded-full border bg-black/60 px-2 text-[12px] font-black tracking-wider"
              style={{ borderColor: powerColorByName(m.power), color: powerColorByName(m.power) }}>
              {m.us ? 'MATE' : 'THEM'} · {m.power} {m.left}s
            </span>
          ))}
        </div>
      )}
    </>
  );
}
