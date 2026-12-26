'use client';

// THE SHARED PAUSE SHEET (lane/fel-quality-phase1, quality plan #6; knob ui.pauseSheet, lib/ui/pauseSheet.ts). One in-house sheet for a
// paused game: Resume / Restart / Quit to games. BootSplash draws it in place of the tap-to-resume layer for the modes on the list.
//   Resume   the host's own START press (what the tap-to-resume layer sent): the harness resumes on it.
//   Restart  the shell's restart (GameShell hands it down through PauseActionsContext: the same remount PLAY AGAIN does). A host
//            mounted outside a shell reloads the page.
//   Quit     the shell's way out (its leave link: the games shelf, or the place the player came from). Outside a shell: /play.
// While it is up, keys are the sheet's: Escape resumes, and Enter / Space press the focused button without the game reading them as
// "any key resumes" (the capture-phase guard guest-dunk-shell uses). Keyups pass, so a key held at the pause is still let go.
import { createContext, useContext, useEffect, useRef } from 'react';
import { PAUSE_SHEET_COPY, PAUSE_QUIT_HREF } from '@/lib/ui/pauseSheet';

export interface PauseActions { restart: () => void; quit: () => void }
/** What the page's shell offers a paused game. Null outside a shell. */
export const PauseActionsContext = createContext<PauseActions | null>(null);

/** The actions with no shell above: reload to restart, the games shelf to quit. */
export function fallbackPauseActions(w: Pick<Window, 'location'> = window): PauseActions {
  return { restart: () => w.location.reload(), quit: () => w.location.assign(PAUSE_QUIT_HREF) };
}

const BTN = 'min-h-[48px] w-full rounded-xl border px-4 text-base font-black tracking-wide transition-colors';

export function PauseSheet({ onResume, actions }: { onResume: () => void; actions?: PauseActions | null }) {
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
