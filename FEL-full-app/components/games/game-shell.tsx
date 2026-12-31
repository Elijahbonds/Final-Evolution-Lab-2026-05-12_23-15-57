'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { proofLineFor, type ProofVerdict } from '@/lib/proofLine';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import { Maximize2, Minimize2, ArrowLeft, Loader2 } from 'lucide-react';
import { GAME_LOADING } from '@/components/games/game-loading';
import type { PrqGrade } from '@/lib/prq';
import { readPrqDisplay, type PrqDisplay } from '@/lib/prq-display';
import { prqRealOn } from '@/lib/prq-real/knob';
import { markAsBadge, readBodyWho, type BodyWho } from '@/lib/prq-real/mark';
import { useBodyMark } from '@/components/prq-real/mark';
import { gradeForPlay, oldPrqGain, scoreForPlay } from '@/lib/prq-real/play';   // lane/prq-real: at prq.realOn 1 no seeded PRQ reaches a game
import { PhysicalGamepadPoller } from '@/lib/gamepad-bridge';
import { getScheme } from '@/lib/input-schemes';
import { isBabylon } from '@/components/three/flags';
import { lazyRunFor } from '@/lib/sessions/lazyRun';   // NB-4: a hoops run waits for TAP TO START only when Babylon loads
import { canFullscreen, isFullscreen, toggleFullscreen } from '@/lib/ui/fullscreen';
import { consoleLayout, consoleStageVars, type ConsoleLayout } from '@/lib/ui/consoleView';
import { VirtualController } from './virtual-controller';
import { ReplayInPlaceContext } from './replay-in-place';
import { PauseActionsContext, type PauseActions } from './pause-sheet';
import { BodyControl } from './body-control';
import { GraphicsToggle } from './graphics-toggle';
import { StageFitStyle, useStageFit } from './stage-fit';
import { STAGE_FIT_ATTR } from '@/lib/ui/stageFit';   // improve-screens phase 1: the stage takes what the header leaves (ui.stageFitsHeader)
import { PauseButton } from './pause-button';   // gameplay-clean: a pause a thumb can reach (ESC → START, every harness mode)
import { PageDiagnostics } from './page-diagnostics';
import { GameCaptureHud } from '@/components/capture/game-capture-hud';
import { CompactHeaderStyle, MenuGameTools, useCompactHeader } from './compact-header';   // look-screens A1 (ui.compactGameHeader)
import { LearnWhileYouWait } from '@/components/learn/learn-while-you-wait';
import type { SessionTallies } from '@/lib/game-systems';
import { sessionStore, markRun, countedSince } from '@/lib/babylon/core/sessionStore';
import { agentPlayEvidence } from '@/lib/babylon/core/AgentBridge';
import { ThreeDErrorBoundary } from '@/lib/babylon/error-boundary';
import { isPlayedRun } from './played-evidence';
import { arenaRefusal, storyRefusal, type Refusal } from './end-card-refusal';
import { EndScreen } from './end-screen/end-screen';
import type { EndGoals } from './end-screen/types';
import { unpaidReason } from '@/lib/sessions/unpaidCopy';
import { sendFinish, flushFinishes, settled, type FinishDeps } from '@/lib/sessions/finishOutbox';   // QA-H2: a finish survives a reload
import { feelOverridesUsed } from '@/lib/feel-panel/feel';   // feel-panel lane (owner 10-20)
import { endCardShards } from '@/lib/rewards/switches';   // lane/rewards-a (L4, R15)
import { isFreeDanceResult } from '@/lib/babylon/dance/freeDance';   // lane/dance-extras-2
import { PartyInvite } from '@/components/party/party-invite';   // MULTIPLAYER: the results card's door to the party room
import { formReadStore, formForPost } from '@/lib/move/formRead';   // HOOPS BODY (P10): the run's FORM read, adults only
import { resultsAction } from '@/lib/creator/hoops/links';   // hoops-builder phase B
import { liveFeedClientOn } from '@/lib/nexus-studio/liveFeedSwitch';   // finish-p8: live Studio publications (off by default)
import { cupActions } from '@/lib/hoops/lastFormStore';   // lane/hoops-online: a Last Form Standing game's way back to its bracket
import { veniceReturnHref } from '@/lib/adventure/venice/hubReturn';   // venice-v1: Leave goes back to the court a game came from
import { coastReturnHref } from '@/lib/adventure/coast/spotReturn';   // lane/travel: and to the Coast's spot (leaving mid-game went to Play)
import { leaveLabel } from '@/lib/adventure/coast/door';
import { cityReturnHref } from '@/lib/adventure/city/cityReturn';   // city-shell: and to the city, when the game was opened from it
import { headerVenue, readPickedCourt } from '@/lib/ui/courtHeader';   // ui.courtHeaderName: the header names the picked court
import { PerfGradeCard } from './perf-grade/grade-card';   // lane/perf-grade: the Performance Grade on the end card (perf.grade)
import { perfLiveSnapshot } from '@/lib/performance-grade/live';   // lane/perf-grade
import { perfGradeOn } from '@/lib/performance-grade/switches';   // lane/perf-grade
// quality pass 5 (#48, #50): the Teammate / Form grade and the challenges, two added side cards, each behind its own switch (both 0)
import { FocusGradeCard } from '@/components/progress/focus-grade-card';
import { ChallengesCard } from '@/components/progress/challenges-card';
import { CHALLENGE_MODES } from '@/lib/progress/challenges';
import { challengesOn, focusGradeOn } from '@/lib/progress/switches';
import { phase7ModeAllowed } from '@/lib/ui/phase7/guard';
import { ReputationRunFeed } from '@/components/reputation/when-on';   // quality pass 14: the end card counts an accepted run toward Reputation (rep.reputation, 0 = off)
import { TournamentRunFeed } from '@/components/tournaments/when-on';   // quality pass 21: the end card counts an accepted run as the next bracket game of a solo tournament (tourney.solo, 0 = off)
import { tournamentsOn } from '@/lib/tournaments/switches';
import { reputationOn } from '@/lib/reputation/switches';
import {
  type CarnivalStop, type CarnivalRunState,
  recordCarnivalResult, clearCarnivalRun,
} from '@/lib/carnival-run';
import { withRef } from '@/lib/rewards/shareRef';   // lane/rewards-a (L8): the sharer's ?ref= on the challenge link
import { ShareFelCard } from '@/components/rewards/share-fel-card';   // lane/rewards-a (L8): Share FEL + Friends you brought
import { Title } from '@/components/ui/fel/title';
/** lane/hoops-online: the page's query (the results card's actions read it); '' on the server. */
const pageSearch = (): string => (typeof window !== 'undefined' ? window.location.search : '');

/** QA-H2: this device's finish outbox (lib/sessions/finishOutbox), and the browser's fetch and timer for its retries. */
const finishStore = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const FINISH_DEPS: FinishDeps = {
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
};

