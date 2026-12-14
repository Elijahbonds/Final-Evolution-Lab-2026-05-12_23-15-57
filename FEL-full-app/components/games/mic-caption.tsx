'use client';
// THE MIC on screen (2026-09-24): the lower third for what the court's MC (or the sidekick, or a player) just said, and the
// switch for the voice. The mode sets `mic` / `micWho` through ModeMic; the words show whether or not the voice plays (muted,
// no audio, a bank that never arrived), and the harness's caption bus reads `mic` out to screen readers.
import { useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Captions, Mic, MicOff, SlidersHorizontal } from 'lucide-react';
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { VoiceKit } from '@/lib/babylon/audio/mic/VoiceKit';
import { VolumeMixer } from '@/lib/audio/ui/VolumeMixer';
import { HUD_FONT_CLASS, HUD_PLATE, HudText, hudColor, hudType } from './tv-hud';
import { readCcPref, showMicCaption, writeCcPref } from '@/lib/babylon/ui/micSubtitles';
import { touchTargets44 } from '@/lib/ui/touchTargets';   // improve-screens phase 6 (ui.touchTargets44)
import { InSlot } from './hud-zones';   // look-screens A2 (ui.hudZonesUpright): on an upright phone the switches live in the "⋯" menu
import { courtShowLive, pbpLevel, setPbpLevel, subscribeCourtShowLive } from '@/lib/audio/pbpLevel';   // lane/hoops-sound: the MUSIC and PLAY-BY-PLAY rows

// hoops-p08 (2026-11-12): THE PLAYER'S SUBTITLE SWITCH (the CC chip beside MC), one store so the chip and the caption agree.
const ccListeners = new Set<() => void>();
let ccValue: boolean | null = null;
const ccGet = (): boolean => (ccValue ??= readCcPref());
const ccSet = (on: boolean): void => { ccValue = on; writeCcPref(on); for (const l of ccListeners) l(); };
const ccSub = (l: () => void): (() => void) => { ccListeners.add(l); return () => { ccListeners.delete(l); }; };
export function useCaptionsOn(): boolean { return useSyncExternalStore(ccSub, ccGet, () => false); }

/** `voiced` (hoops-p08): the host's `hud.micVoiced` — the line's audio started. A voiced line shows no subtitle unless the player turned
 *  subtitles on (CC) or the `hud.mcSubsWithVoice` knob is 1 (as before); a line with no audio always shows. Hosts that do not pass it
 *  (the dance room) draw every line, as before. */
export function MicCaption({ text, who, className = 'bottom-[14%]', flow = false, voiced = false }: { text: unknown; who: unknown; className?: string; /** In the flow of a parent column (the dunk host's bottom stack) instead of a layer of its own at `className`. */ flow?: boolean; voiced?: unknown }) {
  const cc = useCaptionsOn();
  const line = typeof text === 'string' ? text : '';
  if (!line || !showMicCaption(voiced === true, cc)) return null;
  const name = typeof who === 'string' ? who : '';
  return (
    <div data-mic-caption className={`pointer-events-none ${flow ? 'relative flex w-full' : `absolute inset-x-0 ${className}`} z-10 flex justify-center px-4 ${HUD_FONT_CLASS}`} aria-hidden>
      {/* data-mic-line: on a sideways screen the line may run wider (app/game-surface.css, console view) — at 560 px it
          wrapped to two lines and, zoomed for a TV, the box sat across the dunker's legs */}
      <div data-mic-line className="max-w-[min(92vw,560px)] px-3 py-1.5 text-center"
        style={{ background: HUD_PLATE.background, border: HUD_PLATE.border, borderRadius: HUD_PLATE.radius, boxShadow: HUD_PLATE.shadow }}>
        {name && <HudText size="caption" tone="you" className="mr-2 align-middle uppercase tracking-[0.18em]" style={{ fontWeight: 800 }}>{name}</HudText>}
        <HudText size="value" tone="score" className="align-middle uppercase italic" style={{ fontWeight: 800 }}>{line}</HudText>
      </div>
    </div>
  );
}

