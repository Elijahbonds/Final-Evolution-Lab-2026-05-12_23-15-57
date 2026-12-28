// QUALITY-P3, moment text (owner 2026-12-28: "One rule: cyan call, green success, yellow points", always on a plate). One page, no
// game running: each row is one line a mode really says, drawn the way that mode drew it BEFORE the rule (its own tone, its plate
// on or off: `Old` below is the old HudBanner's styling, kept here only to picture it) beside the kit's HudBanner today.
// `#moments?court=sand|night|gym&set=a|b` picks the court sample behind it (the three the contrast guard uses) and the half.
// Dev rig only; nothing in the app imports it.
import { HUD_PLATE, HudBanner, HudFrame, hudColor, hudTextColor, hudType, type HudSize, type HudTone } from '@/components/games/tv-hud';

const COURT: Record<string, string> = { sand: 'rgb(207,182,152)', night: 'rgb(15,24,33)', gym: 'rgb(234,222,197)' };

/** [mode, the line, the tone the host asked for, whether it had a plate, the size] */
type Row = [string, string, HudTone, boolean, HudSize?];
export const MOMENT_ROWS: Record<string, Row[]> = {
  a: [
    ['Ones / Threes', 'POSTERIZED — AND ONE!', 'you', false], ['Ones / Threes', 'SWISH +3', 'you', false], ['Ones / Threes', 'GREEN!', 'you', false],
    ['Dunk duel', 'PASS TO PLAYER 2', 'you', false], ['Duel', 'PERFECT PARRY!', 'you', false, 'hero'], ['Fighters', 'GUARD BREAK!', 'you', false],
    ['Downtown', 'MISS', 'text', true], ['Downtown', 'MONEY BALL +2', 'you', true], ['Spot the Scene', 'P1 CORRECT +100', 'text', true, 'hero'],
  ],
  b: [
    ['Football', 'TOUCHDOWN!', 'score', true], ['Free Run', 'OUT OF TIME · 3200', 'score', true], ['Kart', 'WRONG WAY', 'score', true], ['Planes', 'LOW AND FAST', 'score', true],
    ['Karate run', 'WAVE 2', 'good', true], ['Karate run', 'WAVE 2 CLEAR · 9 DOWN', 'good', true], ['Boards', 'ROCK! -50', 'good', true], ['Boards', 'BARRELED! +500', 'good', true],
    ['Timing games', 'STRIKE!', 'good', true], ['Timing games', 'SPRING ▲', 'good', true],
  ],
};

function Old({ text, tone, plate, size = 'banner' }: { text: string; tone: HudTone; plate: boolean; size?: HudSize }) {
  return (
    <span className="inline-block max-w-full" style={{
      ...hudType(size), color: hudTextColor(tone),
      ...(plate ? { background: HUD_PLATE.background, border: `1px solid ${hudColor(tone, 0.45)}`, borderRadius: HUD_PLATE.radius + 2, boxShadow: `0 0 18px ${hudColor(tone, 0.28)}, ${HUD_PLATE.shadow}`, padding: '0.18em 0.6em 0.12em' } : {}),
    }}>{text}</span>
  );
}

export function MomentsFixture() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const court = q.get('court') ?? 'sand'; const rows = MOMENT_ROWS[q.get('set') ?? 'a'] ?? MOMENT_ROWS.a;
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden" style={{ background: COURT[court] ?? COURT.sand }}>
      <HudFrame>
        <div className="absolute inset-0 flex flex-col justify-center gap-3 px-2 font-display">
          <div className="grid grid-cols-2 gap-2 text-center text-[12px] font-bold uppercase tracking-widest" style={{ color: court === 'night' ? '#fff' : '#000' }}><span>before</span><span>after</span></div>
          {rows.map(([mode, text, tone, plate, size], i) => (
            <div key={i} className="grid grid-cols-2 items-center gap-2 text-center" data-moment-row={mode}>
              <div className="flex flex-col items-center"><Old text={text} tone={tone} plate={plate} size={size === 'hero' ? 'banner' : size} /></div>
              <HudBanner flow text={text} size={size === 'hero' ? 'banner' : size} />
              <div className="col-span-2 -mt-1 text-[12px] font-semibold" style={{ color: court === 'night' ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)' }}>{mode}</div>
            </div>
          ))}
        </div>
      </HudFrame>
    </div>
  );
}
