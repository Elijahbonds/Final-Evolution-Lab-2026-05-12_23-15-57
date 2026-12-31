'use client';

// THE SHARED PAUSE SHEET (lane/fel-quality-phase1, quality plan #6; knob ui.pauseSheet, lib/ui/pauseSheet.ts). One in-house sheet for a
// paused game: Resume / Restart / Quit to games. BootSplash draws it in place of the tap-to-resume layer for the modes on the list.
//   Resume   the host's own START press (what the tap-to-resume layer sent): the harness resumes on it.
//   Restart  the shell's restart (GameShell hands it down through PauseActionsContext: the same remount PLAY AGAIN does). A host
//            mounted outside a shell reloads the page.
//   Quit     the shell's way out (its leave link: the games shelf, or the place the player came from). Outside a shell: /play.
// While it is up, keys are the sheet's: Escape resumes, and Enter / Space press the focused button without the game reading them as
// "any key resumes" (the capture-phase guard guest-dunk-shell uses). Keyups pass, so a key held at the pause is still let go.
//
// QUALITY-PLAN phase 3 (2026-12-26; knob ui.inGameKit, lib/ui/inGameKit.ts): given `kit`, the same sheet — the same three choices, the
// same words, the same key rule — is drawn with the in-game kit (tv-hud/kit.tsx): the mode's name in the mode's colour over the title
// (the start card's language), the kit's buttons, how this device or the body resumes, and the mode's CONTROLS under the choices in
// ONE face (the tap-to-resume layer drew them in the typewriter face, with every line over 12 words in the reading face). The controls
// scroll inside the card, so no line is cut off and Resume never leaves the screen. Without `kit` it is exactly the sheet above.
import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { PAUSE_SHEET_COPY, PAUSE_QUIT_HREF } from '@/lib/ui/pauseSheet';
import { sessionStore } from '@/lib/babylon/core/sessionStore';
import { detectDevice } from '@/lib/ui/controlsScreen';
import { detectPadFamily } from '@/lib/input/padLabels';
import { v2PauseGlassProps } from '@/lib/ui/visualV2Glass';
import { ControlsPanel } from './controls-panel';
import { HandsUpRing, pauseHowLine, pausedLine } from './paused-layer';
import { HudButton, HudSheet } from './tv-hud';

export interface PauseActions { restart: () => void; quit: () => void }
/** What the page's shell offers a paused game. Null outside a shell. */
export const PauseActionsContext = createContext<PauseActions | null>(null);

/** The actions with no shell above: reload to restart, the games shelf to quit. */
export function fallbackPauseActions(w: Pick<Window, 'location'> = window): PauseActions {
  return { restart: () => w.location.reload(), quit: () => w.location.assign(PAUSE_QUIT_HREF) };
}

const BTN = 'min-h-[48px] w-full rounded-xl border px-4 text-base font-black tracking-wide transition-colors';

/** What the kit's sheet needs from the card that draws it: the mode (its controls), its name and its colour (the start card's title). */
export interface PauseSheetKit { modeId: string; title: string; accent: string; hint?: string; /** A host's own pause setting, above the controls. */ extra?: ReactNode; /** The sheet covers the screen, not the stage (a stage shorter than the sheet). */ screen?: boolean }

/** The CONTROLS panel inside the kit's sheet: no box of its own (the sheet is the card), full width, and one face — the reading face —
 *  at one size for every how-to line (16 px: READABLE's size for a line over 12 words, so no line is under its rule), and the button
 *  names in the app's one cyan (the panel's own is a second, greener cyan, pinned by tests/every-screen/phase7). */
// max-[479px] (pictured 2026-12-27, the skateboard at 390 px): the button table is two pairs a row, and a long name (RIGHT PAD FLICK)
// pushed the last column off the sheet's edge. On a narrow phone it is one pair a row; the sheet scrolls, nothing is cut.
export const KIT_CONTROLS_CLASS = '!w-full !max-h-none !overflow-visible !rounded-none !border-0 !bg-transparent !p-0 [&_.font-mono]:font-sans [&_[data-controls-rows]>span>span:first-child]:text-fel-cyan [&_[data-controls-lines]>span]:text-[16px] [&_[data-controls-lines]>span]:leading-snug max-[479px]:[&_[data-controls-rows]]:!grid-cols-[auto_1fr]';

