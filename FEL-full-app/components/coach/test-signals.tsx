'use client';
// What the athletes' tests and planned sessions did, on the attention board (prq.coachSignals; lib/prq-real/coachSignals.ts writes every word). One
// row an athlete, two lines at most. It never holds the board up: until it answers, or if it cannot, there is nothing here.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarCheck, RotateCcw } from 'lucide-react';
import { TYPE } from '@/lib/design/type';
import type { SignalKind, SignalRow } from '@/lib/prq-real/coachSignals';
import { prqCoachSignalsOn } from '@/lib/prq-real/knob';

export interface Signals { rows: SignalRow[]; more: number }
const LOOK: Record<SignalKind, { Icon: typeof ArrowUp; tone: string; word: string }> = {
  better: { Icon: ArrowUp, tone: 'text-fel-emerald', word: 'Up' }, lower: { Icon: ArrowDown, tone: 'text-fel-gold', word: 'Down' },
  done: { Icon: CalendarCheck, tone: 'text-fel-emerald', word: 'Done' }, due: { Icon: RotateCcw, tone: 'text-fel-cyan', word: 'Due' },
};

export function useTestSignals(): Signals | null {
  const [s, setS] = useState<Signals | null>(null);
  useEffect(() => {
    if (!prqCoachSignalsOn()) return;
    let on = true;
    fetch('/api/coach/test-signals').then((r) => (r.ok ? r.json() : null)).then((d: Signals | null) => { if (on && Array.isArray(d?.rows)) setS(d); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return s;
}

export function TestSignals({ signals }: { signals: Signals | null }) {
  if (!signals?.rows.length) return null;
  return (
    <div className="mt-4" data-test-signals>
      <h3 className={`${TYPE.small} font-bold text-white`}>Tests and planned sessions</h3>
      <ul className="mt-2 space-y-2">
        {signals.rows.map((r) => (
          <li key={r.clientId} className="rounded-lg bg-fel-wash-5 px-3 py-2.5">
            <p className={`${TYPE.small} break-words font-bold text-white`}>{r.name}</p>
            <ul className="mt-1 space-y-1.5">
              {r.signals.map((s, i) => {
                const { Icon, tone, word } = LOOK[s.kind];
                return (
                  <li key={i} className="flex items-start gap-2" data-signal={s.kind}>
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-label={word} role="img" />
                    <span className={`${TYPE.small} min-w-0 text-fel-soft`}>{s.line} <span className="text-white">{s.action}</span></span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      {signals.more > 0 && <p className={`${TYPE.small} mt-2 text-fel-dim`}>And {signals.more} more.</p>}
    </div>
  );
}
