'use client';

// lane/made-mp (WORLD-LOCATIONS-SPEC §4e, "the test pad"): on the Studio's mode card, behind `made.testPad` (0: nothing here shows).
// The maker sets how many play (1–6), checks the publish gate's multiplayer test (a seeded bot match with every seat filled must
// finish: publishGate.ts multiplayerGate), and plays the draft on this screen with bots in the other seats and, if they like, a second
// local player (I J K L + Enter, or a second gamepad). Practice only: nothing is posted. The two-tab loopback against a local netd is
// the probe's (scripts/probes/made-mp/), not a button: a lane never runs a server in the Studio.

import { useState } from 'react';
import { Play, Users } from 'lucide-react';
import { modeSeats, PLAYER_LIMITS, type StudioModeDef } from '@/lib/nexus-studio/modeDef';
import { multiplayerGate, type MultiGateResult } from '@/lib/nexus-studio/publishGate';
import { madeTestPadOn } from '@/lib/nexus-studio/madeKnobs';
import { MadeGamePlay } from './made-game-play';
import { C } from './ui';

export function MadeTestPad({ mode, patch }: { mode: StudioModeDef; patch: (p: Partial<Omit<StudioModeDef, 'id' | 'kind' | 'version'>>) => void }) {
  const [gate, setGate] = useState<MultiGateResult | null>(null);
  const [playing, setPlaying] = useState(false);
  if (!madeTestPadOn()) return null;
  const seats = modeSeats(mode);
  return (
    <div className="mt-2 border-t pt-2" style={{ borderColor: C.line }} data-testid="made-test-pad">
      <label className="flex items-center gap-2 text-[12px]" style={{ color: C.text }}>
        <Users className="h-3.5 w-3.5" aria-hidden /> Players
        <select value={seats.max} className="rounded border bg-transparent px-1 py-0.5" style={{ borderColor: C.line }}
          onChange={(e) => { const max = Number(e.target.value); patch({ players: max > 1 ? { min: 1, max } : undefined }); setGate(null); }}>
          {Array.from({ length: PLAYER_LIMITS.players[1] }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? '1 (solo)' : `up to ${n}`}</option>)}
        </select>
      </label>
      {seats.multiplayer && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setGate(multiplayerGate(mode))} className="flex min-h-10 items-center gap-1 rounded-md border px-3 text-[12px]" style={{ borderColor: C.line, color: C.text }} data-testid="made-gate">
            <Play className="h-3.5 w-3.5" aria-hidden /> Bot match, every seat
          </button>
          <button type="button" onClick={() => setPlaying(true)} className="flex min-h-10 items-center gap-1 rounded-md border px-3 text-[12px]" style={{ borderColor: C.line, color: C.text }} data-testid="made-pad-play">
            Play on the test pad
          </button>
        </div>
      )}
      {gate && (
        <p className="mt-1 text-[12px]" role="status" style={{ color: gate.ok ? C.emerald : C.gold }} data-testid="made-gate-result">
          {gate.ok ? `A bot match with all ${gate.seats} seats played to its end: ready for the publish check.` : gate.problems.join(' ')}
        </p>
      )}
      {playing && (
        <div className="fixed inset-0 z-[80]">
          <MadeGamePlay def={mode} ver={1} title={mode.name} maker={null} />
          <button type="button" onClick={() => setPlaying(false)} className="fixed right-3 top-12 z-[90] rounded-full border border-fel-wire-20 bg-fel-backdrop-70 px-3 py-1 text-[12px] text-white">Close</button>
        </div>
      )}
    </div>
  );
}
