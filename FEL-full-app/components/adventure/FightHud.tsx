'use client';
// Quality pass 17 (advWin.hud, ships 0: nothing is published and this draws nothing). The win conditions' rows in the fight
// HUD's column: the player's posture, the target's aura and posture, the ring edge, and how a fight ended. The values come
// from lib/babylon/adventure/combat/hud.ts. Colour is never the only sign: every state has a word. Not seen on a screen:
// how it reads at 390 px is unchecked.

import type { WinHud } from '@/lib/babylon/adventure/combat/hud';

type Hud = Readonly<Record<string, unknown>>;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (v: number): string => `${Math.max(0, Math.min(100, Math.round(v)))}%`;

const EDGE: Readonly<Record<1 | 2, string>> = { 1: 'NEAR THE RING EDGE', 2: 'AT THE RING EDGE · STEP BACK IN' };

/** Is there anything of the win conditions to draw? False for every HUD while advWin.hud is 0. */
export function winExtrasOn(hud: Hud): boolean {
  const h = hud as WinHud;
  return num(h.posture) !== null || num(h.foePosture) !== null || num(h.foeAuraMax) !== null || !!h.ringEdge || !!h.winLine;
}

/** The rows (a pure render of the published values, for the tests too). */
export function WinExtras({ hud }: { hud: Hud }) {
  if (!winExtrasOn(hud)) return null;
  const h = hud as WinHud;
  const mine = num(h.posture), foe = num(h.foePosture), auraMax = num(h.foeAuraMax), aura = num(h.foeAura) ?? 0;
  return (
    <div className="space-y-1" data-testid="fight-win">
      {mine !== null && (
        <div className="flex items-center gap-1.5" data-testid="fight-posture">
          <span className="w-16 text-[12px] font-bold text-fel-white-70">POSTURE</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded bg-fel-wash-15">
            <div className={`absolute inset-y-0 left-0 ${h.postureOpen ? 'bg-fel-crimson' : 'bg-fel-gold'}`} style={{ width: h.postureOpen ? '100%' : pct(mine) }} />
          </div>
          <span className="w-12 text-right text-[12px] font-bold text-fel-white-80">{h.postureOpen ? 'OPEN' : pct(mine)}</span>
        </div>
      )}
      {auraMax !== null && auraMax > 0 && (
        <div className="flex items-center gap-1.5" data-testid="fight-aura">
          <span className="w-16 text-[12px] font-bold text-fel-white-70">AURA</span>
          <div className="flex flex-1 gap-0.5" aria-hidden>
            {Array.from({ length: auraMax }, (_, i) => (
              <span key={i} data-testid="fight-aura-pip" data-full={i < aura ? '1' : '0'} className={`h-2 flex-1 rounded-sm ${i < aura ? 'bg-fel-cyan' : 'bg-fel-wash-15'}`} />
            ))}
          </div>
          <span className="w-12 text-right text-[12px] font-bold text-fel-white-80">{aura > 0 ? `${aura}/${auraMax}` : 'BROKEN'}</span>
        </div>
      )}
      {foe !== null && (
        <div className="flex items-center gap-1.5" data-testid="fight-foe-posture">
          <div className="relative h-1 flex-1 overflow-hidden rounded bg-fel-wash-15">
            <div className={`absolute inset-y-0 left-0 ${h.foeOpen ? 'bg-fel-crimson' : 'bg-fel-gold'}`} style={{ width: h.foeOpen ? '100%' : pct(foe) }} />
          </div>
          <span className="text-right text-[12px] font-bold text-fel-white-80">{h.foeOpen ? 'OPEN' : `POSTURE ${pct(foe)}`}</span>
        </div>
      )}
      {!!h.ringEdge && <p role="status" className="text-[12px] font-bold text-fel-gold" data-testid="fight-ring-edge">{EDGE[h.ringEdge]}</p>}
      {!!h.winLine && <p role="status" className="text-[12px] font-bold text-fel-text" data-testid="fight-result">{h.winLine}</p>}
    </div>
  );
}
