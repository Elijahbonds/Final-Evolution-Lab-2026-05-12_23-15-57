// QUALITY-P3: the in-game kit on one page, with no game running (no GL: quick to picture at three sizes). Dev rig only; nothing in
// the app imports it. `#kit?show=pause&mode=onevone&feel=ui.inGameKit:1` draws the real SplashCard in that phase over a court-coloured
// backdrop (the bright sand and the deep shade the contrast guard uses); show = pause | countdown | go | parts.
import { SplashCard } from '@/components/games/boot-splash';
import { HudButton, HudChip, HudCountdown, HudFrame, HudLine, HudText, HudTopBar, HUD_TEXT_ALPHA, ScoreValue, Scorebug } from '@/components/games/tv-hud';

const TITLES: Record<string, string> = { onevone: 'ONES', threevthree: 'THREES', threepoint: 'DOWNTOWN', dunk: 'FLIGHT NIGHT', karate: 'KARATE' };

export function KitFixture() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const show = q.get('show') ?? 'pause'; const mode = q.get('mode') ?? 'onevone';
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black">
      {/* the court: sunlit sand over deep shade (lib: components/games/tv-hud/kit.test.tsx's two samples) */}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgb(207,182,152) 0%, rgb(207,182,152) 45%, rgb(60,90,110) 60%, rgb(15,24,33) 100%)' }} />
      <HudFrame>
        <HudTopBar align="center">
          <Scorebug>
            <ScoreValue value={7} size="stat" />
            <HudText size="stat" alpha={HUD_TEXT_ALPHA.faint}>–</HudText>
            <ScoreValue value={5} size="stat" />
          </Scorebug>
          <HudChip tone="score" size="body">TO 11</HudChip>
        </HudTopBar>
        <HudLine text="Hold SHOOT, let go at the top" className="bottom-16" />
      </HudFrame>
      {show === 'parts' && (
        <div className="absolute inset-x-0 top-24 flex flex-col items-center gap-3 px-6">
          <HudButton kind="primary">Resume</HudButton>
          <HudButton kind="secondary">Restart</HudButton>
          <HudButton kind="quiet">Quit to games</HudButton>
          <HudCountdown value={3} />
          <HudCountdown value={0} accent="#ffb36b" />
        </div>
      )}
      {show === 'pause' && <SplashCard modeId={mode} title={TITLES[mode] ?? mode.toUpperCase()} phase="paused" onStart={() => {}} onRetry={() => {}} />}
      {(show === 'countdown' || show === 'go') && <SplashCard modeId={mode} title={TITLES[mode] ?? mode.toUpperCase()} phase="countdown" detail={show === 'go' ? 0 : 3} onStart={() => {}} onRetry={() => {}} />}
    </div>
  );
}
