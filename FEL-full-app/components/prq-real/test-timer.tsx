'use client';
// The clock a test needs: 3-2-1 and a count of seconds, or the shuttle run's beeps (lib/prq-real/shuttle.ts). Sound, a buzz where the phone
// has one, and a big number, so it works from across a floor and with the sound off.
import { useEffect, useRef, useState } from 'react';
import { NUM, TYPE } from '@/lib/design/type';
import { buzz, playTone } from '@/lib/screen/realtime-cues';
import type { Entry } from '@/lib/prq-real/entry';
import { BEEPS } from '@/lib/prq-real/shuttle';
import { QUIET } from './bits';

const LEAD = 3;
const beep = (hz: number, ms: number) => { playTone(hz, ms, 0.4); buzz(ms); };

export function TestTimer({ timer, onRuns }: { timer: NonNullable<Entry['timer']>; onRuns: (runs: number) => void }) {
  const [t, setT] = useState<number | null>(null);   // seconds since the start; under 0 is the 3-2-1
  const [said, setSaid] = useState('');
  const from = useRef(0), last = useRef(0);
  const shuttle = timer.kind === 'shuttle', end = shuttle ? BEEPS[BEEPS.length - 1].at : timer.seconds;
  const running = t !== null;
  const runs = t === null ? 0 : BEEPS.findIndex((b) => b.at > t) === -1 ? BEEPS.length : BEEPS.findIndex((b) => b.at > t);

  useEffect(() => {
    if (!running) return;
    let lock: { release(): Promise<void> } | null = null, on = true;
    // keep the screen awake while it counts; a phone that cannot is told by the page's own steps
    void (navigator as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen').then((l) => { if (on) lock = l; else void l.release(); }).catch(() => {});
    const id = setInterval(() => {
      const s = (performance.now() - from.current) / 1000 - LEAD, was = last.current;
      last.current = s;
      const crossed = (at: number) => was < at && s >= at;
      if (s < 0) { if (Math.floor(s) !== Math.floor(was)) beep(440, 90); }
      else if (crossed(0)) beep(880, 350);
      else if (shuttle) { const b = BEEPS.find((x) => crossed(x.at)); if (b) { beep(b.newLevel ? 990 : 660, b.newLevel ? 420 : 160); if (b.newLevel) setSaid(`Level ${b.level + 1}`); } }
      else if (s < end && s > end - 3.05 && Math.floor(s) !== Math.floor(was)) beep(440, 90);
      if (s >= end) { beep(880, 600); setT(null); setSaid(shuttle ? 'That was the last level.' : 'Time.'); if (shuttle) onRuns(BEEPS.length); return; }
      setT(s);
    }, 50);
    return () => { on = false; clearInterval(id); void lock?.release().catch(() => {}); };
  }, [running, shuttle, end, onRuns]);

  const start = () => { from.current = performance.now(); last.current = -LEAD - 0.01; setSaid(shuttle ? 'Get to the line.' : 'Get ready.'); setT(-LEAD); };
  const stop = () => {
    setT(null);
    if (!shuttle) { setSaid('Stopped.'); return; }
    onRuns(runs);
    setSaid(runs ? `The beeps reached run ${runs}. Take off any line you did not reach in time.` : 'Stopped before the first run.');
  };
  const next = BEEPS[Math.min(runs, BEEPS.length - 1)];
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-fel-backdrop-40 p-5 text-center">
      <p aria-hidden className={`${NUM} text-[88px] leading-none text-white`}>
        {t === null ? (shuttle ? '0' : timer.seconds) : t < 0 ? Math.ceil(-t) : shuttle ? runs : Math.ceil(end - t)}
      </p>
      <p aria-hidden className={`${TYPE.small} text-fel-soft`}>{shuttle ? (t !== null && t >= 0 ? `runs done. Level ${next.level}, next beep in ${Math.max(0, next.at - t).toFixed(1)} s` : 'runs done') : t !== null && t < 0 ? 'Get ready' : 'seconds'}</p>
      <button type="button" className={`${QUIET} min-h-12 min-w-40 justify-center !border-fel-cyan !text-white`} onClick={running ? stop : start}>
        {running ? 'Stop' : shuttle ? 'Start the beeps' : `Start ${timer.seconds} seconds`}
      </button>
      <p role="status" className={`${TYPE.small} min-h-5 text-fel-soft`}>{said}</p>
    </div>
  );
}
