'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { signIn, signOut } from 'next-auth/react';
import { AgeStep, AgeTurnAway, ageBlockPresent } from '@/components/age-step';
import { signupErrorMessage } from '@/lib/ui/friendlyErrors';
import { ModeCarousel } from '@/components/onboarding/mode-carousel';
import { PathPicker } from '@/components/onboarding/path-picker';
import { MODE_INFO, canonicalModeKey } from '@/lib/game-data';
import {
  DEFAULT_FIRST_GAME, destinationFor, pathFor, resolveFirstGame, type OnboardingPath,
} from '@/lib/onboarding/firstRun';
import { FIRST_WINS } from '@/lib/onboarding/firstWin';
import { readFirstTouch, signupAttribution } from '@/lib/marketing/utm';
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { track } from '@/lib/analytics';
import { motion } from 'framer-motion';
import { Loader2, Check } from 'lucide-react';
import { CURRENT_POLICY_VERSION } from '@/lib/policies';
import { AUTH_RATE_LIMITED, AUTH_SERVICE_UNAVAILABLE } from '@/lib/auth-errors';
import { loginPath, safeLoginNext, safePostSignInDestination } from '@/lib/auth/safeNext';
import {
  challengeCodeFromReturnPath,
  challengeLoginHref,
  challengeReturnPath,
  challengeSignupHref,
} from '@/lib/social/challenge-routes';
import { toast } from 'sonner';
import { KitButton } from '@/components/ui/fel/kit-button';

// M8.6 — landing hook: marquee sports so the pre-auth page actually shows what
// FEL is. Imagery lives in /public/venues. // TUNE(elijah)


