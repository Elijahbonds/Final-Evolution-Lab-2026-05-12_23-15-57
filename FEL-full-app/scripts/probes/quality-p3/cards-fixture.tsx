// QUALITY-P3 mock-up card (2026-12-28): two things the owner has not chosen yet, each as two options, drawn with the kit's own pieces
// on one page with no game running. NOTHING HERE IS BUILT INTO THE APP: these are pictures for a decision.
//   #cards?card=end-a | end-b      the end screen's action tray (Q18)
//   #cards?card=bars-a | bars-b    the last five score bars written by hand (Big Air, the sprint, Brain Brawl, the timing games, the duel)
// Dev rig only; nothing in the app imports it.
import type { ReactNode } from 'react';
import { HUD_TEXT_ALPHA, HudButton, HudChip, HudFrame, HudPlate, HudScore, HudText, HudTopBar, ScoreCell, ScoreValue, Scorebug } from '@/components/games/tv-hud';

function EndCard({ children, note }: { children: ReactNode; note: string }) {
  return (
    <div className="relative flex h-[100dvh] w-full flex-col justify-end bg-black font-sans">
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgb(20,30,44) 0%, rgb(8,10,14) 70%)' }} />
      <div className="relative mx-3 mb-3 overflow-hidden rounded-[20px] border border-fel-line bg-fel-surface text-fel-text shadow-2xl">
        <div className="px-5 pb-4 pt-5 text-center">
          <p className="font-display text-[14px] font-bold uppercase leading-none tracking-[0.18em] text-fel-cyan">DOWNTOWN</p>
          <p className="mt-1 font-display text-[44px] font-extrabold uppercase leading-none text-white">BUCKETS</p>
          <p className="mt-2 font-display text-[64px] font-extrabold leading-none tabular-nums text-fel-gold">21</p>
          <p className="mt-1 text-[14px] font-medium text-fel-dim">21 PTS vs 17 · WON</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px] font-semibold text-fel-soft">
            <span className="rounded-lg bg-fel-wash-10 py-2">+140 XP</span><span className="rounded-lg bg-fel-wash-10 py-2">+60 coins</span><span className="rounded-lg bg-fel-wash-10 py-2">Tier 6</span>
          </div>
        </div>
        <footer className="border-t border-fel-wire-10 bg-fel-backdrop-80 p-3">{children}</footer>
      </div>
      <p className="relative mx-3 mb-3 rounded-lg bg-fel-wash-10 px-3 py-2 text-[12px] font-medium leading-snug text-fel-soft">{note}</p>
    </div>
  );
}

/** A. One main action, two beside it, the rest under More. The kit's button (48 px), three weights. */
function EndA({ open }: { open: boolean }) {
  return (
    <EndCard note="Option A. One main action, two others, the rest under More (shown open). The kit's button: 48 px tall, three weights.">
      <div className="flex flex-col gap-2">
        <HudButton kind="primary" className="w-full">Play again</HudButton>
        <div className="grid grid-cols-3 gap-2">
          <HudButton kind="secondary" className="px-2 text-[16px]">All modes</HudButton>
          <HudButton kind="secondary" className="px-2 text-[16px]">Home</HudButton>
          <HudButton kind="quiet" className="px-2 text-[16px]" aria-expanded={open}>More</HudButton>
        </div>
        {open && (
          <div className="flex flex-col gap-2 rounded-xl border border-fel-wire-20 p-2">
            <HudButton kind="quiet" className="w-full text-[16px]">Challenge a friend</HudButton>
            <HudButton kind="quiet" className="w-full text-[16px]">Share proof</HudButton>
            <HudButton kind="quiet" className="w-full text-[16px]">Back to Venice</HudButton>
          </div>
        )}
      </div>
    </EndCard>
  );
}

