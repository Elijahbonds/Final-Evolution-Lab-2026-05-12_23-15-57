'use client';
// The 3-Point Contest's options (IMPROVE 2026-10-06, the threepoint items the owner picked):
//   #6 PRACTICE RACK — a no-clock, no-field rack before qualifying, to learn the window (off unless turned on);
//   #5 MONEY RACK    — one rack where all five balls are money balls, as the modern contest has (off: the 2009 format);
//   #8 SHOT          — hold-and-release or tap-on-time, shown before the first press (it was a setting nothing on screen named).
// The first two are rules: on the READY screen only, remembered on this device, and not drawn at all on a staked or
// head-to-head run (`?arena=`, `?mp=`, `?c=`: threePointRules.optionsOffered) — both shooters shoot the same contest there and
// the Arena ceiling stays 30. ThreePointMode reads them on the run's first frame. SHOT is an input preference, offered
// everywhere, and also on the pause screen (`variant="pause"`): the mode takes a switch from the next ball, never inside one.

import React, { useEffect, useState } from 'react';
import {
  optionsOffered, readPracticePick, writePracticePick, readMoneyRackPick, writeMoneyRackPick, NO_MONEY_RACK, TP_RACKS,
} from '@/lib/babylon/modes/threePointRules';
import { readShotInputMode, setShotInputMode, type ShotInputMode } from '@/lib/babylon/core/ShotInputMode';
import { HudText, hudColor, hudType, HUD_TAP_SLOP, HUD_TAP_SLOP_Y } from './tv-hud';   // WAVE 3 (lane/w3-present): the options are on the TV HUD scale (10 px was a 22 px label on a 1080p TV) and the one palette

/** A pill: the label step (so it is readable at the couch), gold when on, a hairline when off. */
const pillClass = 'rounded-full border px-3 py-1 transition';
// owner 2026-12-26 ("Yes, all four to 44 px"): a pill is drawn 24 px tall as before; its tap box is 44 px (the two wide pills
// both ways, a money-rack pill up and down only: they sit side by side)
const pill = (on: boolean, slop: string = HUD_TAP_SLOP) => ({
  className: `${pillClass} ${slop}`,
  style: { ...hudType('label'), letterSpacing: '0.08em', fontWeight: 800, ...(on ? { borderColor: hudColor('score'), background: hudColor('score'), color: hudColor('ink') } : { borderColor: hudColor('text', 0.3), color: hudColor('text', 0.8) }) },
});
/** A click never leaves focus on a pill: Space is SHOOT, and a focused button answers Space with a click. */
const noFocus = (e: React.MouseEvent): void => e.preventDefault();

