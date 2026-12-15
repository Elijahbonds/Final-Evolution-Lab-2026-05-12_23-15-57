'use client';
// lane/hoops-sound (2026-12-08): the court music on the Last Form Standing bracket (app/play/last-form). The bracket is a menu, not a
// mode, so it plays the bracket's own groove (courtMood.COURT_STYLES.bracket): CALM before the draw, the GROOVE once a bracket is
// live, and the win sting when you are the last form standing. Every rule of the court music holds (courtMood.musicSilence: the
// knob, the age block, the music and sound switches, the soundtrack switched off, the MUSIC slider at 0); the first tap or key
// unlocks the audio, and nothing plays before it.
import { useEffect, useRef } from 'react';
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { CourtMusic } from '@/lib/babylon/audio/court/CourtMusic';
import { COURT_STYLES, courtMusicOn, type MoodLevel } from '@/lib/babylon/audio/court/courtMood';

/** `on` false (the bracket switched off) keeps it silent; `champion` true plays the win sting once the music is running. */
export function useCourtMenuMusic(level: MoodLevel, champion: boolean, on = true): void {
  const ref = useRef<CourtMusic | null>(null);
  useEffect(() => {
    if (!on || !courtMusicOn()) return;
    const music = new CourtMusic({ style: COURT_STYLES.bracket, who: 'bracket' });
    ref.current = music;
    music.setLevel(level);
    let raf = 0;
    const loop = (): void => { music.update(); raf = requestAnimationFrame(loop); };   // a hidden tab stops the frames, and the music with them
    const unlock = (): void => { try { SoundKit.unlock(); } catch { /* no Web Audio */ } };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
      music.dispose();
      ref.current = null;
    };
    // the level and the sting follow below; the music itself lives as long as the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  useEffect(() => { ref.current?.setLevel(level); }, [level]);
  useEffect(() => { if (champion) ref.current?.sting(true); }, [champion]);
}