export interface GameResult {
  score: number;
  opponentScore?: number;
  won: boolean;
  duration: number;
  headline?: string;
  /** Standardized fun-loop tallies (hits/misses/dodges/combos) for the PRQ pipeline. */
  tallies?: SessionTallies;
  /** Longest combo chain reached during the session. */
  maxCombo?: number;
  /** Pass 5 phase 3: the mode's own end-of-session stats and outcome, for the proof line (lib/proofLine.ts). */
  stats?: Record<string, number | string | boolean>;
  outcome?: string;
  /** The mode's non-numeric detail (SessionResult.detail): the dunk card rides here to the Arena submit. Declared now that
   *  the dunk host passes it on (the arena integrity hotfix, 2026-09-24). */
  detail?: unknown;
}

export interface GameProps {
  grade: PrqGrade;
  prq: number;
  /** QA P0-01: what a badge may print (measured PRQ only). `prq`/`grade` above are for difficulty, never for display. */
  prqDisplay?: PrqDisplay;
  onEnd: (result: GameResult) => void;
  /** Gamepad state polled every frame by GameShell — games can read it. */
  gamepad?: import('@/lib/canvas-juice').GamepadState;
}

interface SeasonRecap {
  name: string;
  gained: number;
  tier: number;
  into: number;
  need: number;
  hasPro: boolean;
  tierUps: { tier: number }[];
}
interface MasteryRecap {
  mode: string;
  tier: string;
  tierIndex: number;
  ups: { tier: string }[];
}
interface RecapData {
  /** FEATURES-UX-SHOP: the server recorded no session — the run ended with no evidence of play. */
  noPlay?: boolean;
  /** ECONOMY-SESSIONS-HARDEN: the run was recorded but paid nothing (AGENT / PLAYTEST / TEST_ACCOUNT), or the server refused
   *  its result (SCORE_INVALID, RUN_MISSING, RUN_EXPIRED…) — the reason the server gave. Absent on a paid run. */
  unpaid?: string;
  xp: number;
  shards: number;
  credits: number;
  prqDelta: number;
  prqAfter: number;
  grade?: { label: string; color: string };
  season?: SeasonRecap | null;
  mastery?: MasteryRecap | null;
  capMessage?: string;
  /** END SCREEN: the server's streak after this run, and the streak Lab Credits inside `credits` (read for the card only). */
  streakDays?: number;
  streakBonus?: number;
  /** END SCREEN (2026-10-06): the account XP after the run (the level bar), today's goals, the run's session id (the
   *  account-best read leaves it out). Read for the card only. */
  profileXp?: number;
  goals?: EndGoals | null;
  sessionId?: string | null;
}

