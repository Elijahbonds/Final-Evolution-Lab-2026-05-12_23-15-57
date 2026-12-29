'use client';

// MirrorFirstWin — PASSION-5: the ONE step (lib/onboarding/mirrorFirstWin.ts): the existing train first win, three paced breaths.
// Mount sends and stores nothing. The only thing that leaves this page is the existing `first_win` analytics event, once, when
// the breathing ends (the first-party bus, lib/analytics.ts). No camera, no fetch of its own, no storage of its own, no sales link.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { track } from '@/lib/analytics';
import { BREATH_LEAD_SEC, breathAt, breathPhase, breathSeconds } from '@/lib/onboarding/firstWin';
import { FIRST_WIN, FIRST_WIN_COPY as C } from '@/lib/onboarding/mirrorFirstWin';
import { Title } from '@/components/ui/fel/title';
import { KitButton } from '@/components/ui/fel/kit-button';

const BEAT_WORD = { ready: 'Get ready', in: 'Breathe in', hold: 'Hold', out: 'Breathe out', done: 'Done' } as const;

export function MirrorFirstWin() {
  const [t0, setT0] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [done, setDone] = useState(false);
  const fired = useRef(false);
  const total = BREATH_LEAD_SEC + breathSeconds();
  const { rounds, inSec, outSec } = breathPhase().pacer;

  useEffect(() => {
    if (t0 === null) return;
    const id = window.setInterval(() => setNow((Date.now() - t0) / 1000), 100);
    return () => window.clearInterval(id);
  }, [t0]);

  const at = t0 === null ? null : breathAt(now);
  useEffect(() => {
    if (at?.beat === 'done' && !fired.current && t0 !== null) {
      fired.current = true;
      setDone(true);
      track('first_win', { path: 'train', sec: Math.round((Date.now() - t0) / 100) / 10 });
    }
  }, [at?.beat, t0]);

  const scale = !at || at.beat === 'ready' ? 0.55
    : at.beat === 'in' ? 0.55 + 0.45 * (1 - at.left / inSec)
      : at.beat === 'hold' ? 1
        : 0.55 + 0.45 * (at.left / outSec);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-28 text-white" data-mirror-first-win data-first-win-done={done ? 'true' : 'false'}>
      <p className="font-mono text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: FIRST_WIN.accent }}>{C.eyebrow} · about {Math.round(total)} seconds</p>
      <Title className="mt-1">{C.heading}</Title>
      <p className="mt-2 text-[13.5px] leading-snug text-fel-white-70">{C.intro}</p>
      <ol className="mt-3 space-y-1.5">
        {FIRST_WIN.steps.map((s, i) => (
          <li key={s.text} className="flex gap-2 text-[14px] leading-snug text-fel-white-75">
            <span className="font-mono text-[12px] font-bold" style={{ color: FIRST_WIN.accent }}>{i + 1}</span>
            <span>{s.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] leading-snug text-fel-white-60" data-first-win-safety>{C.safety}</p>

      <section className="mt-5 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5" aria-live="polite">
        {done ? (
          <div data-you-did-it>
            <span className="grid h-12 w-12 place-items-center rounded-full" style={{ background: `${FIRST_WIN.accent}22` }}>
              <Check aria-hidden className="h-6 w-6" style={{ color: FIRST_WIN.accent }} strokeWidth={3} />
            </span>
            <p className="fel-heading mt-3 text-2xl font-black">{C.doneTitle}</p>
            <p className="mt-1 text-sm text-fel-white-70">{C.doneLine}</p>
            <Link href={FIRST_WIN.next.href} data-first-win-next className="mt-4 inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-bold text-black" style={{ background: FIRST_WIN.accent }}>{FIRST_WIN.next.label}</Link>
          </div>
        ) : t0 === null ? (
          <KitButton kit="primary" type="button" data-breath-start onClick={() => { setT0(Date.now()); setNow(0); }}
            className="inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-bold text-black" style={{ background: FIRST_WIN.accent }}>
            {C.start} · {Math.round(total)} seconds
          </KitButton>
        ) : (
          <div className="flex flex-col items-center py-2" data-breath={at?.beat}>
            <div className="relative grid h-44 w-44 place-items-center">
              <span aria-hidden className="absolute inset-0 rounded-full border-2 opacity-30" style={{ borderColor: FIRST_WIN.accent }} />
              <span aria-hidden className="absolute inset-0 rounded-full transition-transform duration-100 ease-linear" style={{ background: `${FIRST_WIN.accent}26`, transform: `scale(${scale})` }} />
              <span className="relative text-center">
                <span className="fel-heading block text-xl font-black">{at ? BEAT_WORD[at.beat] : ''}</span>
                <span className="font-mono text-sm text-fel-white-70">{at && at.beat !== 'done' ? Math.ceil(at.left) : ''}</span>
              </span>
            </div>
            <p className="mt-3 font-mono text-[12px] uppercase tracking-wider text-fel-white-60">
              {at && at.round > 0 ? `Breath ${Math.min(at.round, rounds)} of ${rounds}` : `${rounds} breaths`}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
