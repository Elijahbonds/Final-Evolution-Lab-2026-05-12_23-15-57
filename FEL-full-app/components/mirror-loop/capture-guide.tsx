'use client';

// quality pass 6, item #44: the guided capture set-up on the Quick Screen's camera stage, while the device check is up and before
// the first rep. Behind mirrorLoop.captureGuide (0 = nothing drawn, nothing read). It draws the frame guide (or last time's
// outline, from this page's memory), the four live checks with a warning under each one that fails, and the set-up's trust rating.
//
// IT NEVER BLOCKS THE CAPTURE: it has no button and covers no control (pointer-events: none); the stage's own Continue is
// untouched, whatever the checks say (lib/mirror-loop/captureGuide.ts captureAllowed).
//
// WHAT IT READS, a few times a second: the newest pose frame the page already has; the phone's tilt, when the browser hands it over
// without asking (it never prompts for motion access); and, only with mirrorLoop.capturePixels on, a 32 x 18 grey copy of the
// preview canvas, read and dropped inside the tick. Nothing is stored or sent.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { FramingFrame, FramingView } from '@/lib/mirror/framing';
import {
  LUMA_GRID, OUTLINE_COPY, bodyBox, guideForFrame, lumaFromRgba, matchOutline, matchesOutline, rememberOutline, rememberedOutline,
  type GuideState, type LumaGrid, type Tilt,
} from '@/lib/mirror-loop/captureGuide';
import { COLOR } from '@/lib/design/tokens';
import { captureGuideOn, capturePixelsOn } from '@/lib/mirror-loop/switches';
import { TRUST_WORDS } from '@/lib/screen/copy';

/** How often the guide re-reads the frame. A set-up line that flickers is worse than one that is a beat late. */
export const GUIDE_HZ = 4;
export const GUIDE_COPY = { title: 'Set-up check', trust: 'Set-up trust', notChecked: 'not checked' } as const;
const STATUS_MARK = { ok: '✓', fail: '!', unknown: '–' } as const;
const STATUS_COLOUR = { ok: COLOR.emerald, fail: COLOR.gold, unknown: COLOR.textDim } as const;

/** The guide's markup from a state (the tests render this). */
export function CaptureGuideView({ state, outline, matched }: { state: GuideState; outline: ReturnType<typeof matchOutline>; matched: boolean }) {
  const b = outline.box;
  return (
    <div data-capture-guide data-guide-trust={state.trust} className="pointer-events-none absolute inset-0">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <rect data-guide-outline={outline.fromLast ? 'last' : 'default'} x={b.x0 * 100} y={b.y0 * 100} width={(b.x1 - b.x0) * 100} height={(b.y1 - b.y0) * 100}
          fill="none" stroke={matched ? COLOR.emerald : COLOR.cyan} strokeWidth={0.6} strokeDasharray="3 2" rx={3} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute left-2 right-2 top-2 rounded-xl bg-fel-backdrop-70 px-3 py-2 text-white" role="status" aria-live="polite">
        <p className="text-[14px] font-bold">{GUIDE_COPY.title} · {GUIDE_COPY.trust}: <span data-guide-trust-word>{TRUST_WORDS[state.trust]}</span></p>
        <p className="text-[14px] text-fel-white-80">{matched ? OUTLINE_COPY.matched : outline.line}</p>
        <ul className="mt-1 space-y-0.5">
          {state.checks.map((c) => (
            <li key={c.id} data-guide-check={c.id} data-status={c.status} className="text-[14px] leading-snug">
              <span aria-hidden style={{ color: STATUS_COLOUR[c.status] }}>{STATUS_MARK[c.status]} </span>
              {c.label}{c.status === 'unknown' ? <span className="text-fel-white-60"> ({GUIDE_COPY.notChecked})</span> : null}
              {c.warning ? <span data-guide-warning className="block font-bold text-fel-gold">{c.warning}</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function greyCopy(canvas: HTMLCanvasElement | null, scratch: { c: HTMLCanvasElement | null }): LumaGrid | null {
  try {
    if (!canvas || !canvas.width || !canvas.height) return null;
    scratch.c ??= document.createElement('canvas');
    scratch.c.width = LUMA_GRID.width; scratch.c.height = LUMA_GRID.height;
    const ctx = scratch.c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0, LUMA_GRID.width, LUMA_GRID.height);
    return lumaFromRgba(ctx.getImageData(0, 0, LUMA_GRID.width, LUMA_GRID.height).data, LUMA_GRID.width, LUMA_GRID.height);
  } catch { return null; }
}

export function CaptureGuide({ frameRef, pictureRef, view = 'front' }: {
  /** The newest pose frame the page holds (written by the page's own frame callback). */
  frameRef: RefObject<FramingFrame | null>;
  /** The page's own preview canvas: read only with mirrorLoop.capturePixels on. */
  pictureRef?: RefObject<HTMLCanvasElement | null>;
  view?: FramingView;
}) {
  const on = captureGuideOn();
  const [state, setState] = useState<GuideState | null>(null);
  const [matched, setMatched] = useState(false);
  const tilt = useRef<Tilt | null>(null);
  const scratch = useRef<{ c: HTMLCanvasElement | null }>({ c: null });
  const [outline] = useState(() => matchOutline(rememberedOutline()));
  useEffect(() => {
    if (!on) return;
    const onTilt = (e: DeviceOrientationEvent) => { tilt.current = { beta: e.beta, gamma: e.gamma }; };
    window.addEventListener('deviceorientation', onTilt);
    const timer = setInterval(() => {
      const frame = frameRef.current;
      const grid = capturePixelsOn() ? greyCopy(pictureRef?.current ?? null, scratch.current) : null;
      setState(guideForFrame(frame, view, { tilt: tilt.current, grid }));
      const body = bodyBox(frame);
      setMatched(matchesOutline(body, outline.box));
      if (body) rememberOutline(body);      // this page's memory only: the next run in this visit matches this one
    }, 1000 / GUIDE_HZ);
    return () => { window.removeEventListener('deviceorientation', onTilt); clearInterval(timer); };
  }, [on, frameRef, pictureRef, view, outline]);
  if (!on || !state) return null;
  return <CaptureGuideView state={state} outline={outline} matched={matched} />;
}
