'use client';

import dynamicImport from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Flame, ArrowRight, ExternalLink, X } from 'lucide-react';
import { prqGrade } from '@/lib/prq';
import { is3D, isBabylon } from '@/components/three/flags';
import { track, flush } from '@/lib/analytics';
import { AgeCard, AgeStep, ageBlockPresent, writeAgeBlockFlag } from '@/components/age-step';
import { firstRunCard } from '@/lib/ui/firstRun';   // look-screens A3 (ui.firstRunCard): /try's birth date on the sign-up card
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { lockTryAge, tabStorage, tryAgeBand } from '@/lib/privacy/tryAgeGate';   // TRY-AGE-PLACEHOLDER-1 (flag ageBands)
import { tryMinorPresent, writeTryMinorFlag } from '@/lib/privacy/tryMinorFlag';   // TRY-AGE-BANDS-FIX-1 F2 (flag ageBands)
import { readSessionAge } from '@/lib/screen/store';   // TRY-AGE-BANDS-FIX-1 F1 (flag ageBands)
import type { GameProps, GameResult } from '@/components/games/game-shell';
import { GameLoading } from '@/components/games/game-loading';
import { REVIEW_BUTTON_LABEL } from '@/lib/coach-store/storeOffers';   // STORE-OFFER-1 (a constant: no flag read on the client)
import { StageFitStyle, useStageFit } from '@/components/games/stage-fit';   // improve-screens phase 1 (ui.stageFitsHeader)
import { prefetchDunk } from '@/lib/try/prefetchDunk';   // improve-screens phase 2 (try.prefetchDunk)

const spinner = () => (
  <GameLoading />
);

const DunkGame2D = dynamicImport(() => import('@/components/games/dunk-game'), { ssr: false, loading: spinner });
const DunkGame3D = dynamicImport(() => import('@/components/games/dunk-game-3d'), { ssr: false, loading: spinner });
// Babylon dunk stage — the SAME host /play/dunk mounts.
const DunkBabylon = dynamicImport(() => import('@/components/games/dunk-babylon'), { ssr: false, loading: spinner });

/**
 * M13 Step 1 — "60 seconds to a dunk". A fully GUEST-playable dunk contest: no
 * auth, no /api/profile, no /api/sessions. We issue an anonymous guest token,
 * record the funnel events (play_now_click → first_dunk_judged), optionally
 * resolve a challenge attempt, then invite the guest to claim an athlete.
 * Server owns all grants/scores; nothing here mutates a real account.
 *
 * TIP-GUEST-TOKEN-HASH Part A (PRIVACY-CORE 1b, 2026-10-19): the year question comes FIRST, and nothing leaves the
 * browser before it is answered. Only an adult answer starts the guest (POST /api/guest, then play_now_click) and lets
 * analytics, the challenge attempt and the claim through. A blocked answer (or the block flag already present) writes
 * the constant flag and plays the run locally; a teen answer, or "play without saving", also plays locally with no
 * guest row and no telemetry until GUEST-SAVE C1 decides otherwise. The year itself is never sent or stored.
 */
type GuestGate = 'ask' | 'blocked' | 'local' | 'adult';