export function GameShell(props: {
  mode: string;
  title: string;
  venue: string;
  Game: React.ComponentType<GameProps>;
  /** True when Game already mounts its own <TouchOverlay> (Babylon modes) —
   *  suppresses the legacy VirtualController so only one control deck shows. */
  ownControls?: boolean;
  /** Extra props for the mode itself — a seam a mode needs wired that the shell has no opinion about. */
  gameProps?: Record<string, unknown>;
}) {
  return (
    <Suspense fallback={<div role="status" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#050505]"><Loader2 aria-hidden className="h-8 w-8 animate-spin text-[#00E5FF]" /><p className="text-[16px] text-fel-white-60">{GAME_LOADING}</p></div>}>
      <GameShellInner {...props} />
    </Suspense>
  );
}

function GameShellInner({
  mode,
  title,
  venue,
  Game,
  ownControls,
  gameProps,
}: {
  mode: string;
  title: string;
  venue: string;
  Game: React.ComponentType<GameProps>;
  ownControls?: boolean;
  gameProps?: Record<string, unknown>;
}) {
  const router = useRouter();
  // venice-v1: a game opened from a Venice court leaves back to that court (lib/adventure/venice/hubReturn); else /play, as before
  const [leaveHref, setLeaveHref] = useState('/play');
  useEffect(() => { try { setLeaveHref(cityReturnHref(window.location.pathname, window.location.search, Date.now()) ?? veniceReturnHref(window.location.pathname, window.location.search, Date.now()) ?? coastReturnHref(window.location.pathname, window.location.search, Date.now()) ?? '/play'); } catch { /* /play */ } }, []);
  // the court the game is built on (?location= or the remembered pick), read after mount so the server's header and the first paint match
  const [court, setCourt] = useState('venice');
  useEffect(() => { setCourt(readPickedCourt()); }, []);
  const searchParams = useSearchParams();
  const storyNodeId = searchParams.get('story');
  const signatureFlag = searchParams.get('signature');
  const arenaMatchId = searchParams.get('arena');
  const mpCode = searchParams.get('mp');   // pass 5 phase 5: an async challenge code — accept it with this run's session
  const keptEnd = !phase7ModeAllowed(mode);   // lane/switch-on-2: the Dunk Contest, Dunk Duel, Karate Endless and Physics Arena keep their end card as it was (runs still count)
  const challengeCode = searchParams.get('c'); // K-factor challenge link: /c/<code> -> /play/<mode>?c=<code>
  const carnivalFlag = searchParams.get('carnival');
  // ECONOMY-SESSIONS-HARDEN: an agent or playtest run is started as one, so the server records it and pays nothing
  const agentRun = searchParams.get('agent') === '1';
  const playtestRun = searchParams.get('playtest') === '1';
  // NEX-06 (owner 2026-10-20: "player content is practice-only, never ranked or staked"): a Studio share link's run is started as
  // a playtest run, so the server records it and pays nothing (lib/nexus-studio/share.ts)
  const shareRun = searchParams.has('share');
  // QA P0-01: `display` is what the header badge prints (the measured PRQ, lib/prq-display); prq / grade stay the modes'
  // difficulty inputs.
  const [body, setBody] = useState<BodyWho | null>(null), realPrq = prqRealOn(), bodyBadge = markAsBadge(useBodyMark(body));
  const [profile, setProfile] = useState<{ prq: number; grade: PrqGrade; display: PrqDisplay } | null>(null);
  // Ship pass 2, Phase 4: the profile request failing (offline, server down)
  // used to leave the shell empty and silent — no game, no message. Measured
  // with a blocked /api/** on /play/onevone: "HUB ONES Venice Beach Court" and
  // nothing else. Say so, and offer a retry.
  const [unreachable, setUnreachable] = useState(false);
  const [profileTry, setProfileTry] = useState(0);
  // finish-p8 (publish without a deploy, NEXT_PUBLIC_NEXUS_LIVE_PUBLISH, off): read the live Studio publications before the mode
  // mounts, beside the profile request (lib/nexus-studio/liveFeed.ts). Off: ready at once, no request — exactly as before.
  const [liveFeedReady, setLiveFeedReady] = useState(() => !liveFeedClientOn());
  useEffect(() => {
    if (liveFeedReady) return;
    let on = true;
    void import('@/lib/nexus-studio/liveFeed').then((m) => m.loadLiveFeed()).catch(() => 'fallback').finally(() => { if (on) setLiveFeedReady(true); });
    return () => { on = false; };
  }, [liveFeedReady]);
  const [result, setResult] = useState<GameResult | null>(null);
  const [recap, setRecap] = useState<RecapData | null>(null);
  /** The wallet coins this run's earn reports were granted (BRAINBRAWL-POLISH-2 N10), and whether a cap cut the coin earn —
   *  null until a grant lands, and left null for a refused earn or a zero grant nothing capped (no "+0" tile). */
  const [recapCoins, setRecapCoins] = useState<{ coins: number; capped: boolean } | null>(null);
  const finishUser = useRef<string | null>(null);   // QA-H2: the signed-in user a finish is saved under (/api/profile)
  const runSeq = useRef(0);   // a grant that lands after REPLAY belongs to the run before it
  const perfLiveAtEnd = useRef<Record<string, number | string | boolean | undefined> | null>(null);   // lane/perf-grade: the mode's live tally as the run ended
  const [carnivalRun, setCarnivalRun] = useState<CarnivalRunState | null>(null);
  const [storyReward, setStoryReward] = useState<{ rewardLC: number; badge?: { name: string } | null } | null>(null);
  /** The Story route refused this run (end-card-refusal): the card says why instead of saying nothing. */
  const [storyRefused, setStoryRefused] = useState<Refusal | null>(null);
  const [mpResult, setMpResult] = useState<{ status: string; hostScore: number; guestScore: number; hostName?: string; iWon: boolean; tie: boolean } | null>(null);
  const [challengeResult, setChallengeResult] = useState<{ beat: boolean; targetScore: number; margin: number; vs?: string; rematchPath?: string } | null>(null);
  const [arenaResult, setArenaResult] = useState<
    | { settled: boolean; status: string; result?: string; iWon?: boolean; payout?: number; feeLc?: number; myScore?: number; oppScore?: number; refused?: Refusal }
    | null
  >(null);
  const [gameKey, setGameKey] = useState(0);
  /** Stream mode: a 16:9 stage with the chrome hidden, for OBS or a phone's own screen broadcast. */
  const [streamOn, setStreamOn] = useState(false);
  // FEATURES-UX-SHOP (2026-09-08): browsing is not playing. A mode left idle ends on its own clock and used to post a
  // score-0 session that paid XP, a profile shard, streak credits and the 40-coin "Session completed" floor. The shell
  // now counts the presses it saw while the run was live (keys — the pad bridge and the touch deck both emit them —
  // pointers, touches; the results card's buttons come after the run and do not count) and sends `played` with the
  // session; the server pays only on evidence of play (lib/session-evidence.ts). Three presses, so a lone tap on a
  // "ready" overlay followed by nothing still reads as no play.
  const inputCount = useRef(0);
  const runLive = useRef(true);
  // MOVEMENT PLAY P3 step 5 (2026-09-26): the shell's own count sees only keys, pointers and touches on the window — a pad,
  // the body and Controller Link reach the game through its InputBus and never touched it, so a pad-only or phone-only run
  // that scored 0 was NO PLAY. The harness writes "input the game received", from every source (sessionStore's run
  // record, owner call 4); the shell marks the record when its game mounts and on REPLAY, and at handleEnd counts what
  // came after the mark — never the run before (runId only grows). Read there once, not subscribed: a subscription would
  // re-render the shell, and the game under it, on every counted press.
  const runMark = useRef(markRun(null));
  // ECONOMY-SESSIONS-HARDEN (2026-09-28): the run the SERVER started for this game (POST /api/sessions/start), asked for
  // when the game mounts and on every REPLAY. Its runId is the one key the session's payouts are filed under, and the
  // server times the run from its own start — the client's duration is not read. null = no run (signed out, offline):
  // the finish then says RUN_MISSING and pays nothing.
  const serverRun = useRef<Promise<string | null> | null>(null);
  const startServerRun = useCallback((): Promise<string | null> => {
    const url = `/api/sessions/start${agentRun ? '?agent=1' : ''}`;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      mode, ...(playtestRun || shareRun ? { playtest: true } : {}),
      // TIER-SERVER: the head-to-head this run is for, so the server records its tier (PRO) at the start
      ...(arenaMatchId ? { arenaMatchId } : {}), ...(mpCode ? { mp: mpCode } : {}), ...(challengeCode ? { c: challengeCode } : {}),
    }) })
      .then((r) => (r?.ok ? r.json() : null))
      .then((j) => {
        if (j && typeof j.runId === 'string') {
          import('@/lib/agentRunHooks').then(({ setAgentRunHooksAllowed }) => {
            setAgentRunHooksAllowed(Boolean(j.agentRun));
          });
          return j.runId as string;
        }
        import('@/lib/agentRunHooks').then(({ setAgentRunHooksAllowed }) => setAgentRunHooksAllowed(false));
        return null;
      })
      .catch(() => {
        import('@/lib/agentRunHooks').then(({ setAgentRunHooksAllowed }) => setAgentRunHooksAllowed(false));
        return null;
      });
  }, [mode, agentRun, playtestRun, shareRun, arenaMatchId, mpCode, challengeCode]);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'minting' | 'copied'>('idle');
  const scheme = getScheme(mode);

  // ONE INPUT OWNER PER GAME (ported from elijahbonds-fel-upgrade-pass, 2026-09-12; measured here 2026-09-15).
  //
  // A Babylon host owns its own input: InputBus polls the pads directly and TouchOverlay draws the touch deck. Running
  // the shell's poller on top delivered every pad press TWICE — once as the real pad, once as a synthetic key — and on a
  // HELD trigger the two disagreed frame by frame: football's 2 s truck hold arrived as 35 separate presses, 60 of which
  // the cause-and-effect probe then scored silent. The shell bridge stays the only input path for the legacy DOM games.
  const babylonOwnsInput = isBabylon(mode) || !!ownControls;

  // A single physical-gamepad poller translates controller input into the same
  // synthetic keyboard events the on-screen VirtualController emits, so physical
  // and virtual pads drive every mode identically.
  useEffect(() => {
    if (!scheme || babylonOwnsInput) return;
    const poller = new PhysicalGamepadPoller();
    poller.setScheme(scheme);
    let active = true;
    let raf = 0;
    const tick = () => { if (!active) return; poller.poll(); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => { active = false; cancelAnimationFrame(raf); poller.setScheme(null); };
  }, [scheme, gameKey, babylonOwnsInput]);

  useEffect(() => { runLive.current = result === null; }, [result]);
  const lazyRun = useRef(lazyRunFor(mode));
  lazyRun.current = lazyRunFor(mode);
  useEffect(() => {
    inputCount.current = 0;
    runMark.current = markRun(sessionStore.record());
    // NB-4 (hoops grade 0d16f5dd): a harness game asks for its server run when play STARTS (TAP TO START: the harness's
    // ready → playing, sessionStore.beginRun), not when the page mounts — an idle or bounced visit opens no run. Every
    // other game still asks at mount, as before.
    let stopWaiting: (() => void) | null = null;
    if (lazyRun.current) {
      serverRun.current = null;
      let seen = sessionStore.record()?.runId ?? 0;
      stopWaiting = sessionStore.subscribe(() => {
        const id = sessionStore.record()?.runId ?? 0;
        if (id > seen) { seen = id; serverRun.current = startServerRun(); }
      });
    } else {
      serverRun.current = startServerRun();
    }
    const mark = () => { if (runLive.current) inputCount.current += 1; };
    window.addEventListener('keydown', mark);
    window.addEventListener('pointerdown', mark);
    window.addEventListener('touchstart', mark, { passive: true });
    return () => {
      window.removeEventListener('keydown', mark);
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('touchstart', mark);
      stopWaiting?.();
    };
  }, [gameKey, startServerRun]);

  useEffect(() => {
    let live = true;
    setUnreachable(false);
    fetch('/api/profile')
      .then((r) => (r?.ok ? r.json() : null))
      .then((j) => {
        if (!live) return;
        if (j?.grade) {
          if (prqRealOn()) setBody(readBodyWho(j));   // PRQ-REAL: the badge is the body rating; it never holds the game back
          setProfile({ prq: scoreForPlay(j?.prq ?? 50), grade: gradeForPlay(j.grade), display: readPrqDisplay(j) });   // only the game reads prq and grade; the badge reads display
          // QA-H2: who is signed in; a finish a reload cut off is re-sent once that is known, and only that user's
          // (the server finishes a runId once: never paid twice)
          finishUser.current = typeof j?.profile?.userId === 'string' ? j.profile.userId : null;
          void flushFinishes(finishStore(), FINISH_DEPS, Date.now(), finishUser.current);
        } else {
          router.replace('/login');
        }
      })
      .catch(() => { if (live) setUnreachable(true); });
    return () => {
      live = false;
    };
  }, [router, gameKey, profileTry]);

  const handleEnd = useCallback(
    (res: GameResult) => {
      perfLiveAtEnd.current = perfLiveSnapshot(mode);   // lane/perf-grade: read before the mode is disposed (the grade only; never posted)
      setResult(res);
      // Which run this is, read NOW: the card and its REPLAY show before /api/sessions answers, and Brain Brawl's REPLAY in
      // place is instant — a read taken after the round-trip saw the rematch's number and passed run 1's coins off as run
      // 2's. Every answer below still does its work for this run (grants, Story, Arena); only the card is guarded.
      const run = runSeq.current;
      const mine = () => run === runSeq.current;
      // this run's server run, read now (a REPLAY swaps in the next one). Not cleared: a game that ends the same run twice
      // finishes the same runId twice, and the server answers the second with the first's stored result (replayed)
      const started = serverRun.current ?? Promise.resolve(null);
      started.then((runId) => sendFinish(finishStore(), runId, { ...FINISH_DEPS, fetch: (_url, init) => fetch('/api/sessions', init) }, Date.now(), JSON.stringify({
          mode,
          // ECONOMY-SESSIONS-HARDEN: the run the server started; the server checks the score as sent (a whole number >= 0,
          // within the mode's rules) and times the run itself — `duration` is only the room's own figure now
          runId,
          score: Math.max(0, Math.round(res?.score ?? 0)),
          opponentScore: res?.opponentScore ?? 0,
          won: Boolean(res?.won),
          duration: res?.duration ?? 0,
          tallies: res?.tallies,
          maxCombo: res?.maxCombo,
          // the room's own end-of-session stats (the music set's counts, the dance judge's): the server reads the set from
          // them (lib/session-payout.ts, the SHARED CONTRACT; ROOM_STATS_FORWARDED) — and the duel this run was staked in,
          // the only thing that makes a music set an Arena set there (route.ts verifiedMusicDuel)
          stats: res?.stats,
          ...(arenaMatchId ? { arenaMatchId } : {}),
          // QA A1-02: a continuously-held stick or trigger (smooth steering, holding one direction) can cross
          // sessionStore's evidence threshold once and never again — hoops3v3 (agent-driven) and Gate Crasher /
          // snowboarding (real keyboard/pad) both posted played:false on a finished, fully-played run this way.
          // isPlayedRun (played-evidence.ts) adds one more, mechanism-independent check: a real non-zero score
          // could not have come from the idle session `played` exists to catch. See that file for the full story.
          played: isPlayedRun(res, {
            windowEvents: inputCount.current,
            harnessEvidence: countedSince(sessionStore.record(), runMark.current),
            agentEvidence: agentPlayEvidence(),
          }, mode),
          // HOOPS BODY (P10): the body's form read for this run — null for a minor or an unknown age (formForPost); the route
          // bounds it (formSummary.boundFormSummary) and writes it only for a verified, opted-in 18+ account
          ...(() => { let st: Storage | null = null; try { st = sessionStorage; } catch { /* none */ }
            const form = formForPost(formReadStore.finishRun(sessionStore.record()?.runId), st); return form ? { form } : {}; })(),
        }), finishUser.current))
        // a refusal (SCORE_INVALID, RUN_MISSING, RUN_EXPIRED…) is a 4xx whose body says why: read it for the card. An answer
        // that is not about the run (401/403/404/408/429: still in the outbox) reads as NOT_SAVED
        .then((r) => (r && settled(r) ? r.json().catch(() => null) : null))
        .then(async (j) => {
          if (j?.ok) {
            // ECONOMY-CAPS (c): a replayed finish returns the stored body verbatim — no second reward card.
            if (j?.replayed) return;
            if (mine()) setRecap({
              noPlay: Boolean(j?.noPlay),
              ...(j?.paid === false && !j?.noPlay ? { unpaid: String(j?.reason ?? 'UNPAID') } : {}),
              xp: j?.xp ?? 0,
              // lane/rewards-a (L4, R15 / rw4 "stop showing the profile +N shards"): rewards.endCardProfileShards 0 = no shards tile
              shards: endCardShards(j?.shards ?? 0),
              credits: j?.credits ?? 0,
              prqDelta: oldPrqGain(j?.prqDelta ?? 0),
              prqAfter: j?.prqAfter ?? 0,
              grade: j?.grade,
              season: j?.season ?? null,
              mastery: j?.mastery ?? null,
              capMessage: typeof j?.capMessage === 'string' ? j.capMessage : undefined,
              ...(Number.isFinite(j?.streakDays) ? { streakDays: Number(j.streakDays) } : {}),
              ...(Number.isFinite(j?.streakBonus) ? { streakBonus: Number(j.streakBonus) } : {}),
              ...(Number.isFinite(j?.profileXp) ? { profileXp: Number(j.profileXp) } : {}),
              ...(j?.goals && typeof j.goals === 'object' ? { goals: j.goals as EndGoals } : {}),
              ...(typeof j?.sessionId === 'string' ? { sessionId: j.sessionId } : {}),
            });
            // ECONOMY-SESSIONS-HARDEN (2026-09-28): the wallet coins this run paid come IN the session's answer — the server
            // wrote them in the run's own transaction (they were two earn reports from here, keyed by the new session's id,
            // so a retried session paid them twice). The card shows exactly the server's figure and nothing it did not
            // grant: no coin tile when the run paid none, and no daily line (the daily first-session faucet is the wallet
            // chip's, and a replay of it is not shown anywhere — lib/wallet/client.ts).
            if (mine() && j?.paid === true) {
              const coins = Number.isFinite(j?.coins) ? Number(j.coins) : 0;
              const capped = Boolean(j?.coinsCapped);
              if (coins > 0 || capped) setRecapCoins({ coins, capped });
            }

            // If this is a story run, complete the node
            if (storyNodeId && j?.sessionId) {
              try {
                const sr = await fetch('/api/story/complete', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ nodeId: storyNodeId, sessionId: j.sessionId }),
                }).then(async (r2) => {
                  if (r2.ok) return r2.json();
                  // a refused run (422: the verdict — error, required, achieved; 409: the run already completed another
                  // node) is said on the card, not swallowed (end-card-refusal)
                  const refused = storyRefusal(r2.status, await r2.json().catch(() => null));
                  if (refused && mine()) setStoryRefused(refused);
                  return null;
                });
                if (sr?.ok && !sr?.alreadyCompleted) {
                  if (mine()) setStoryReward({ rewardLC: sr.rewardLC ?? 0, badge: sr.badge ?? null });
                }
              } catch {}
            }

            // M13.3 signature challenge: submit the score to the weekly ladder
            // when this run was launched from the Signature page (1/day capped
            // server-side). Fire-and-forget; never blocks the recap.
            if (signatureFlag) {
              fetch('/api/signature', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode, score: res?.score ?? 0 }),
              }).catch(() => {});
            }

            // M14 Triumph Arena: when this run was launched from a duel
            // (?arena=<matchId>), submit the score. If both players are in,
            // the server auto-settles and returns the result for the recap.
            if (arenaMatchId) {
              try {
                // Arena scores must be whole numbers (submit-score validates
                // integers); some modes accrue fractional points internally
                // (e.g. the carnival gauntlet at 0.4/unit).
                const arenaScore = Math.max(0, Math.round(res?.score ?? 0));
                // ARENA-SETTLE-SERVER: the duel settles on the score of the server run this finish closed, named by its runId
                const duelRunId = await started;
                const ar = await fetch('/api/arena/submit-score', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  // the dunk card rides along when the mode produced one, so the other player can see what
                  // was actually thrown rather than only the number it added up to
                  body: JSON.stringify({
                    matchId: arenaMatchId, score: arenaScore, ...(duelRunId ? { runId: duelRunId } : {}),
                    ...((res as { detail?: { card?: unknown } })?.detail?.card ? { card: (res as { detail?: { card?: unknown } }).detail!.card } : {}),
                  }),
                }).then(async (r2) => {
                  if (r2.ok) return r2.json();
                  // HOTFIX (2026-09-24, the arena integrity pass): the server refuses a score above its mode's limit or a
                  // dunk card that does not add up (422, lib/arena-score-integrity.ts), and a duel that is closed or has no
                  // opponent yet (409). The panel used to vanish on any refusal; now it says so, in the server's words. A 422
                  // records nothing, so the duel stays open and the next run from the same link submits again.
                  const refused = arenaRefusal(r2.status, await r2.json().catch(() => null));
                  if (refused && mine()) setArenaResult({ settled: false, status: 'REFUSED', myScore: arenaScore, refused });
                  return null;
                });
                if (ar?.ok) {
                  // ARENA-10PHASE P1/P2: keep both settled scores — the card reads the duel from them, not from the mode's own rival.
                  const p1 = typeof ar.p1Score === 'number' ? ar.p1Score : undefined, p2 = typeof ar.p2Score === 'number' ? ar.p2Score : undefined;
                  if (mine()) setArenaResult({
                    settled: Boolean(ar.settled),
                    status: ar.status,
                    result: ar.result,
                    iWon: ar.iWon,
                    payout: ar.payout,
                    feeLc: ar.feeLc,
                    // ARENA-AGE-1: a practice duel's card says "prize", never the entry-duel words
                    ...(ar.teenPractice ? { teenPractice: true, prize: Number(ar.prize) || 0, prizeCapped: Boolean(ar.prizeCapped) } : {}),
                    myScore: arenaScore,
                    oppScore: p1 === undefined || p2 === undefined ? undefined : p1 === arenaScore ? p2 : p1,
                  });
                }
              } catch {}
            }

            // Pass 5 phase 5: accepting a friend's async challenge from the results card. The session above is what
            // bestScoreFor reads; the join settles best score vs best score and says who won.
            if (mpCode) {
              try {
                const mj = await fetch('/api/v1/mp/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: mpCode }) }).then((r2) => (r2.ok ? r2.json() : null));
                const m = mj?.match ?? mj;
                if (m && m.status && mine()) setMpResult({ status: m.status, hostScore: Number(m.hostScore ?? 0), guestScore: Number(m.guestScore ?? 0), hostName: m.hostName, iWon: !!m.winnerId && m.winnerId === m.guestId, tie: m.status === 'settled' && !m.winnerId });
              } catch {}
            }

            if (challengeCode) {
              try {
                const cj = await fetch(`/api/challenge/${encodeURIComponent(challengeCode)}/attempt`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ attemptScore: res?.score ?? 0, attemptTag: 'ATHLETE' }),
                }).then((r2) => (r2.ok ? r2.json() : null));
                if (cj && mine()) {
                  setChallengeResult({
                    beat: Boolean(cj.beat),
                    targetScore: Number(cj.targetScore ?? 0),
                    margin: Number(cj.margin ?? 0),
                    vs: typeof cj.vs === 'string' ? cj.vs : undefined,
                    rematchPath: typeof cj.rematch?.path === 'string' ? cj.rematch.path : undefined,
                  });
                }
              } catch {}
            }

            // Court Carnival relay: this stop's reward already posted above
            // through the normal pipeline — this only advances the run so
            // the recap can offer "next stop" instead of Replay/Hub.
            // a stop advances on the run whose card is up: REPLAY before this answered means the rematch is the stop's run
            if (carnivalFlag && mine()) {
              const updated = recordCarnivalResult(mode as CarnivalStop, {
                score: res?.score ?? 0,
                won: Boolean(res?.won),
              });
              setCarnivalRun(updated);
            }

            // Report to NEXUS sequencer (fire-and-forget; no-ops when disabled)
            if (j?.sessionId) {
              fetch('/api/nexus/session-result', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sessionId: j.sessionId,
                  mode,
                  score: res?.score ?? 0,
                  won: Boolean(res?.won),
                  duration: res?.duration ?? 0,
                  prqAfter: j?.prqAfter ?? 0,
                }),
              }).catch(() => {}); // best-effort, never block the recap
            }
          } else if (mine()) {
            // QA-H2: no answer after the retries — say so (the outbox re-sends it on the next game page), never a silent card
            setRecap({ xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, ...(j?.reason ? { unpaid: unpaidReason(j.reason, j.detail) } : !j ? { unpaid: 'NOT_SAVED' } : {}) });
          }
        })
        .catch(() => { if (mine()) setRecap({ xp: 0, shards: 0, credits: 0, prqDelta: 0, prqAfter: 0, unpaid: 'NOT_SAVED' }); });
    },
    [mode, storyNodeId, signatureFlag, arenaMatchId, carnivalFlag, mpCode, challengeCode]
  );

  // REPLAY IN PLACE (BRAINBRAWL-RESIDUAL, 2026-09-24): a game that can start its next match on the stage it already has
  // registers a restart (replay-in-place.ts). REPLAY then clears the card and calls it — no key bump, no remount, no splash.
  // A game that registers nothing (every other mode) remounts exactly as before.
  const inPlace = useRef<(() => boolean) | null>(null);
  const registerReplay = useCallback((fn: (() => boolean) | null) => { inPlace.current = fn; }, []);

  // QA-H1: a double-tap / mash on PLAY AGAIN is one replay (two went out in the same ms → two server runs, one orphaned).
  // Re-armed once the next run's result clears the card.
  const replaying = useRef(false);
  useEffect(() => { if (result !== null) replaying.current = false; }, [result]);
  const replay = () => {
    if (replaying.current) return;
    replaying.current = true;
    setResult(null);
    setRecap(null);
    setRecapCoins(null);
    setStoryReward(null);
    runSeq.current += 1;
    setArenaResult(null);
    setStoryRefused(null);
    setMpResult(null);
    setChallengeResult(null);
    setShareUrl(null);
    setShareState('idle');
    // the next run's evidence of play starts from zero, as a remount would start it — the game's record too: marked before
    // an in-place restart (it keeps the same harness run going, so only what comes after REPLAY is the rematch's)
    runMark.current = markRun(sessionStore.record());
    if (inPlace.current?.()) { inputCount.current = 0; serverRun.current = startServerRun(); return; }
    setGameKey((k) => k + 1);
  };
  // quality plan #6 (ui.pauseSheet): what the shared pause sheet's Restart and Quit do. Read only by the sheet, which only exists with
  // the switch on. Restart is the same replay PLAY AGAIN runs; a pause has no result to re-arm the double-tap latch, so it is re-armed here.
  const pauseActions: PauseActions = {
    restart: () => { replaying.current = false; replay(); replaying.current = false; },
    quit: () => router.push(leaveHref),
  };

  // Mint a shareable challenge link from this finished run (M13.4 K-factor loop).
  // PACK THE FIVE #3: `display` may be overridden — the dunk proof card mints the same link with the make/miss line.
  const shareChallenge = useCallback(async (displayOverride?: string) => {
    if (!result || feelOverridesUsed()) return;   // feel-panel: a run played with the owner's feel overrides is never minted as a challenge
    if (isFreeDanceResult(result)) return;   // lane/dance-extras-2: a free-dance run has no score for anyone to beat
    setShareState('minting');
    try {
      const j = await fetch('/api/challenge/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modeKey: mode,
          score: result.score ?? 0,
          display: displayOverride ?? result.headline ?? `${title} run`,
        }),
      }).then((r) => (r.ok ? r.json() : null));
      if (j?.path) {
        const url = withRef(`${window.location.origin}${j.path}`);   // lane/rewards-a (L8, rewards.shareRef): a verified adult's ?ref= code, else as before
        setShareUrl(url);
        try {
          if (navigator.share) await navigator.share({ title: 'Beat my FEL run', url });
          else await navigator.clipboard.writeText(url);
        } catch {
          try { await navigator.clipboard.writeText(url); } catch {}
        }
        setShareState('copied');
      } else {
        setShareState('idle');
      }
    } catch {
      setShareState('idle');
    }
  }, [result, mode, title]);

  // Pass 5 phase 3 (was PACK THE FIVE #3, dunk only): one proof line per mode from its own stats — lib/proofLine.ts.
  // ARENA-10PHASE P1/P2 (2026-09-07): ONE source of truth for an Arena run's W/L. The mode's rival (dunk's in-game rival, the 3PT
  // field) and the Triumph Arena house rival are different opponents, so the card read "You won the duel — +45 LC" over a
  // proof line that said "YOU LOST" (playtest d3d4a93, dunk 128–156 in-game vs a lower house draw; 3PT "Tie — refunded" vs
  // "LOST"). When the run was staked, the settlement is the verdict: headline, score line, proof line and the arena card all
  // read from it. A run whose submission never came back keeps the mode's own result (no arena card, no arena claim).
  const arenaVerdict: ProofVerdict | null = arenaMatchId && arenaResult && !arenaResult.refused
    ? (!arenaResult.settled ? 'PENDING' : arenaResult.result === 'tie' ? 'TIE' : arenaResult.iWon ? 'WON' : 'LOST')
    : null;
  const arenaOpp = arenaVerdict && arenaVerdict !== 'PENDING' ? arenaResult?.oppScore : undefined;
  // A staked run whose score the Arena REFUSED (422 over the mode's limit / a dunk card that doesn't add up, 409 closed or no
  // opponent) has no verdict at all — and the mode's own W/L is against its in-game rival, not the Arena. So the card claims
  // nothing: no trophy, no win headline, no proof line, nothing to share (review: gold trophy + 'BIG BRAIN' + 'You won' over
  // 'Score not accepted').
  const arenaRefused = Boolean(arenaMatchId && arenaResult?.refused);
  const proofLine = result && !arenaRefused ? proofLineFor(mode, {
    score: result.score,
    opponentScore: arenaOpp ?? result.opponentScore,
    won: arenaVerdict ? arenaVerdict === 'WON' : result.won,
    outcome: result.outcome, stats: result.stats,
    verdict: arenaVerdict ?? undefined,
  }) : null;
  const cardWon = arenaRefused ? false : arenaVerdict ? arenaVerdict === 'WON' : Boolean(result?.won);
  const cardHeadline = !result ? '' : arenaRefused ? 'SCORE NOT ACCEPTED' : arenaVerdict === 'WON' ? 'DUEL WON' : arenaVerdict === 'LOST' ? 'DUEL LOST' : arenaVerdict === 'TIE' ? 'DUEL TIED' : arenaVerdict === 'PENDING' ? 'SCORE LOCKED IN' : (result.headline ?? (result.won ? 'VICTORY' : 'SESSION COMPLETE'));
  const shareProof = useCallback(() => { if (proofLine) void shareChallenge(`PROOF · ${proofLine}`); }, [proofLine, shareChallenge]);

  // A PHONE HELD SIDEWAYS GETS THE WHOLE SCREEN.
  //
  // Measured at 844x390 before this: the stage is h-[calc(100dvh-3.25rem)], which assumes the header is all
  // that sits above it — but the container also has py-3. 56 (header) + 12 (pad) + 338 (stage) + 12 = 418 on a
  // 390px-tall screen, so the bottom of the game was 16px off the bottom of the phone AND the page scrolled,
  // which on a game means you can flick the thing you are playing off the screen.
  //
  // Landscape is detected by HEIGHT, not by a width breakpoint: a landscape phone is 844 across, wider than
  // plenty of laptops, so a width test gets it exactly backwards.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [immersive, setImmersive] = useState(false);
  // CONSOLE VIEW (console-view lane, 2026-10-06; lib/ui/consoleView.ts). Owner: "it looks bad when you screen mirror …
  // it needs to feel like a console game." The rule above was a landscape PHONE only, so a laptop or console browser on
  // a TV (1920x1080, 1280x720) kept the page: the header, a 1200 px column, a 16:10 window and a scrolling page. Every
  // sideways screen is now the console view, and the stage carries the HUD's height-scaled zoom and title-safe frame.
  const [layout, setLayout] = useState<ConsoleLayout>(() => consoleLayout(0, 0));
  const [fsAvailable, setFsAvailable] = useState(false);
  const [fsOn, setFsOn] = useState(false);

  useEffect(() => {
    const measure = () => {
      const l = consoleLayout(window.innerWidth, window.innerHeight);
      setLayout((prev) => (prev.console === l.console && prev.hudZoom === l.hudZoom && prev.safeX === l.safeX && prev.safeY === l.safeY ? prev : l));
      setImmersive(l.console);
    };
    measure();
    setFsAvailable(canFullscreen(stageRef.current));
    const onFs = () => setFsOn(isFullscreen());
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  // While the game owns the screen, the document must not scroll — a stray drag should move the player, not
  // the page. Restored on the way out, including if the component unmounts mid-game.
  useEffect(() => {
    if (!immersive && !fsOn) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [immersive, fsOn]);

  // viewport-fit=cover while a game is mounted (console-view, 2026-10-06). A phone held sideways — the screen that gets
  // mirrored to the TV — otherwise gives its notch side and home-indicator side to Safari, which paints them as page-colour
  // bars down both edges of the game. With cover the canvas runs edge to edge and the HUD keeps clear of the notch on its
  // own (env(safe-area-inset-*): the console frame in app/game-surface.css, TouchOverlay). Set here, not in a layout,
  // so only the game pages change; restored on the way out.
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta || /viewport-fit\s*=\s*cover/.test(meta.content)) return;
    const prev = meta.content;
    meta.content = `${prev}, viewport-fit=cover`;
    return () => { meta.content = prev; };
  }, []);

  const onFullscreen = useCallback(() => { void toggleFullscreen(stageRef.current); }, []);

  const fullBleed = immersive || fsOn;
  // IMPROVE-SCREENS PHASE 1 (lib/ui/stageFit.ts): on a phone held upright the header below wraps to two or three rows,
  // and the hosts' calc(100dvh-3.25rem) box assumed one — 1v1 and 3v3 ran 129 px off the bottom of a 390 x 844 phone.
  // While the page layout is up the stage reads the header's real height instead. Sideways, full screen and the stream
  // view are untouched (the attribute is not set there).
  const headerRef = useRef<HTMLElement | null>(null);
  const stageFit = useStageFit(headerRef, stageRef, !fullBleed && !streamOn);
  const stageFitOn = stageFit[STAGE_FIT_ATTR] !== undefined;
  // LOOK-SCREENS A1 (lib/ui/compactHeader.ts): on a phone held upright the header is one row (back · title · pause) and its
  // tools are drawn in the "⋯" menu. `compact.menu` is false on the server and the first client render, so the header keeps
  // its tools until the client knows the phone is upright (the CSS has already hidden them there: no shift).
  // The header itself is unchanged (CSS hides its tools upright); the menu draws its own BODY and graphics controls.
  const compact = useCompactHeader();
  const menuTools = compact.menu && !fullBleed && !streamOn
    ? <MenuGameTools body={<BodyControl />} graphics={<GraphicsToggle id="fel-graphics-menu" />} prq={realPrq ? bodyBadge : profile?.display}
        fullscreen={{ available: fsAvailable, on: fsOn, toggle: onFullscreen }} />
    : undefined;

  return (
    <div className={fullBleed ? 'flex h-[100dvh] flex-col overflow-hidden bg-[#050505]' : 'flex min-h-screen flex-col bg-[#050505]'}>
      {/* Sideways on a phone, the header is a fifth of the screen spent on a back link. It goes; the way out
          lives on the stage instead, where a thumb already is. */}
      <CompactHeaderStyle />
      <header data-game-chrome ref={headerRef} {...compact.header} className={`sticky top-0 z-40 border-b border-fel-wire-10 bg-[#050505]/85 backdrop-blur-md ${fullBleed || streamOn ? 'hidden' : ''}`}>
        {/* PHONE-FIRST-SCREEN (2026-10-17): the row WRAPS. It needs ~600 px in one line, and a 393 px phone squeezed its
            items into 3-4 line stacks and still ran 104 px off the right edge (graphics select and full screen cut off).
            Wrapped, a phone gets two rows: Home · title · BODY, then PRQ · graphics · full screen (measured natural widths
            75 + 108 + 76 and 166 + 118 + 32). BODY comes before the PRQ badge for that split; nothing is shortened. */}
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          {/* VENICE (improvement pass phase 1): a game opened from a Venice court goes back to that court from here too
              (the splash shows this header, not the stage's corner button); every other game keeps Home. */}
          <Link
            href={leaveHref === '/play' ? '/' : leaveHref}
            data-testid="game-header-back"
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-fel-wire-10 px-2.5 py-1.5 text-xs font-medium text-fel-white-60 transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF] min-h-11"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {leaveHref === '/play' ? 'Home' : leaveLabel(leaveHref)}
          </Link>
          <div className="min-w-0">
            <Title kind="sheet">{title}</Title>
            <p className="font-mono text-[12px] text-fel-white-50">{headerVenue(mode, venue, court)}</p>
          </div>
          {/* BODY CONTROL, for every mode at once. It is an input device, not a mode feature — poseControl maps
              a body to the same FelInput a gamepad produces and emitToLive posts it to whichever bus is running,
              so no mode file knows this exists. */}
          {/* IMPROVE-SCREENS PHASE 1: with the stage fitted to the header, the Pause button arriving at the start of play wrapped the
              header to one more row (117 -> 169 px on a 390 x 844 phone) and the stage shrank under the player mid-countdown (layout
              shift 0.006 -> 0.05 in 3v3, measured). A harness game holds its place from the first frame, so the header never moves. */}
          <div className="ml-auto flex items-center gap-3">
            {/* PRQ-REAL (prq.realOn 1): your body rating, or nothing. First in the pushed-right group, so its arrival moves nothing;
                not under 640 px, where that row is full (there it is in the game's menu) */}
            {bodyBadge && <span data-game-body className="hidden whitespace-nowrap rounded-md border border-fel-wire-15 px-2.5 py-1 font-mono text-xs text-fel-cyan sm:inline">{bodyBadge.badge}</span>}
            {stageFitOn && isBabylon(mode) ? <span data-fel-pause-slot className="grid h-11 w-11 shrink-0 place-items-center"><PauseButton /></span> : <PauseButton />}
            <BodyControl />
          </div>
          {/* EVERY-SCREEN P2: the badge's place is held while the profile loads (it arrived late and the wrapped row
              moved under it: layout shift on every game screen) */}
          {realPrq ? null : profile ? (
            <span
              className="whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-xs"
              style={{ borderColor: `${profile.display.color}55`, color: profile.display.color }}
            >
              {profile.display.badge}
            </span>
          ) : <span aria-hidden className="invisible whitespace-nowrap rounded-md border px-2.5 py-1 font-mono text-xs">PRQ — · NOT MEASURED</span>}
          <GraphicsToggle />   {/* visual-foundation: Auto / Performance / Quality, applied on the next load */}
          {/* EVERY-SCREEN P2: 44 px, and its place held until the browser says whether full screen exists (it appeared
              after the first paint and moved the row) */}
          {fsAvailable ? (
            <button
              type="button"
              onClick={onFullscreen}
              aria-label={fsOn ? 'Leave full screen' : 'Full screen'}
              className="grid h-11 w-11 place-items-center rounded-md border border-fel-wire-10 text-fel-white-50
                         transition-colors hover:border-[#00E5FF]/50 hover:text-[#00E5FF]"
            >
              {fsOn ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          ) : <span aria-hidden className="h-11 w-11" />}
        </div>
      </header>

      <div
        ref={stageRef}
        data-fel-stream={streamOn ? '1' : undefined}
        data-fel-console={fullBleed ? '1' : undefined}
        {...stageFit}
        style={fullBleed ? consoleStageVars(layout) as React.CSSProperties : undefined}
        className={fullBleed
          ? 'relative w-full flex-1 overflow-hidden'
          : 'relative mx-auto w-full max-w-[1200px] flex-1 px-2 py-3 sm:px-4'}
      >
        <StageFitStyle />
        <GameCaptureHud mode={mode} stageRef={stageRef} streamOn={streamOn} onStreamMode={setStreamOn} gameTools={menuTools} />
        {/* The two controls the header was carrying, as thumb-sized glass over the corner of the stage. Only
            while full-bleed — with the header up they would be a second copy of it. */}
        {fullBleed && !streamOn && (
          <div data-game-chrome data-fel-corner className="pointer-events-none absolute right-2 top-2 z-30 flex items-center gap-1.5">
            <PauseButton />
            <Link
              href={leaveHref}
              aria-label="Leave the game"
              className="pointer-events-auto grid h-11 w-11 place-items-center rounded-lg border border-fel-wire-15
                         bg-fel-backdrop-50 text-fel-white-70 backdrop-blur-md transition-colors hover:text-white fel-chrome-glass"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="pointer-events-auto"><BodyControl compact /></span>
            {fsAvailable && (
              <button
                type="button"
                onClick={onFullscreen}
                aria-label={fsOn ? 'Leave full screen' : 'Full screen'}
                className="pointer-events-auto grid h-11 w-11 place-items-center rounded-lg border border-fel-wire-15
                           bg-fel-backdrop-50 text-fel-white-70 backdrop-blur-md transition-colors hover:text-white fel-chrome-glass"
              >
                {fsOn ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
          </div>
        )}
        {!profile && unreachable && (
          <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-center">
            <p className="font-mono text-sm text-fel-white-80">Can&apos;t reach the server. Check your connection, then try again.</p>
            <button type="button" onClick={() => setProfileTry((n) => n + 1)} className="rounded-md border border-[#00E5FF]/60 px-4 py-2 font-mono text-sm text-[#00E5FF]">RETRY</button>
          </div>
        )}
        {profile && liveFeedReady ? (
          <>
            <PageDiagnostics mode={mode} active={!isBabylon(mode) && !result} />
            <PauseActionsContext.Provider value={pauseActions}>
            <ReplayInPlaceContext.Provider value={registerReplay}>
              <ThreeDErrorBoundary key={gameKey}>
                <Game grade={profile.grade} prq={profile.prq} prqDisplay={realPrq ? bodyBadge ?? undefined : profile.display} onEnd={handleEnd} {...(gameProps ?? {})} />
              </ThreeDErrorBoundary>
            </ReplayInPlaceContext.Provider>
            </PauseActionsContext.Provider>
          </>
        ) : !unreachable ? (
          <div role="status" className="flex h-[60vh] flex-col items-center justify-center gap-3">
            <Loader2 aria-hidden className="h-8 w-8 animate-spin text-[#00E5FF]" />
            <p className="text-[16px] text-fel-white-60">{GAME_LOADING}</p>
          </div>
        ) : null}

        {/* END SCREEN (owner, 2026-10-06): the sequenced, console-style finish — components/games/end-screen. The card reads
            exactly what this shell holds; what counts as a win stays decided above (cardWon / cardHeadline). Slots for the
            lanes building on it: extraActions (multiplayer) and sideCards (knowledge-feed). */}
        <AnimatePresence>
          {result && (
            <EndScreen
              key={runSeq.current}
              mode={mode}
              title={title}
              run={result}
              headline={cardHeadline}
              won={cardWon}
              proofLine={proofLine}
              arenaRefused={arenaRefused}
              arenaVerdict={arenaVerdict}
              staked={Boolean(arenaMatchId)}
              recap={recap}
              coins={recapCoins}
              storyNodeId={storyNodeId}
              storyReward={storyReward}
              storyRefused={storyRefused}
              mpResult={mpResult}
              challengeResult={challengeResult}
              arenaResult={arenaResult}
              carnivalRun={carnivalFlag ? carnivalRun : null}
              signatureRun={Boolean(signatureFlag)}
              share={{ state: shareState, url: shareUrl, onChallenge: () => void shareChallenge(), onProof: shareProof }}
              onReplay={replay}
              onNavigate={(href) => router.push(href)}
              /* MULTIPLAYER: a game friends can play together offers the couch (not on a staked run); KNOWLEDGE-FEED v1: one card for the idle moment */
              sideCards={<>{perfGradeOn(mode) && !arenaRefused && <PerfGradeCard mode={mode} run={result} live={perfLiveAtEnd.current} />}{focusGradeOn() && !keptEnd && !arenaRefused && <FocusGradeCard mode={mode} run={result} live={perfLiveAtEnd.current} />}{challengesOn() && !arenaRefused && CHALLENGE_MODES.includes(mode) && <ChallengesCard quiet={keptEnd} mode={mode} run={result} live={perfLiveAtEnd.current} recap={recap} />}{reputationOn() && !arenaRefused && <ReputationRunFeed quiet={keptEnd} mode={mode} run={result} live={perfLiveAtEnd.current} recap={recap} versusPlayer={Boolean(arenaMatchId)} />}{tournamentsOn() && !arenaRefused && !arenaMatchId && <TournamentRunFeed mode={mode} run={result} recap={recap} />}{!arenaMatchId && <PartyInvite modeId={mode} variant="card" />}<ShareFelCard where="end" /><LearnWhileYouWait compact /></>}   /* lane/perf-grade: the Performance Grade first (perf.grade) */   /* ShareFelCard: lane/rewards-a L8, rewards.shareButton */
              /* hoops-builder phase B (owner 2026-11-12): a casual 1v1 / 3v3 result offers the hoops builder (lib/creator/hoops/links.ts) */
              extraActions={resultsAction(mode, pageSearch())?.concat(cupActions(pageSearch()) ?? []) ?? cupActions(pageSearch())}   /* lane/hoops-online: + Back to the bracket on a Last Form Standing game */
            />
          )}
        </AnimatePresence>
      </div>

      {profile && scheme && !result && !babylonOwnsInput && !streamOn && <VirtualController scheme={scheme} />}
    </div>
  );
}