/** How this device resumes (a pad's or the keyboard's own button), and the body's line while the camera is on. Read after mount. */
function KitResumeLines() {
  const view = useSyncExternalStore(sessionStore.subscribe, sessionStore.view, sessionStore.view);
  const line = pausedLine(view);
  const [how, setHow] = useState<string | null>(null);
  useEffect(() => {
    const read = (): void => setHow(pauseHowLine({ padFamily: detectPadFamily(), touch: detectDevice() === 'touch' }));
    read();
    window.addEventListener('gamepadconnected', read);
    window.addEventListener('gamepaddisconnected', read);
    return () => { window.removeEventListener('gamepadconnected', read); window.removeEventListener('gamepaddisconnected', read); };
  }, []);
  if (!how && !line) return null;
  return (
    <>
      {how && <span data-pause-device-line>{how}</span>}
      {line && <span className="flex min-h-[18px] items-center gap-2">{line.ring && <HandsUpRing progress={view.handsUp01} />}<span>{line.text}</span></span>}
    </>
  );
}

export function PauseSheet({ onResume, actions, kit }: { onResume: () => void; actions?: PauseActions | null; kit?: PauseSheetKit }) {
  const fromShell = useContext(PauseActionsContext);
  const act = actions ?? fromShell;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onResume();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onResume]);
  const restart = () => (act ?? fallbackPauseActions()).restart();
  const quit = () => (act ?? fallbackPauseActions()).quit();
  if (kit) {
    return (
      <HudSheet data-pause-sheet {...v2PauseGlassProps(kit.modeId)} label={PAUSE_SHEET_COPY.title} title={PAUSE_SHEET_COPY.title} eyebrow={kit.title} accent={kit.accent} screen={kit.screen}
        footer={<KitResumeLines />}
        aside={<>
          {kit.extra != null && kit.extra !== false && <div data-pause-extra className="mb-3 flex shrink-0 flex-col items-center border-b border-fel-line pb-3">{kit.extra}</div>}
          <ControlsPanel modeId={kit.modeId} hint={kit.hint} chooser={false} className={KIT_CONTROLS_CLASS} />
        </>}>
        <HudButton ref={first} kind="primary" data-pause-action="resume" onClick={onResume}>{PAUSE_SHEET_COPY.resume}</HudButton>
        <HudButton kind="secondary" data-pause-action="restart" onClick={restart}>{PAUSE_SHEET_COPY.restart}</HudButton>
        <HudButton kind="quiet" data-pause-action="quit" onClick={quit}>{PAUSE_SHEET_COPY.quit}</HudButton>
      </HudSheet>
    );
  }
  return (
    <div data-pause-sheet className="absolute inset-0 z-40 flex items-center justify-center bg-fel-backdrop-70 p-4">
      <div role="dialog" aria-modal="true" aria-label={PAUSE_SHEET_COPY.title}
        className="flex w-full max-w-xs flex-col items-stretch gap-3 rounded-2xl border border-fel-wire-15 bg-black/85 p-5 text-center text-white shadow-2xl backdrop-blur">
        <p className="fel-heading text-2xl font-bold">{PAUSE_SHEET_COPY.title}</p>
        <button ref={first} type="button" data-pause-action="resume" onClick={onResume}
          className={`${BTN} border-[#00E5FF] bg-[#00E5FF] text-black hover:bg-[#00E5FF]/90`}>{PAUSE_SHEET_COPY.resume}</button>
        <button type="button" data-pause-action="restart" onClick={restart}
          className={`${BTN} border-fel-wire-30 bg-white/10 text-white hover:bg-white/20`}>{PAUSE_SHEET_COPY.restart}</button>
        <button type="button" data-pause-action="quit" onClick={quit}
          className={`${BTN} border-fel-wire-30 bg-transparent text-white/85 hover:bg-fel-wash-10`}>{PAUSE_SHEET_COPY.quit}</button>
      </div>
    </div>
  );
}