export function ThreePointOptions({ variant = 'ready' }: { variant?: 'ready' | 'pause' }) {
  const [offered, setOffered] = useState(false);
  const [practice, setPractice] = useState(false);
  const [moneyRack, setMoneyRack] = useState(NO_MONEY_RACK);
  const [shot, setShot] = useState<ShotInputMode>('hold-release');
  useEffect(() => {
    const ok = typeof window !== 'undefined' && optionsOffered(window.location.search);
    setOffered(ok);
    setPractice(ok && readPracticePick());
    setMoneyRack(ok ? readMoneyRackPick() : NO_MONEY_RACK);
    setShot(readShotInputMode());
  }, []);
  const rules = offered && variant === 'ready';
  const flipShot = () => { const next: ShotInputMode = shot === 'hold-release' ? 'tap-timing' : 'hold-release'; setShotInputMode(next); setShot(next); };
  const flipPractice = () => { const next = !practice; writePracticePick(next); setPractice(next); };
  const pickRack = (r: number) => { writeMoneyRackPick(r); setMoneyRack(r); };
  return (
    <div className={`flex flex-col items-center gap-1.5 ${variant === 'ready' ? 'mt-3' : ''}`} data-threepoint-options={variant}
      onPointerDown={(e) => e.stopPropagation()}>
      <HudText as="div" size="caption" alpha={0.5} style={{ fontWeight: 800, letterSpacing: '0.3em' }}>{rules ? 'CONTEST' : 'SHOT'}</HudText>
      {/* gap-y-5 (measured 2026-12-28, scripts/probes/quality-p3/taps.mts): wrapped onto two rows on a phone the pills were 32 px apart,
          so the lower pill's 44 px tap box took 13 px of the upper one's (31 px left). 24 + 20 = 44: each keeps its own. */}
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-5">
        <button type="button" onMouseDown={noFocus} onClick={(e) => { e.currentTarget.blur(); flipShot(); }}
          aria-label={`Shot input — ${shot === 'hold-release' ? 'hold and release' : 'tap on time'}`} {...pill(true)}>
          SHOT · {shot === 'hold-release' ? 'HOLD & RELEASE' : 'TAP ON TIME'}
        </button>
        {rules && (
          <button type="button" role="switch" aria-checked={practice} onMouseDown={noFocus} onClick={(e) => { e.currentTarget.blur(); flipPractice(); }}
            aria-label={`Practice rack — ${practice ? 'on' : 'off'}`} {...pill(practice)}>
            PRACTICE RACK · {practice ? 'ON' : 'OFF'}
          </button>
        )}
      </div>
      {/* 2026-12-29 (the note of 2026-12-28, commit ab4ddac54: "44 tall to tap but 32 to 35 wide: they sit 4 px apart and cannot be 44
          wide without respacing the row"): every pill is the same 44 px wide (read on the rig at 390 px: OFF was 51, the numbers 31.5
          to 34), still 24 px tall and 6 px apart, so each has a 44 x 44 tap box of its own. The six are one row that does not
          break: where it does not fit beside the label (a phone, either way up) the label sits above it, and no pill drops to a
          row alone (as "5" did). NOT on a phone held sideways: the pickers' column there is 350 px wide and already as tall as
          the screen, six 44 px pills and the label need 400, and the label's own row pushed the last line off the bottom
          (pictured). There the row is as it was: the group dissolves (display: contents) and the pills keep their own widths. */}
      {rules && (
        <div className="flex flex-wrap items-center justify-center gap-1.5" role="radiogroup" aria-label="Money rack">
          <HudText size="caption" alpha={0.5} style={{ fontWeight: 800, letterSpacing: '0.2em' }}>MONEY RACK</HudText>
          <div className="flex items-center gap-1.5 [&>button]:min-w-11 [&>button]:px-0 [@media(orientation:landscape)_and_(max-height:520px)]:contents [@media(orientation:landscape)_and_(max-height:520px)]:[&>button]:min-w-0 [@media(orientation:landscape)_and_(max-height:520px)]:[&>button]:px-3" data-money-rack-pills>
            {[NO_MONEY_RACK, ...Array.from({ length: TP_RACKS }, (_, i) => i)].map((r) => (
              <button key={r} type="button" role="radio" aria-checked={moneyRack === r} onMouseDown={noFocus}
                onClick={(e) => { e.currentTarget.blur(); pickRack(r); }}
                aria-label={r < 0 ? 'No money rack' : `Money rack ${r + 1}`} {...pill(moneyRack === r, HUD_TAP_SLOP_Y)}>
                {r < 0 ? 'OFF' : r + 1}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="max-w-[24rem] text-center" style={{ ...hudType('caption'), color: hudColor('text', 0.55) }}>
        {shot === 'hold-release' ? 'Hold to rise, let go at the top of the green.' : 'One tap when the bar is in the green.'}
        {rules && practice ? ' A no-clock rack first, to learn the window.' : ''}
        {rules && moneyRack >= 0 ? ` Every ball of rack ${moneyRack + 1} is worth 2.` : ''}
        {variant === 'pause' ? ' From the next ball.' : ''}
      </p>
    </div>
  );
}
