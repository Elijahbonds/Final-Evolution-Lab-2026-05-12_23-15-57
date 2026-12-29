'use client';

// quality pass 30 (wave 8), a loose end of item #44: the one button of the capture guide. On an iPhone the "Phone level" check
// read "not checked", because Safari shares the tilt only after the page asks from inside a tap. This is that tap: a clearly named
// button that makes the browser's own standard request (lib/mirror-loop/levelPermission.ts).
//
// Drawn only by the capture guide (so only with mirrorLoop.captureGuide on), only where the browser needs asking, and only while
// the level check has no reading. IT BLOCKS NOTHING: it sits inside the guide's own box at the top of the stage, the stage's
// Continue is untouched, and saying no (or never tapping it) leaves the check "not checked", which costs no trust.
// Nothing is stored or sent: the tilt is read by the guide on the device and dropped.
import { useState } from 'react';
import { LEVEL_ASK_COPY, askMotion, motionAskNeeded, type MotionAnswer, type MotionWindow } from '@/lib/mirror-loop/levelPermission';

export function LevelAsk({ win, onAnswer }: { /** Tests hand a stand-in for the browser. */ win?: MotionWindow | null; onAnswer?: (a: MotionAnswer) => void }) {
  const [answer, setAnswer] = useState<MotionAnswer | null>(null);
  const needed = win === undefined ? motionAskNeeded() : motionAskNeeded(win);
  if (!needed || answer === 'granted') return null;
  if (answer === 'denied') return <p data-level-ask="denied" className="mt-1 text-[14px] text-fel-white-70">{LEVEL_ASK_COPY.denied}</p>;
  // the browser's request is made inside this tap, before anything is awaited (Safari's rule)
  const ask = () => { void (win === undefined ? askMotion() : askMotion(win)).then((a) => { setAnswer(a); onAnswer?.(a); }); };
  return (
    <div data-level-ask="ask" className="pointer-events-auto mt-1">
      <button type="button" onClick={ask} className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-30 px-3 text-[14px] font-bold text-white">{LEVEL_ASK_COPY.button}</button>
      <p className="mt-0.5 text-[14px] text-fel-white-70">{LEVEL_ASK_COPY.why}</p>
    </div>
  );
}
