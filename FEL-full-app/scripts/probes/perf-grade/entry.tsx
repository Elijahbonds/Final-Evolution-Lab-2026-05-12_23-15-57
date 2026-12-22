// perf-grade rig entry (lane/perf-grade, 2026-12-18). The REAL 1v1 / 3v3 through runMode (as scripts/probes/hoops-gap/entry.mjs), plus
// the grade's own React pieces on top: the live chip in a copy of the hoops HUD's top bar (Scorebug left, the target chip and the grade
// chip right, the hosts' classes), and at the end the REAL EndScreen with the PerfGradeCard in its side-card slot, fed exactly the way
// GameShell feeds it (the host's GameResult from the SessionResult, the live tally read when the run ended). Party invite and the
// knowledge card are left out (they need the Next router / session); the grade card is the first side card in the app too.
// Bundled by ./build.mjs (esbuild, DEV: the hoops seams and the rig's playTo seam are on).
//   ?mode=onevone|threevthree  ?feel=<json>  (hoops-gap's driver passes both)
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import type { SessionResult } from '@/lib/babylon';
import { proofLineFor } from '@/lib/proofLine';
import { HudChip, HudText, Scorebug, ScoreValue } from '@/components/games/tv-hud';
import { PerfGradeChip, liveLetter } from '@/components/games/perf-grade/grade-chip';
import { PerfGradeCard, gradeForCard } from '@/components/games/perf-grade/grade-card';
import { EndScreen } from '@/components/games/end-screen/end-screen';
import { perfLiveSnapshot } from '@/lib/performance-grade/live';
import { perfGradeOn } from '@/lib/performance-grade/switches';

type W = Window & Record<string, any>;
const W = window as unknown as W;
W.__hud = []; W.__hudNow = {};
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
const key = q.get('mode') ?? 'onevone';
const MODE = key === 'threevthree' ? 'hoops3v3' : 'hoops1v1';
W.__perfMode = MODE;

// the overlay's state: the phase, the HUD values the copy of the top bar shows, the host's GameResult and the tally at the end
let st = { phase: '', hud: {} as Record<string, unknown>, result: null as any, live: null as any };
const subs = new Set<() => void>();
const set = (p: Partial<typeof st>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
const useSt = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st);

function Overlay() {
  const s = useSt();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  const h = s.hud as Record<string, any>;
  if (s.result) {
    const r = s.result;
    const proofLine = proofLineFor(MODE, { score: r.score, opponentScore: r.opponentScore, won: r.won, outcome: r.outcome, stats: r.stats });
    return (
      <div className="fixed inset-0 overflow-auto bg-black/70" data-rig-end>
        <EndScreen
          mode={MODE} title={MODE === 'hoops1v1' ? '1v1' : '3v3'} run={r} headline={r.headline} won={r.won} proofLine={proofLine}
          arenaRefused={false} arenaVerdict={null} recap={null} coins={null} storyNodeId={null} storyReward={null} storyRefused={null}
          mpResult={null} challengeResult={null} arenaResult={null} carnivalRun={null}
          share={{ state: 'idle', url: null, onChallenge: () => {}, onProof: () => {} } as any}
          onReplay={() => {}} onNavigate={() => {}} reducedMotion fetchAccountBest={async () => null}
          sideCards={<>{perfGradeOn(MODE) && <PerfGradeCard mode={MODE} run={r} live={s.live} />}</>}
        />
      </div>
    );
  }
  return (
    <div className="pointer-events-none fixed inset-0">
      {/* the hosts' top bar (basketball-babylon.tsx / three-v-three-babylon.tsx): Scorebug left, the target and the grade right */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3">
        <Scorebug>
          <ScoreValue value={Number(h.score ?? 0)} size="stat" />
          <HudText size="stat">–</HudText>
          <ScoreValue value={Number(h.foeScore ?? 0)} size="stat" />
        </Scorebug>
        <span className="flex flex-col items-end gap-1">
          <HudChip tone="score" size="body">{`TO ${h.target ?? (MODE === 'hoops1v1' ? 11 : 21)}`}</HudChip>
          {s.phase === 'playing' && <PerfGradeChip mode={MODE} />}
        </span>
      </div>
    </div>
  );
}

(async () => {
  if (q.get('feel')) { try { const o = JSON.parse(q.get('feel')!); setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v)); W.__feel = o; } catch (e) { W.__err = 'bad feel ' + String(e); return; } }
  const host = document.createElement('div'); host.id = 'perf-overlay'; document.body.appendChild(host);
  createRoot(host).render(<Overlay />);
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const bus = new InputBus();
  W.__bus = bus;
  const def = (MODES as Record<string, any>)[key];
  if (!def) { W.__err = 'no mode ' + key; return; }
  // the rig's reads: the live letter (what the chip shows) and the end card's grade, both through the components' own functions
  W.__perf = { live: () => perfLiveSnapshot(MODE), letter: () => liveLetter(MODE), end: () => (st.result ? gradeForCard(MODE, st.result, st.live) : null), result: () => st.result, endLive: () => st.live };
  try {
    W.__stop = await runMode(def, {
      canvas, location: readCourtLocation(), input: bus,
      onPhase: (p: string, d: unknown) => { W.__phase = p; set({ phase: p }); if (p === 'error') W.__err = String(d); },
      onHud: (u: Record<string, unknown>) => {
        try {
          Object.assign(W.__hudNow, u);
          if ('score' in u || 'foeScore' in u || 'target' in u) set({ hud: { ...st.hud, ...u } });
          const keep: Record<string, unknown> = {}; let any = false;
          for (const k of ['banner', 'score', 'foeScore', 'myScore', 'theirScore', 'time', 'shotClock']) if (k in u) { keep[k] = u[k]; any = true; }
          if (any && W.__hud.length < 20000) W.__hud.push({ t: performance.now(), f: W.__frameNo || 0, ...keep });
        } catch { /* the recorder never breaks the game */ }
      },
      // the hosts' resultSink (basketball-babylon.tsx / three-v-three-babylon.tsx), then GameShell's handleEnd: the tally first
      resultSink: async (r: SessionResult) => {
        const live = perfLiveSnapshot(MODE);
        const won = r.outcome === 'WIN';
        const result = { score: r.score, stats: r.stats, outcome: r.outcome, opponentScore: Number(r.stats?.foeScore ?? 0), won, duration: r.durationSec, headline: won ? 'GAME WON' : 'GAME OVER' };
        W.__session = r;
        set({ result, live });
      },
    } as any);
  } catch (e) { W.__err = String((e as Error)?.message || e); }
})();