export function GuestDunkShell({ challengeCode, reviewHref = null, ageBands = false }: { challengeCode?: string | null; reviewHref?: string | null; /** TRY-AGE-PLACEHOLDER-1: TRY_AGE_BANDS_ENABLED (default off) */ ageBands?: boolean }) {
  // Engine selection must match /play/dunk: isBabylon FIRST, then the 3D
  // fallback. This shell checked only is3D, so the guest path — the PLAY NOW
  // button, and therefore the first thing every new player ever sees — mounted
  // the react-three-fiber dunk with the Meshy GLB avatar. That avatar is the
  // known-broken one (it is the reason PROCEDURAL_CHARACTERS defaults true), and
  // it T-POSES on screen. Gate 0 passing did not save this path, because this
  // path never used the Gate-0-compliant procedural rig at all.
  const babylon = isBabylon('dunkContest');
  const Fallback = (is3D('dunkContest') ? DunkGame3D : DunkGame2D) as React.ComponentType<GameProps>;
  const grade = prqGrade(50);
  const [gameKey, setGameKey] = useState(0);
  const [result, setResult] = useState<GameResult | null>(null);
  const [beat, setBeat] = useState<boolean | null>(null);
  const [rematch, setRematch] = useState<string | null>(null);
  // CHALLENGES-2: the result card (/c/<code>?r=<receipt>): both scores, who won, and sign-up to save it or to rematch
  const [resultHref, setResultHref] = useState<string | null>(null);
  // TRY-ONBOARD G1/G3: how many NIGHT CARDS this guest has finished. It is the "has
  // dunked at least once" gate for the claim offer, and it is a counter rather than a
  // flag because the claim is shown once — on the first card — and after that lives as
  // a quiet header link that is always reachable and never in front of the game.
  const [cards, setCards] = useState(0);
  // CLAIM-NOT-BLOCK: every CLAIM on this page opens a soft sheet over the live run, never a
  // same-tab /signup. A guest run is not saved anywhere, so a claim that navigates away is a
  // claim that throws the night (and GO AGAIN) away — the one trade this page must never ask.
  const [claimOpen, setClaimOpen] = useState(false);
  const [gate, setGate] = useState<GuestGate>('ask');
  // true only after an adult answer: the one state in which this shell may send anything carrying data
  const online = useRef(false);
  const started = useRef(false);
  const judged = useRef(false);

  // PERF-834-LCP (a): the age step's buttons are in the server HTML before React attaches their handlers — a tap at ~2 s was
  // dropped and the page sat on the question for minutes (DIAG Q1). They stay disabled, with a "Loading…" line, until mount.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);

  // IMPROVE-SCREENS PHASE 1 (lib/ui/stageFit.ts): the dunk host is calc(100dvh-3.25rem), but this header is taller than
  // 3.25rem and the stage has 12 px of padding above it, so on a phone held upright the bottom of the dunk sat under the
  // edge of the screen. The stage reads the header's real height instead (sideways, game-surface.css still rules).
  const headerRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageFit = useStageFit(headerRef, stageRef, true);

  // IMPROVE-SCREENS PHASE 2 (lib/try/prefetchDunk.ts): while the birth date is asked, the Babylon dunk's code chunk and the first
  // static files it asks for go into the browser cache, so the wait after CONTINUE is shorter. GETs of public files only, with no
  // cookies, no body and no query: nothing about the visitor (the answer still gates every request that carries data, below).
  // try.prefetchDunk 0 (shipped: the measured cut missed the bar; lib/try/prefetchDunk.ts) = nothing before the answer, as before.
  useEffect(() => {
    if (gate === 'ask' && hydrated && babylon) prefetchDunk();
  }, [gate, hydrated, babylon]);

  // A browser that already carries the block flag skips the question. Reads only; sends nothing.
  useEffect(() => {
    if (gate === 'ask' && ageBlockPresent()) setGate('blocked');
  }, [gate]);

  // TRY-AGE-BANDS-FIX-1 (Cyber F1 + F2), flag ageBands only: a teen / unknown / under-13 answer already given is never asked again.
  // F1: the tab's session lock is read once on mount, so a refresh does not show the question again ('under-13' -> blocked;
  // '13-17' or 'unknown' -> local; '18+' or none -> ask). F2: the browser-session flag (fel_try_minor) carries a teen answer into a
  // new tab, where the session lock is gone -> local. The block flag still wins. Reads only; sends nothing. Flag off: no change.
  useEffect(() => {
    if (!ageBands || ageBlockPresent()) return;
    const held = readSessionAge(tabStorage());
    if (held === 'under-13') setGate('blocked');
    else if (held === '13-17' || held === 'unknown' || tryMinorPresent()) setGate('local');
  }, [ageBands]);

  // Adult only: ensure an anonymous guest token exists, then record the play_now click.
  const startGuest = () => {
    online.current = true;
    setGate('adult');
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        await fetch('/api/guest', { method: 'POST' });
      } catch {}
      track('play_now_click', { target: 'dunk' });
      void flush();
    })();
  };
  const onAgeLocked = (year: number, birthDate?: string) => {
    if (ageBands) {
      // TRY-AGE-PLACEHOLDER-1: the full date picks the band; only the band is kept (the session lock), never the date
      const g = lockTryAge(tabStorage(), tryAgeBand(birthDate));
      if (g === 'adult') startGuest();
      else if (g === 'blocked') { writeAgeBlockFlag(); setGate('blocked'); }
      else { writeTryMinorFlag(); setGate('local'); }   // F2: a teen or unknown answer also writes the session-only flag
      return;
    }
    if (ageScreenOutcome(year) === 'adult') startGuest();
    else setGate('local');
  };
  const onAgeBlocked = () => {
    if (ageBands) lockTryAge(tabStorage(), 'under-13');   // TRY-AGE-PLACEHOLDER-1: a blocked answer holds for the session
    writeAgeBlockFlag();
    setGate('blocked');
  };

  const claimHref = challengeCode ? `/signup?c=${challengeCode}` : '/signup';

  const handleEnd = useCallback(
    async (res: GameResult) => {
      setResult(res);
      if (!online.current) return;
      track('first_dunk_judged', { card: 1 });
      void flush();
      if (challengeCode) {
        try {
          const j = await fetch(`/api/challenge/${challengeCode}/attempt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ attemptScore: res?.score ?? 0, attemptTag: 'GUEST' }),
          }).then((r) => (r.ok ? r.json() : null));
          if (j) {
            setBeat(Boolean(j.beat));
            if (j.rematch?.path) setRematch(j.rematch.path);
            if (typeof j.receipt === 'string') setResultHref(`/c/${encodeURIComponent(challengeCode)}?r=${encodeURIComponent(j.receipt)}`);
          }
        } catch {}
      }
    },
    [challengeCode],
  );

  // TRY-ONBOARD G1/G7: a NIGHT CARD is not the end of the run. The Babylon dunk keeps
  // its stage and its input through the card and resets itself when the guest says GO
  // AGAIN, so this handler banks the night and offers the claim — and touches nothing
  // that could stop play. In particular it never sets `result`, which is the state that
  // raises the wall below, and never bumps `gameKey`, which would remount the engine.
  const handleCard = useCallback(
    async (res: GameResult) => {
      setCards((c) => c + 1);
      if (!online.current) return;
      // the funnel event is the FIRST card, not every one of them — a continuous night
      // reaches this handler once a contest and would otherwise re-fire it all evening
      if (!judged.current) { judged.current = true; track('first_dunk_judged', { card: 1 }); void flush(); }
      if (challengeCode) {
        try {
          const j = await fetch(`/api/challenge/${challengeCode}/attempt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ attemptScore: res?.score ?? 0, attemptTag: 'GUEST' }),
          }).then((r) => (r.ok ? r.json() : null));
          if (j) {
            setBeat(Boolean(j.beat));
            if (j.rematch?.path) setRematch(j.rematch.path);
            if (typeof j.receipt === 'string') setResultHref(`/c/${encodeURIComponent(challengeCode)}?r=${encodeURIComponent(j.receipt)}`);
          }
        } catch {}
      }
    },
    [challengeCode],
  );

  // The 2D/3D fallback dunk has no in-mode reset, so its only way back is a remount —
  // that path keeps the modal AND the cold restart. The Babylon dunk never gets here.
  const replay = () => {
    setResult(null);
    setBeat(null);
    setRematch(null);
    setResultHref(null);
    setGameKey((k) => k + 1);
  };

  // While the sheet is up it owns the keyboard. InputBus listens on window in the BUBBLE phase and
  // maps Escape to START (pause) and any key to "GO AGAIN", so a capture-phase listener swallows
  // keydowns before the game sees them: Esc closes the sheet instead of pausing the run under it,
  // and Enter/Space still activate the sheet's own buttons (no preventDefault). Keyups pass, so a
  // key held when the sheet opened is still released in the mode.
  useEffect(() => {
    if (!claimOpen) return;
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') setClaimOpen(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [claimOpen]);

  // Secondary by construction: an outline button UNDER GO AGAIN that only opens the sheet. Adults only: a run that
  // started no guest session has nothing to claim.
  const claimLink = gate === 'adult' ? (
    <button
      type="button"
      onClick={() => setClaimOpen(true)}
      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/40 px-5 py-2.5 font-mono text-xs text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/10"
    >
      <Flame className="h-4 w-4" /> MAKE YOUR ATHLETE
    </button>
  ) : null;

  // The sheet. Sign-up opens in a NEW TAB and the sheet closes itself; this tab — the stage, the
  // card, GO AGAIN — is never touched. HONEST-CLAIM: the guest cookie rides along, but signup only
  // closes the funnel on it (`app/api/signup/route.ts`); no score from this run reaches the account.
  // So the copy promises future scores, never this run — until a real guest save ships.
  // KEEP DUNKING / ✕ / Esc / the backdrop all just close it.
  const claimSheet = (
    <AnimatePresence>
      {claimOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-fel-backdrop-50 px-4"
          onClick={() => setClaimOpen(false)}
          data-testid="claim-sheet"
        >
          <motion.div
            role="dialog"
            aria-label="Make your athlete"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="fel-panel relative w-full max-w-sm rounded-2xl p-6 text-center"
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setClaimOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1 text-fel-white-50 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="fel-heading text-xl font-bold text-white">Make your athlete</p>
            <p className="mt-1 text-xs text-fel-white-60">
              Create an account to save future scores, earn XP, climb the season track and challenge friends. Sign-up opens in a new tab — your contest stays right here.
            </p>
            <a
              href={claimHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => { track('guest_claim', { converted: true }); void flush(); setClaimOpen(false); }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/50 px-5 py-2.5 font-mono text-xs text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/10"
            >
              <ExternalLink className="h-4 w-4" /> OPEN SIGN-UP (NEW TAB)
            </a>
            <button
              type="button"
              onClick={() => setClaimOpen(false)}
              className="mt-3 w-full rounded-xl bg-[#00E5FF] px-5 py-3 fel-heading text-base font-bold text-black transition-transform hover:scale-[1.02]"
            >
              KEEP DUNKING
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#050505]">
      <header ref={headerRef} className="sticky top-0 z-40 border-b border-fel-wire-10 bg-[#050505]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-2.5">
          {/* DUNK-VISUAL-POLISH: on /try the brand is the only thing in the chrome above a live run, and it was a link
              HOME — one stray click on the header and a guest's contest is gone, with no confirm and nothing to come
              back to (a guest run is not saved anywhere). It stays plain text while the run is live and becomes the
              way out again once the card is up, which is this shell's "quit". */}
          {/* VISUAL-PASS-3: at 390 px the full name, the guest pill and QUIT did not fit one row, so the name broke in two and
              the pill in two (measured: a 71 px header for one line of content). On a phone the name is the app's short mark
              (FEL, as the signed-in bar writes it) and nothing in the row wraps; from 640 px it is the full name, as before.
              With RESULT or CLAIM also in the row, a phone's pill keeps to GUEST. */}
          {result ? (
            <Link href="/" className="fel-heading whitespace-nowrap text-lg font-bold text-white" aria-label="Final Evolution Lab">
              <span className="text-[#00E5FF] fel-glow-cyan sm:hidden">FEL</span>
              <span className="hidden sm:inline"><span className="text-[#00E5FF] fel-glow-cyan">FINAL EVOLUTION</span> LAB</span>
            </Link>
          ) : (
            <span className="fel-heading whitespace-nowrap text-lg font-bold text-white" aria-label="Final Evolution Lab">
              <span className="text-[#00E5FF] fel-glow-cyan sm:hidden">FEL</span>
              <span className="hidden sm:inline"><span className="text-[#00E5FF] fel-glow-cyan">FINAL EVOLUTION</span> LAB</span>
            </span>
          )}
          <span className="ml-auto whitespace-nowrap rounded-md border border-[#00FF9D]/40 px-2.5 py-1 font-mono text-[12px] text-[#00FF9D]">
            GUEST<span className={!result && (!!resultHref || (gate === 'adult' && cards > 0)) ? 'hidden sm:inline' : undefined}> · NO ACCOUNT NEEDED</span>
          </span>
          {/* TRY-ONBOARD G3: after the first night the claim is ALWAYS reachable and NEVER in
              front of the game — one quiet link in the chrome. The old shape was the opposite:
              a full-screen modal whose primary button left the page, with DUNK AGAIN as a small
              grey afterthought beside it. */}
          {resultHref && !result && (
            <Link
              href={resultHref}
              className="inline-flex min-h-[40px] items-center rounded-md border border-[#FFD700]/40 px-3 font-mono text-[12px] text-[#FFD700] transition-colors hover:bg-[#FFD700]/10"
              data-action="challenge-result"
            >
              RESULT
            </Link>
          )}
          {gate === 'adult' && cards > 0 && !result && (
            <button
              type="button"
              onClick={() => setClaimOpen(true)}
              className="inline-flex min-h-[40px] items-center rounded-md border border-[#00E5FF]/40 px-3 font-mono text-[12px] text-[#00E5FF] transition-colors hover:bg-[#00E5FF]/10"
            >
              CLAIM
            </button>
          )}
          {/* …and because the brand no longer navigates, the way out is named. A guest run is not saved, so leaving is
              a real decision and it should look like one rather than hiding under the logo. */}
          {!result && (
            <Link
              href="/"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-fel-wire-25 px-3 font-mono text-[12px] text-white/75 transition-colors hover:border-white/40 hover:text-white"
            >
              QUIT
            </Link>
          )}
        </div>
      </header>

      {/* CONTROLLER-TRY-FIX item 1 (C1): while the stage is live the game owns the pad (lib/nav/focus.ts OWNS_INPUT), so the site's menu
          focus stands aside: pad A no longer focuses and clicks the header QUIT, and pad B no longer runs history.back(). The age step,
          the claim sheet and the result modal keep pad navigation (the attribute is off there). The age gate itself is untouched. */}
      <div ref={stageRef} {...stageFit} className="relative mx-auto w-full max-w-[1200px] flex-1 px-2 py-3 sm:px-4" data-own-input={gate !== 'ask' && !claimOpen && !result ? '' : undefined}>
        <StageFitStyle />
        {gate === 'ask' ? (
          <div className="py-10" data-testid="guest-age-step">
            <AgeCard on={firstRunCard()}>
            <AgeStep mode="signup" onLocked={onAgeLocked} onBlocked={onAgeBlocked} ready={hydrated} />
            <button
              type="button"
              onClick={() => setGate('local')}
              disabled={!hydrated}
              aria-busy={!hydrated}
              className="mx-auto mt-4 block min-h-[44px] px-4 font-sans text-[14px] font-medium text-fel-white-70 underline-offset-4 transition-colors hover:text-white hover:underline disabled:cursor-wait disabled:opacity-60"
            >
              Play without saving
            </button>
            {!hydrated && (
              <p role="status" className="mt-2 text-center font-mono text-[12px] text-fel-white-50">Loading…</p>
            )}
            </AgeCard>
          </div>
        ) : babylon ? (
          // G7: NO `key={gameKey}` on this one. The Babylon dunk resets itself in place;
          // remounting it would dispose the engine and cold-boot the venue, the rig and the
          // 3-2-1 for what the mode does on the next frame.
          <DunkBabylon
            grade={grade}
            prq={50}
            continuous
            guest
            onEnd={handleEnd}
            onCard={handleCard}
            cardSlot={cards === 1 ? claimLink : null}
          />
        ) : (
          <Fallback key={gameKey} grade={grade} prq={50} onEnd={handleEnd} />
        )}

        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-fel-backdrop-75 px-4 backdrop-blur-sm"
            >
              <motion.div
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', damping: 22 }}
                className="fel-panel w-full max-w-md rounded-2xl p-7 text-center"
              >
                <Trophy className={`mx-auto h-12 w-12 ${result.won ? 'text-[#FFD700]' : 'text-white/50'}`} />
                <h2 className="fel-heading mt-3 text-4xl font-bold text-white">
                  {result.headline ?? 'NICE DUNK'}
                </h2>
                <p className="mt-1 font-mono text-sm text-fel-white-50">Score {result.score}</p>

                {challengeCode && beat !== null && (
                  <div
                    className={`mt-4 rounded-lg border px-4 py-2 font-mono text-sm ${
                      beat
                        ? 'border-[#00FF9D]/40 bg-[#00FF9D]/10 text-[#00FF9D]'
                        : 'border-[#FF3366]/40 bg-[#FF3366]/10 text-[#FF3366]'
                    }`}
                  >
                    {beat ? 'YOU BEAT THE CHALLENGE!' : 'So close — try again to beat it'}
                  </div>
                )}

                {/* CLAIM-NOT-BLOCK: the 2D/3D fallback card had the same inversion — a filled CLAIM
                    that left the page over a grey DUNK AGAIN. GO AGAIN is the primary here too. */}
                <button
                  onClick={replay}
                  className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#00E5FF] px-6 py-3.5 fel-heading text-lg font-bold text-black transition-transform hover:scale-[1.02]"
                >
                  GO AGAIN
                </button>
                {claimLink}
                {/* STORE-OFFER-1: "Book a review" — only when the server passed the review listing (store flag on) and the age step
                    said adult (the existing gate; "Play without saving" never shows it) */}
                {reviewHref && gate === 'adult' && (
                  <Link
                    href={reviewHref}
                    data-action="book-review"
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#FFD700]/40 px-6 py-3 font-mono text-xs text-[#FFD700] transition-colors hover:bg-[#FFD700]/10"
                  >
                    {REVIEW_BUTTON_LABEL} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}

                <div className="mt-4 flex items-center justify-center gap-3">
                  {resultHref && (
                    <Link
                      href={resultHref}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFD700]/40 px-4 py-2 font-mono text-xs text-[#FFD700] transition-colors hover:bg-[#FFD700]/10"
                    >
                      CHALLENGE RESULT <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {rematch && (
                    <Link
                      href={rematch}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#A855F7]/40 px-4 py-2 font-mono text-xs text-[#A855F7] transition-colors hover:bg-[#A855F7]/10"
                    >
                      REMATCH LINK <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {claimSheet}
      </div>
    </div>
  );
}