/** The MC's voice on or off (kept across sessions). Off stops what is playing; the captions stay.
 *  VOICEOVER (2026-10-06): and a MIX button beside it: the voice level and the output (phone speaker / TV / headphones), the
 *  same controls the dance room and the Academy show (lib/audio/ui/VolumeMixer.tsx), so a hoops player can find them mid-game. */
export function MicToggle(props: { className?: string; flow?: boolean; /** hoops-p08: the CC chip (on its own row under MIX / MC, so the row keeps its width) */ cc?: boolean }) {
  // look-screens A2 (lib/ui/hudZones.ts): on an upright phone the MIX / MC / CC switches are read between plays, not during one,
  // so they sit in the shell's "⋯" menu (the same buttons, 44 px tall there) instead of over the court. Anywhere else, and with
  // no menu to hold them (ui.compactGameHeader 0), they stay exactly where each host put them.
  return <InSlot name="menu" fallback={<MicSwitches {...props} />}><MicSwitches {...props} menu /></InSlot>;
}

function MicSwitches({ className = 'right-3 top-[18%]', flow = false, cc = true, menu = false }: { className?: string; flow?: boolean; cc?: boolean; menu?: boolean }) {
  const [on, setOn] = useState(() => SoundKit.voiceOn);
  const [mix, setMix] = useState(false);
  const ccOn = useCaptionsOn();
  const show = useSyncExternalStore(subscribeCourtShowLive, courtShowLive, courtShowLive);   // lane/hoops-sound
  const flip = () => {
    const next = !on;
    SoundKit.setVoice(next); setOn(next);
    if (!next) VoiceKit.stopAll(0.1);
  };
  const chip = 'pointer-events-auto flex items-center gap-1 rounded-full px-2 py-1 uppercase tracking-widest';
  const chipStyle = (alpha: number) => ({ ...hudType('caption'), background: 'rgba(0, 0, 0, 0.5)', color: hudColor('text', alpha) });
  // hoops-followups (2026-11-19): the chips are drawn 22 px tall, half the 44 px tap rule (measured in play on /play/onevone and
  // /play/threevthree: MIX 48.8 x 21.8, MC 45.4 x 21.8, CC 44.4 x 21.8). Each BUTTON is now a see-through box at least 44 px tall with
  // the chip drawn inside it exactly as before; the MIX / MC row's boxes reach up and the CC row's reach down, so nothing on screen
  // moves and the two rows' boxes do not overlap. In `flow` (the dunk host's stack) a box would reach into its neighbours: as before.
  // improve-screens phase 6 (ui.touchTargets44 1): in `flow` too. Measured on /play/dunk, 390 x 844: MIX 49 x 22, MC 45 x 22, CC 44 x 22.
  // The stack's neighbour above the MIX / MC row is the HYPE meter (not a tap target) and nothing sits under the CC row, so the boxes
  // reach over no other button (scripts/probes/improve-screens/touch.mts checks every pair of targets for overlap). 0 = as before.
  const tall = !menu && (!flow || touchTargets44());
  const chipButton = (row: 'top' | 'bottom', alpha: number, props: ButtonHTMLAttributes<HTMLButtonElement> & { 'data-qa'?: string }, children: ReactNode) => (
    <button type="button" {...props}
      className={tall ? `pointer-events-auto flex min-h-[44px] bg-transparent p-0 ${row === 'top' ? '-mt-[22px] items-end' : '-mb-[22px] items-start'}` : menu ? `${chip} min-h-[44px]` : chip}
      style={tall ? undefined : chipStyle(alpha)}>
      {tall ? <span className={chip} style={chipStyle(alpha)}>{children}</span> : children}
    </button>
  );
  return (
    // `flow`: in the flow of a parent column (the dunk host's right-hand stack) instead of a corner of its own
    <div data-mic-switches={menu ? 'menu' : undefined} className={menu ? `pointer-events-auto flex flex-col items-start gap-1 ${HUD_FONT_CLASS}` : `pointer-events-none ${flow ? 'relative' : `absolute ${className}`} z-20 flex flex-col items-end gap-1 ${HUD_FONT_CLASS}`}>
      <div className="flex items-center gap-1">
        {/* a mouse click must not leave focus on the button: Space is SHOOT/JUMP, and a focused button answers its keyup with a click */}
        {chipButton('top', mix ? 0.9 : 0.6, {
          onClick: (e) => { setMix((m) => !m); e.currentTarget.blur(); }, onMouseDown: (e) => e.preventDefault(), onPointerDown: (e) => e.stopPropagation(),
          'aria-label': mix ? 'Close the sound mix' : 'Open the sound mix', 'aria-expanded': mix, 'data-qa': 'mic-mix',
        }, <><SlidersHorizontal className="h-3 w-3" />MIX</>)}
        {chipButton('top', on ? 0.8 : 0.4, {
          onClick: (e) => { flip(); e.currentTarget.blur(); }, onMouseDown: (e) => e.preventDefault(), onPointerDown: (e) => e.stopPropagation(),
          'aria-label': on ? 'Turn the announcer off' : 'Turn the announcer on', 'aria-pressed': on,
        }, <>{on ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}MC</>)}
      </div>
      {cc && (
        <div className="flex items-center gap-1">
          {/* hoops-p08: subtitles for the MC while his voice is on (off by default: the voice carries the line; with the voice off the
              words always show) */}
          {chipButton('bottom', ccOn ? 0.8 : 0.4, {
            onClick: (e) => { ccSet(!ccOn); e.currentTarget.blur(); }, onMouseDown: (e) => e.preventDefault(), onPointerDown: (e) => e.stopPropagation(),
            'aria-label': ccOn ? 'Turn the announcer subtitles off' : 'Turn the announcer subtitles on', 'aria-pressed': ccOn, 'data-qa': 'mic-cc',
          }, <><Captions className="h-3 w-3" />CC</>)}
        </div>
      )}
      {mix && (
        // a slider keeps focus after a drag, and the arrow keys would then move it instead of the player: hand focus back on release
        <div className="pointer-events-auto rounded-lg bg-black/75 px-3 py-2 shadow-lg" style={{ width: 240 }}
          onPointerDown={(e) => e.stopPropagation()} onPointerUp={() => { const a = document.activeElement; if (a instanceof HTMLElement) a.blur(); }}>
          <VolumeMixer buses={show.music ? ['music', 'voice', 'sfx'] : ['voice', 'sfx']} />
          {show.pbp && <PbpLevelRow />}
        </div>
      )}
    </div>
  );
}

/** lane/hoops-sound: the play-by-play booth's own level, under the VOICE slider (lib/audio/pbpLevel.ts). Styled as VolumeMixer's rows. */
function PbpLevelRow() {
  const [v, setV] = useState(() => pbpLevel());
  return (
    <label title="the play-by-play booth, on top of VOICE" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontFamily: 'ui-monospace, monospace', fontSize: 12, color: '#fff' }}>
      <span style={{ width: 48, letterSpacing: '0.06em', opacity: 0.85, fontWeight: 700, lineHeight: 1.1 }}>PLAY BY PLAY</span>
      <input type="range" min={0} max={100} step={1} value={Math.round(v * 100)} aria-label="Play-by-play volume" data-qa="volume-pbp"
        onChange={(e) => setV(setPbpLevel(Number(e.target.value) / 100))} style={{ flex: 1, minWidth: 80 }} />
      <span style={{ width: 34, textAlign: 'right', opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>{Math.round(v * 100)}%</span>
    </label>
  );
}