export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  // M8.6 — sport chosen before credential commitment (signup). Persisted so it can
  // greet the athlete after they land inside the lab. Cosmetic onboarding only.

  // Phase 5 — referral attribution. A ?ref=CODE from a shared link is captured
  // here (and persisted by EmailCapture) so it survives the hop to /signup.
  const [refCode, setRefCode] = useState<string | null>(null);
  // A /c/<code> challenge, or any other safe ?next=, survives the hop between login and signup.
  const [challengeCode, setChallengeCode] = useState<string | null>(null);
  const [returnPath, setReturnPath] = useState<string | null>(null);
  // WHAT THEY CAME FOR, asked before they commit to anything (ONB-01: play / train / learn / teach / create). Sending
  // everybody to the same shelf loses most of them; each answer lands on its own first win (lib/onboarding/firstWin.ts).
  const [path, setPath] = useState<OnboardingPath>('play');
  const [firstGame, setFirstGame] = useState<string>(DEFAULT_FIRST_GAME);
  // The creator whose card or QR brought them, resolved from ?ref by /api/onboarding/host.
  const [host, setHost] = useState<{ name: string; mode: string | null; accent: string | null } | null>(null);
  // AGE-SCREEN: the year is locked in page memory before any credential field renders. A block replaces the form.
  const [birthYear, setBirthYear] = useState<number | null>(null);
  // FN-BOX-1b: the full date the age step locked with the year ('YYYY-MM-DD'); the server stores it as User.dob.
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [turnedAway, setTurnedAway] = useState(false);
  // Teach is offered only once the age step says verified adult (null until it is locked: held meanwhile).
  const isAdult = birthYear === null ? null : ageScreenOutcome(birthYear) === 'adult';
  useEffect(() => { if (path === 'teach' && isAdult !== true) setPath('play'); }, [path, isAdult]);

  useEffect(() => {
    // The last game they picked, so somebody coming back is offered what they chose before rather than the default.
    try {
      // HOTFIX (2026-09-24): a pick saved under an old key ('musicAcademy', 'velocitykart') is read as its current key.
      const saved = canonicalModeKey(localStorage.getItem('fel:firstGame'));
      if (saved && MODE_INFO[saved]?.href) setFirstGame(saved);
    } catch { /* a blocked or empty store is not an error here */ }
    try {
      const url = new URL(window.location.href);
      const directChallenge = url.searchParams.get('c');
      const nextParam = url.searchParams.get('next');
      setChallengeCode(directChallenge || challengeCodeFromReturnPath(nextParam));
      setReturnPath(safeLoginNext(nextParam));
      const fromUrl = url.searchParams.get('ref');
      const stored = localStorage.getItem('fel:ref');
      const code = (fromUrl || stored || '').toUpperCase();
      if (code) {
        setRefCode(code);
        localStorage.setItem('fel:ref', code);
      }
    } catch { /* ignore */ }
  }, []);

  // WHOSE LINK THIS IS DECIDES THE FIRST GAME. A card scanned at a court already pays its owner shards
  // (lib/creator/share-link.ts); until now it had no say in what the person it recruited actually landed on.
  // Their signature mode is that say. Resolved server-side, because a referral code should not expose a lookup
  // of anybody's account from the client.
  useEffect(() => {
    if (!refCode) return;
    let live = true;
    fetch(`/api/onboarding/host?ref=${encodeURIComponent(refCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!live || !j?.host) return;
        setHost(j.host);
        if (j.host.mode) setFirstGame(j.host.mode);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [refCode]);



  const rememberGame = (key: string) => {
    setFirstGame(key);
    try { localStorage.setItem('fel:firstGame', key); } catch { /* per-viewer convenience only */ }
  };

  const submit = async (e: React.FormEvent) => {
    e?.preventDefault?.();
    if (loading) return;
    setLoading(true);
    try {
      if (mode === 'signup') {
        if (!policyAccepted) {
          toast.error('Please accept the Terms of Service and Privacy Policy');
          setLoading(false);
          return;
        }
        // ONB-04: where the first visit came from (utm_* / ?ref, kept first-party by AttributionCapture), sent once, with
        // the account. Nothing at all when the visit carried no tags.
        let utm: ReturnType<typeof signupAttribution>;
        try { utm = signupAttribution(readFirstTouch(window.localStorage)); } catch { utm = undefined; }
        const res = await fetch('/api/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, name, policyVersion: CURRENT_POLICY_VERSION, birthYear, ...(birthDate ? { birthDate } : {}), ...(refCode ? { ref: refCode } : {}), ...(utm ? { utm } : {}) }),
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error(signupErrorMessage(j?.error));   // LANG-PASS L2: a code or a database line becomes words
          setLoading(false);
          return;
        }
      }
      const result = await signIn('credentials', { email, password, redirect: false });
      // Signing in while the block flag is set shows the turn-away and signs out. The flag carries no age and no id.
      if (mode === 'login' && ageBlockPresent()) {
        await signOut({ redirect: false });
        setTurnedAway(true);
        setLoading(false);
        return;
      }
      if (result?.error) {
        // Only claim the credentials are wrong when they actually are. A
        // backend that cannot reach its database also fails sign-in, and
        // telling the athlete to check their password sends them chasing a
        // problem they cannot fix.
        // RATE-LIMIT-WIRE: too many tries for this email (or address) is its own answer, not a wrong password.
        toast.error(
          result.error.includes(AUTH_SERVICE_UNAVAILABLE)
            ? 'Sign-in is down for a moment on our side. Your password is fine. Try again in a minute.'
            : result.error.includes(AUTH_RATE_LIMITED)
              ? 'Too many sign-in attempts. Please wait a few minutes, then try again.'
              : 'Invalid email or password'
        );
        setLoading(false);
        return;
      }
      // Land them in the thing they said they came for, not on a menu about it.
      // S-16: a ?next= that is a same-origin path wins, on login and on signup. Absolute and
      // protocol-relative URLs are ignored. A challenge code returns to /c/<code> first.
      let nextRaw: string | null = null;
      try { nextRaw = new URL(window.location.href).searchParams.get('next'); } catch { /* keep the fallback */ }
      // LOGIN-LOOP-FIX (2026-10-04): every post-sign-in landing below is a FULL navigation
      // (window.location.replace), never router.replace. Login prefetches the default game's route while still
      // logged out (ModeCarousel), and the Next.js router cache keeps that prefetch's redirect-to-login response;
      // a client-side router.replace right after signIn reused that stale cached redirect and bounced straight
      // back to /login?next=..., which bounced again — the observed loop. A full navigation always re-requests
      // the destination from the server with the just-set session cookie, so it can never read a cached
      // logged-out redirect.
      if (mode === 'signup' && challengeCode) {
        window.location.replace(challengeReturnPath(challengeCode));
        return;
      }
      // Teach is for verified adults; anyone else who somehow holds it lands on train (pathFor). Play keeps the creator's
      // game first: a scanned card still opens the creator's signature mode (resolveFirstGame).
      const landing = pathFor(path, { adult: isAdult === true });
      if (mode === 'signup') track('path_chosen', { path: landing, where: 'signup' });
      const fallback = destinationFor(landing, resolveFirstGame({ creatorMode: host?.mode, chosen: firstGame }));
      // safePostSignInDestination (not loginDestination) also refuses a ?next= that points back at /login itself
      // (bare, or nested as next=/login?next=/login), so a crafted or re-encoded query cannot recreate the loop.
      const dest = safePostSignInDestination(nextRaw, fallback);
      if (mode === 'login') {
        try {
          const gate = await fetch('/api/account/birth-year');
          if (gate.ok) {
            const j = await gate.json().catch(() => ({}));
            if (j?.blocked) {
              await signOut({ redirect: false });
              setTurnedAway(true);
              setLoading(false);
              return;
            }
            if (j?.needed) {
              window.location.replace(`/age?next=${encodeURIComponent(dest)}`);
              return;
            }
          }
        } catch { /* a failed GET falls through to the destination */ }
      }
      window.location.replace(dest);
    } catch {
      toast.error('Something went wrong');
      setLoading(false);
    }
  };

  if (turnedAway) return <AgeTurnAway />;

  const credentialsOpen = mode === 'login' || birthYear !== null;
  // EVERY-SCREEN P7 (owner, 2026-11-11): the birth date first; "What did you come for?" and the first game come after it is
  // confirmed. Same questions, same words, in that order.
  const choicesOpen = mode === 'signup' && birthYear !== null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050505] px-3 py-6 sm:px-4">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#00E5FF]/10 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-[#A855F7]/10 blur-[120px]" />
      </div>
      {/* LOGIN-NO-PAINT (2026-10-20): no `opacity: 0` in `initial`. framer-motion writes `initial` into the server
          HTML, so the whole card (title, email, password, ENTER THE LAB) shipped as style="opacity:0" and stayed
          invisible until the client bundle hydrated and ran the fade. On a phone that is a blank page for as long as
          the JS takes, and for good if it never runs. The slide-in stays; the card paints from the first byte. */}
      <motion.div
        initial={{ y: 24 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.5 }}
        className={`fel-panel relative w-full rounded-2xl p-5 sm:p-8 ${mode === 'signup' ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <div className="mb-5 text-center">
          {/* The owner's own crest, not a stock lightning bolt in a rounded square. The supplied file is black
              line art on opaque white, so it ships prepared as a white-on-transparent mark — see
              public/brand/README.md. */}
          <Image
            src="/brand/crest-light.png"
            alt=""
            width={132}
            height={140}
            priority
            className="mx-auto mb-2 h-[72px] w-auto opacity-90 sm:h-[92px]"
          />
          <h1 className="fel-heading text-[30px] font-bold leading-none sm:text-4xl">
            <span className="text-[#00E5FF] fel-glow-cyan">FINAL EVOLUTION</span> LAB
          </h1>
          <p className="mx-auto mt-2 max-w-xs text-[14px] text-fel-white-55 sm:max-w-none sm:text-sm">
            {mode === 'login'
              ? 'Real sports. Real training. Real stats.'
              : 'Pick your arena, then create your athlete profile.'}
          </p>
        </div>

        {mode === 'signup' && (
          <div className="mb-6">
            <AgeStep mode="signup" onLocked={(y, d) => { setBirthYear(y); setBirthDate(d); }} onBlocked={() => setTurnedAway(true)} />
          </div>
        )}

        {/* WHO SENT THEM. A scanned card already pays its owner; now it also greets the person it recruited and
            decides what they open on. Their colour carries through the whole arrival. */}
        {host && (
          <div
            className="mb-5 flex items-center gap-3 rounded-2xl border px-4 py-3"
            style={{
              borderColor: `${host.accent ?? '#00E5FF'}40`,
              background: `${host.accent ?? '#00E5FF'}0D`,
            }}
          >
            <span
              aria-hidden
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-[14px] font-black text-black"
              style={{ background: host.accent ?? '#00E5FF' }}
            >
              {host.name.slice(0, 1).toUpperCase()}
            </span>
            <p className="min-w-0 text-[14px] leading-snug text-fel-white-70">
              <span className="font-bold text-white">{host.name}</span> sent you
              {host.mode && MODE_INFO[host.mode] && path === 'play' && (
                <> — you are starting in <span className="font-bold text-white">{MODE_INFO[host.mode].name}</span>.</>
              )}
            </p>
          </div>
        )}

        {/* THE WAYS IN (ONB-01). This used to be six hardcoded sports that saved your answer to localStorage and then
            sent you to the home page regardless; then two (play or body). Asking is only worth doing if the answer
            changes where you land, and each of the five lands on its own first win. */}
        {choicesOpen && (
          <div className="mb-5">
            <PathPicker value={path} onChange={setPath} adult={isAdult} />
          </div>
        )}

        {/* The games, as a rail you swipe. The focused card preloads its mode so entry is instant. */}
        {choicesOpen && path === 'play' && (
          <div className="mb-6">
            <ModeCarousel lead={host?.mode ?? null} value={firstGame} onChange={rememberGame} accent={host?.accent} />
          </div>
        )}

        {choicesOpen && path !== 'play' && (
          <div className="mb-6 rounded-2xl border p-4" data-first-win-preview={path}
            style={{ borderColor: `${FIRST_WINS[path].accent}40`, background: `${FIRST_WINS[path].accent}0A` }}>
            <p className="font-mono fel-face-app text-[12px] font-bold uppercase tracking-[0.16em]" style={{ color: FIRST_WINS[path].accent }}>Your first win</p>
            <p className="fel-heading mt-1 text-[14px] font-bold text-white">{FIRST_WINS[path].title}</p>
            <p className="mt-1.5 text-[16px] leading-relaxed text-fel-white-60">
              {FIRST_WINS[path].steps[0].text} About {FIRST_WINS[path].aboutSec} seconds, right after you join.
            </p>
          </div>
        )}

        {/* SIGNING IN: the games, so the page shows the product rather than a lonely pair of fields. */}
        {mode === 'login' && (
          <div className="mb-6">
            <ModeCarousel value={firstGame} onChange={rememberGame} />
          </div>
        )}

        {credentialsOpen && <form onSubmit={submit} className="mx-auto max-w-md space-y-4">
          {mode === 'signup' && (
            <input
              type="text"
              aria-label="Athlete name"
              placeholder="Athlete name"
              value={name}
              onChange={(e) => setName(e?.target?.value ?? '')}
              className="w-full rounded-md border border-fel-wire-10 bg-[#16161A] px-4 py-3 text-sm text-white placeholder-white/50 outline-none transition-colors focus:border-[#00E5FF]/60"
            />
          )}
          <input
            type="email"
            required
            aria-label="Email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e?.target?.value ?? '')}
            className="w-full rounded-md border border-fel-wire-10 bg-[#16161A] px-4 py-3 text-sm text-white placeholder-white/50 outline-none transition-colors focus:border-[#00E5FF]/60"
          />
          <input
            type="password"
            required
            minLength={6}
            aria-label="Password"
            placeholder="Password (6+ characters)"
            value={password}
            onChange={(e) => setPassword(e?.target?.value ?? '')}
            className="w-full rounded-md border border-fel-wire-10 bg-[#16161A] px-4 py-3 text-sm text-white placeholder-white/50 outline-none transition-colors focus:border-[#00E5FF]/60"
          />
          {mode === 'signup' && (
            // EVERY-SCREEN P7 (owner, 2026-11-11): a real checkbox, named by its label's words, usable from the keyboard and by a
            // screen reader; the box beside it is its picture. Same words, same rule: it must be ticked to continue.
            <label className="flex min-h-11 items-start gap-3 cursor-pointer select-none">
              <input type="checkbox" checked={policyAccepted} onChange={(e) => setPolicyAccepted(e.target.checked)} className="peer sr-only" data-terms-tick />
              <span
                aria-hidden
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#00E5FF] ${
                  policyAccepted ? 'border-[#00E5FF] bg-[#00E5FF]/20' : 'border-fel-wire-20 bg-[#16161A]'
                }`}
              >
                {policyAccepted && <Check className="h-3.5 w-3.5 text-[#00E5FF]" />}
              </span>
              <span className="text-xs text-fel-white-50 leading-relaxed">
                I agree to the{' '}
                <a href="/terms" target="_blank" className="text-[#00E5FF] hover:underline">Terms of Service</a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" className="text-[#00E5FF] hover:underline">Privacy Policy</a>.
              </span>
            </label>
          )}
          <KitButton kit="primary"
            type="submit"
            disabled={loading || (mode === 'signup' && !policyAccepted)}
            className="fel-heading flex w-full items-center justify-center gap-2 rounded-md bg-[#00E5FF] py-3 text-[20px] font-bold text-black transition-all hover:bg-[#00E5FF]/85 hover:shadow-[0_0_24px_rgba(0,229,255,0.45)] disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : mode === 'login' ? 'ENTER THE LAB' : 'BEGIN EVOLUTION'}
          </KitButton>
        </form>}
        <p className="mt-6 text-center text-sm text-fel-white-50">
          {mode === 'login' ? (
            <>
              New athlete?{' '}
              <Link href={challengeCode ? challengeSignupHref(challengeCode) : returnPath ? `/signup?next=${encodeURIComponent(returnPath)}` : '/signup'} className="inline-flex min-h-11 items-center font-semibold text-[#00E5FF] hover:underline">
                Create account
              </Link>
            </>
          ) : (
            <>
              Already registered?{' '}
              <Link href={challengeCode ? challengeLoginHref(challengeCode) : returnPath ? loginPath(returnPath) : '/login'} className="inline-flex min-h-11 items-center font-semibold text-[#00E5FF] hover:underline">
                Sign in
              </Link>
            </>
          )}
        </p>
        {/* M12.7 — legal links reachable from the login view, mirroring signup. */}
        {mode === 'login' && (
          <p className="mt-4 text-center text-xs text-fel-quiet">
            <a href="/terms" target="_blank" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-[#00E5FF] hover:underline">Terms</a>
            <span className="mx-2">·</span>
            <a href="/privacy" target="_blank" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-[#00E5FF] hover:underline">Privacy</a>
            <span className="mx-2">·</span>
            <a href="/support" target="_blank" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-[#00E5FF] hover:underline">Support</a>
            {/* HOTFIX (2026-09-24): the licence notices sit with the other legal links, named so they do not read as
                the Lab Credits wallet. */}
            <span className="mx-2">·</span>
            <a href="/credits" target="_blank" className="inline-flex min-h-11 min-w-11 items-center justify-center hover:text-[#00E5FF] hover:underline">Credits &amp; licences</a>
          </p>
        )}
      </motion.div>
    </div>
  );
}