/** B. All six stay on screen, in the kit's look. */
function EndB() {
  return (
    <EndCard note="Option B. All six actions stay on screen, in the kit's look. Nothing is hidden; the tray is taller.">
      <div className="flex flex-col gap-2">
        <HudButton kind="primary" className="w-full">Play again</HudButton>
        <div className="grid grid-cols-2 gap-2">
          <HudButton kind="secondary" className="px-2 text-[16px]">Back to Venice</HudButton>
          <HudButton kind="secondary" className="px-2 text-[16px]">All modes</HudButton>
          <HudButton kind="secondary" className="px-2 text-[16px]">Home</HudButton>
          <HudButton kind="quiet" className="px-2 text-[16px]">Challenge a friend</HudButton>
          <HudButton kind="quiet" className="col-span-2 px-2 text-[16px]">Share proof</HudButton>
        </div>
      </div>
    </EndCard>
  );
}

const STAGE = 'linear-gradient(180deg, rgb(207,182,152) 0%, rgb(160,150,140) 55%, rgb(40,60,80) 100%)';
function Stage({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="relative w-full shrink-0 overflow-hidden rounded-lg" style={{ background: STAGE, height: 136 }}>
      {/* sizes inline: the rig's stylesheet only holds classes the app itself uses */}
      <HudFrame>{children}</HudFrame>
      <span className="absolute rounded text-white" style={{ right: 8, bottom: 4, padding: '2px 8px', fontSize: 12, fontWeight: 600, background: 'rgba(0,0,0,0.7)' }}>{name}</span>
    </div>
  );
}
const Stat = ({ label, value, tone }: { label: string; value: ReactNode; tone: 'you' | 'them' | 'danger' | 'power' }) => (
  <HudChip label={label} labelTone={tone} tone={tone} size="value" className="px-[0.6em] py-[0.15em]"><ScoreValue value={value} size="value" tone={tone} pop={false} /></HudChip>
);

/** B. As today: each host keeps its own arrangement (drawn from each host's own row). */
function BarsToday() {
  return (
    <>
      <Stage name="Big Air: a column at the top-left">
        <div className="absolute left-4 top-4 z-20 flex flex-col items-start">
          <ScoreValue value="8450" size="score" tone="score" />
          <HudText size="label" alpha={0.6}>ATTEMPT 2 · Run</HudText>
          <div className="mt-1 flex items-center gap-2"><HudChip plate={false} fill={0.15} tone="score" className="rounded">COMBO x3</HudChip></div>
        </div>
      </Stage>
      <Stage name="Sprint: a column at the top-left">
        <div className="absolute left-4 top-4 z-20 flex flex-col items-start gap-1">
          <HudPlate className="px-3 py-1.5">
            <ScoreValue value="6.42s" tone="score" pop={false} />
            <HudText as="div" size="caption" alpha={0.6}>60 m · Drive</HudText>
            <HudText as="div" size="caption" alpha={0.6}>speed 9.8 m/s · top 10.1 · rival 0.3 m back</HudText>
          </HudPlate>
          <HudChip tone="good" size="value" style={{ fontWeight: 800 }}>PACER +0.12</HudChip>
        </div>
      </Stage>
      <Stage name="Brain Brawl: its own padding">
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 px-2 py-1.5">
          <Scorebug><ScoreCell inline label="YOU" labelTone="you" value={1200} size="stat" /></Scorebug>
          <HudText size="body" style={{ fontWeight: 800, letterSpacing: '0.15em' }}>2/5 CLAIMED</HudText>
          <Scorebug><ScoreValue value="12s" pop={false} /></Scorebug>
        </div>
      </Stage>
      <Stage name="Timing games: round, clock, score in a row">
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-[12px] px-[16px] py-3">
          <HudChip tone="you" size="value">KICK 3/5</HudChip>
          <HudChip tone="text" size="value">⏱ 8s</HudChip>
          <Scorebug><ScoreCell inline value={2} size="stat" label={null} /><HudText size="caption" alpha={HUD_TEXT_ALPHA.muted}>PTS</HudText></Scorebug>
        </div>
      </Stage>
      <Stage name="Duel: three bare columns">
        <div className="absolute inset-x-0 top-0 flex justify-between px-4 py-3">
          <div className="flex flex-col items-start gap-1"><Stat label="HP" value={84} tone="you" /><Stat label="GUARD" value={60} tone="them" /></div>
          <div className="flex flex-col items-center text-center"><HudText size="stat">ROUND 2</HudText><HudText size="label" alpha={0.7}>0:41</HudText></div>
          <div className="flex flex-col items-end gap-1"><Stat label="FOE HP" value={52} tone="danger" /><Stat label="FOE GUARD" value={35} tone="them" /></div>
        </div>
      </Stage>
    </>
  );
}

/** A. One arrangement: the score at the left end, the clock or the round at the right end, the mode's extras between or under. */
function BarsOne() {
  return (
    <>
      <Stage name="Big Air">
        <HudTopBar align="center">
          <Scorebug><ScoreValue value="8450" size="stat" tone="score" /></Scorebug>
          <HudChip tone="score" size="body">COMBO x3</HudChip>
          <HudChip size="body">ATTEMPT 2 · Run</HudChip>
        </HudTopBar>
      </Stage>
      <Stage name="Sprint">
        <HudTopBar align="center">
          <Scorebug><ScoreValue value="6.42s" size="stat" tone="score" pop={false} /></Scorebug>
          <HudChip tone="good" size="body">PACER +0.12</HudChip>
          <HudChip size="body">60 m · Drive</HudChip>
        </HudTopBar>
        <div className="absolute" style={{ left: 16, top: 48 }}><HudChip size="caption" alpha={0.7}>9.8 m/s · top 10.1 · rival 0.3 m back</HudChip></div>
      </Stage>
      <Stage name="Brain Brawl">
        <HudTopBar align="center">
          <Scorebug><ScoreCell inline label="YOU" labelTone="you" value={1200} size="stat" /></Scorebug>
          <HudChip size="body">2/5 CLAIMED</HudChip>
          <HudChip size="body">12s</HudChip>
        </HudTopBar>
      </Stage>
      <Stage name="Timing games">
        <HudTopBar align="center">
          <Scorebug><ScoreValue value={2} size="stat" /><HudText size="caption" alpha={HUD_TEXT_ALPHA.muted}>PTS</HudText></Scorebug>
          <HudChip tone="you" size="body">KICK 3/5</HudChip>
          <HudChip size="body">⏱ 8s</HudChip>
        </HudTopBar>
      </Stage>
      <Stage name="Duel">
        <HudTopBar align="center">
          <HudScore you={84} them={52} />
          <HudChip size="body">GUARD 60 · 35</HudChip>
          <HudChip tone="score" size="body">ROUND 2 · 0:41</HudChip>
        </HudTopBar>
      </Stage>
    </>
  );
}

export function CardsFixture() {
  const card = new URLSearchParams(location.hash.split('?')[1] ?? '').get('card') ?? 'end-a';
  if (card === 'end-a') return <EndA open />;
  if (card === 'end-b') return <EndB />;
  const one = card === 'bars-a';
  return (
    <div className="flex h-[100dvh] w-full flex-col gap-2 bg-black p-2 font-sans">
      <p className="rounded-lg bg-fel-wash-10 px-3 py-2 text-[12px] font-medium leading-snug text-fel-soft">
        {one ? 'Option A. One arrangement in all five: the score at the left end, the clock or the round at the right end, the mode\'s own readouts between. The same bar the other 13 hosts draw.'
          : 'Option B. As today: each of the five keeps its own arrangement. The kit learns these shapes, so the code is one piece and no pixel moves.'}
      </p>
      {one ? <BarsOne /> : <BarsToday />}
    </div>
  );
}
