'use client';

// StatusRail — the one bar at the top of a signed-in app.
//
// What it replaces: AppHeader, mounted by hand on thirty-three pages, carrying the logo, a PRQ chip, a COACH door,
// a TRAIN door, a FUEL door, a wallet chip, an LC chip, a metrics chip and a sign-out button. Nine things in a row,
// most of them shouting in a different colour. That header is the clutter, and three of its doors are now tabs or
// live inside one — Train owns the coach product, the programming and the Fuel floor, Profile owns the wallet.
//
// So the rail keeps only what is true everywhere and belongs nowhere else: who you are (PRQ), what you have
// (wallet), and the way out. On a desktop the three tabs sit in the middle of it, because one bar reads as one
// piece of furniture and a bar plus a floating pill reads as two. On a phone the tabs stay at the bottom where a
// thumb is, and the rail is just the status strip.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signOut, useSession } from 'next-auth/react';
import { BarChart3, BookOpen, LogOut } from 'lucide-react';
import { WALLET_REFRESH_EVENT } from '@/components/wallet-chip';
import { DualWalletChip } from '@/components/dual-wallet-chip';
import { STORE_HOME } from '@/lib/nav/store';
import { readPrqDisplay, type PrqDisplay } from '@/lib/prq-display';
import { TabBar, chromeHiddenFor } from '@/components/shell/tab-bar';
import { isSignedInOnly } from '@/lib/screen/config';
// A11-02 / A11-05 (2026-10-25): pad and remote focus in the menus, and the couch view — mounted here, once, for every page
import { useMenuFocus } from '@/components/shell/use-menu-focus';
// PREMIUM-UI P3: the app's Motion setting onto <html> (data-fel-motion), so the CSS motion tokens honour it on every page
import { useMotionAttr } from '@/components/ui/fel/use-motion-attr';
import { ringGeometry } from '@/components/ui/fel/stat-ring';
import { t } from '@/lib/i18n';
import { v2GlassPageProps } from '@/lib/ui/visualV2Glass';
import { prqRealOn } from '@/lib/prq-real/knob';
import { readBodyWho, type BodyWho } from '@/lib/prq-real/mark';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { useBodyMark } from '@/components/prq-real/mark';
import { RATING_MAX, RATING_MIN } from '@/lib/prq-real/curve';
import { compactAppHeader } from '@/lib/ui/firstRun';   // look-screens A3: the phone's rail is one row

// QA P0-01: the chip prints the MEASURED PRQ (lib/prq-display) — `prq` on the profile body is the seeded gameplay number.
// PRQ-REAL: at prq.realOn 1 it prints the body rating instead, an adult's own; `body` is null for everyone else and nothing stands there.
interface RailData { prq: PrqDisplay; body: BodyWho | null; isAdmin: boolean }

/**
 * EVERY-SCREEN P2: signed-in-only paths (lib/screen/config.ts) that a signed-out visitor still stays on — the sign-in
 * pages and the invites. The rail must not be drawn there while the session loads: for a visitor it would vanish as the
 * answer arrives and push the page up (the rig measured /coach/join go from 0 to 0.072). The list is the crawl's: every
 * screen it scored signed out on a signed-in-only path (docs/every-screen/scorecard.json), less those under /play/,
 * where the rail is never drawn (chromeHiddenFor).
 * assumption: a coach's public page (/coach/<name>, off while the coach store is) is not handled; it would jump for a
 * visitor once the store opens.
 */
export const RAIL_OPEN_TO_VISITORS: readonly string[] = ['/login', '/signup', '/coach/join', '/squads/join'];
export const opensToVisitors = (pathname: string): boolean => {
  const p = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return RAIL_OPEN_TO_VISITORS.some((r) => p === r || p.startsWith(`${r}/`));
};
export const reservesRail = (pathname: string): boolean => {
  const p = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return isSignedInOnly(p) && !RAIL_OPEN_TO_VISITORS.some((r) => p === r || p.startsWith(`${r}/`));
};

export function StatusRail() {
  const pathname = usePathname() || '/';
  const { status } = useSession();
  const [data, setData] = useState<RailData | null>(null);
  useMenuFocus();
  useMotionAttr();

  useEffect(() => {
    if (status !== 'authenticated') return;
    const fetchData = () => {
      fetch('/api/profile')
        .then((r) => (r?.ok ? r.json() : null))
        .then((j) => {
          if (!j?.profile) return;
          setData({ prq: readPrqDisplay(j), body: readBodyWho(j), isAdmin: j?.role === 'admin' });
        })
        .catch(() => {});
    };
    fetchData();
    window.addEventListener(WALLET_REFRESH_EVENT, fetchData);
    window.addEventListener('focus', fetchData);
    return () => {
      window.removeEventListener(WALLET_REFRESH_EVENT, fetchData);
      window.removeEventListener('focus', fetchData);
    };
  }, [status]);

  const [creditsShown, setCreditsShown] = useState(false);
  const ring = data && data.prq.score !== null ? ringGeometry(28, 6, data.prq.score, 100) : null;
  const compact = compactAppHeader();
  const real = prqRealOn(), mark = useBodyMark(real ? data?.body ?? null : null);
  const markRing = mark && mark.rating !== null ? ringGeometry(28, 6, mark.rating - RATING_MIN, RATING_MAX - RATING_MIN) : null;
  // A running mode gets the whole screen. A signed-out visitor gets PublicTopBar, which the legal pages mount.
  // EVERY-SCREEN P2 (2026-11-10): the rail used to appear only once the client had asked who is signed in, so on every
  // signed-in screen it arrived late and pushed the whole page down (the rig measured 0.055-0.068 of layout shift on 122
  // screens; the plan's budget is 0.02). On a path that sends a signed-out visitor to sign in (lib/screen/config.ts), a
  // page that rendered at all means someone is signed in: there the rail is drawn while the session loads, empty, so
  // nothing moves when it fills. Elsewhere (the home, a public page) nothing is drawn until the answer, as before.
  if (chromeHiddenFor(pathname)) return null;
  // EVERY-SCREEN P10: on a path a visitor may stay on (an invite), the rail's place is held by a spacer while the session
  // loads. It is 0 px tall, unless the page, which knows on the server who is signed in, makes it the rail's height
  // (/coach/join/[token]): then the rail arrives in its own place and nothing moves (the rig measured 0.135 there).
  if (status === 'loading' && opensToVisitors(pathname)) return <div aria-hidden data-fel-rail-spacer className="h-0" />;
  if (status !== 'authenticated' && !(status === 'loading' && reservesRail(pathname))) return null;

  return (
    <header {...v2GlassPageProps('menu', pathname)} className="fel-bar sticky top-0 z-40 border-b border-[color:var(--fel-hairline)] bg-fel-bg/85 backdrop-blur-xl">
      {/* READABLE (2026-11-02): min-h + wrap, not a fixed h-14. With the root font at 150 % (iOS larger text) the wallet
          cluster is ~95 px wider than a 390 px phone, and a fixed one-row rail pushed it off the right edge: the whole page
          scrolled sideways. Now the cluster drops to a second row instead; at the default size it is still one 56 px row. */}
      <div data-couch-scale className="mx-auto flex min-h-14 max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        {/* EVERY-SCREEN P2: every target here is at least 44 px (it was 40, and the wallet's link 26: the rig's most common
            fault, on 122 screens) */}
        <Link href="/play" className="fel-heading inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[20px] font-bold leading-none text-white">
          <span className="text-fel-cyan">FE</span>L
        </Link>

        {/* the tabs live in the middle of the rail on a desktop, and at the bottom of the screen on a phone */}
        <div className="hidden flex-1 justify-center md:flex">
          <TabBar variant="inline" />
        </div>
        <div className="flex-1 md:hidden" />

        {/* EVERY-SCREEN P2: on a phone the cluster is always its own row. It did not fit beside the wordmark once the wallet
            counted up from 0 to its balance, so it wrapped mid-load and pushed the page down (0.06 of layout shift on every
            signed-in screen); the row it ends on is now the row it starts on. Wider than 640 px it sits beside the wordmark. */}
        {/* LOOK-SCREENS A3 (ui.compactAppHeader, lib/ui/firstRun.ts): the PRQ ring shows only once it has a number — never an empty ring
            and a dash. It arrives on the cluster's left (justify-end), on the cluster's own row, so nothing moves or wraps. The cluster
            stays on its own row: on the wordmark's row the wallet's count-up could wrap it mid-load (the P2 pin below). */}
        <div className="ml-auto flex min-w-0 basis-full flex-wrap items-center justify-end gap-2 sm:basis-auto">
          {/* P10 (2026-10-27): the PRQ ring and the wallet are always there — a dash and an empty track until the profile
              answers — so nothing swaps in and the cluster never shifts (the rig measured 0.006 CLS from the old skeleton swap) */}
          <>
              {/* PRQ as a mini ring (premium-ui P3): how full at a glance, the number beside it. The colour is the grade's
                  band (meaning, not decoration); the word stays for a screen reader and wider screens. */}
              {/* PRQ-REAL (prq.realOn 1): the body rating, or the way in while there are too few tests. It arrives at the cluster's
                  left, on the cluster's own row, so nothing moves. */}
              {real && mark && (
                <Link href={PROFILE_NAV.home} data-rail-body aria-label={mark.rating === null ? undefined : t('shell.rail.bodyRating', { score: mark.rating })}
                  className={`fel-press inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border border-[color:var(--fel-hairline)] bg-white/[0.04] py-1 pr-3 font-sans text-[14px] font-semibold tabular-nums ${markRing ? 'pl-1 text-white' : 'pl-3 text-fel-soft'}`}>
                  {markRing ? (
                    <>
                      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="-rotate-90">
                        <circle cx="14" cy="14" r="11" fill="none" className="stroke-fel-wash-10" strokeWidth="4" />
                        <circle cx="14" cy="14" r="11" fill="none" className="fel-ring-arc stroke-fel-cyan" strokeWidth="4" strokeLinecap="round"
                          strokeDasharray={markRing.c} strokeDashoffset={markRing.offset} style={{ ['--fel-ring-c' as string]: `${markRing.c}` }} />
                      </svg>
                      {mark.rating}
                      <span className="hidden text-fel-dim sm:inline">{t('shell.rail.body')}</span>
                    </>
                  ) : t('shell.rail.getRating')}
                </Link>
              )}
              {!real && (!compact || (data && data.prq.score !== null)) && <Link
                href="/profile"
                title={data?.prq.badge}
                aria-label={data && data.prq.score !== null ? t('shell.rail.prqScore', { score: Math.round(data.prq.score) }) : t('shell.rail.prq')}
                className="fel-press inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--fel-hairline)] bg-white/[0.04] py-1 pl-1 pr-3 font-sans text-[14px] font-semibold tabular-nums text-white"
              >
                <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="-rotate-90">
                  <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                  {data && data.prq.score !== null && (
                    <circle cx="14" cy="14" r="11" fill="none" stroke={data.prq.color} strokeWidth="4" strokeLinecap="round"
                      strokeDasharray={ring!.c} strokeDashoffset={ring!.offset}
                      className="fel-ring-arc" style={{ ['--fel-ring-c' as string]: `${ring!.c}` }} />
                  )}
                </svg>
                {!data || data.prq.score === null ? '—' : Math.round(data.prq.score)}
                {data && <span className="hidden text-fel-dim sm:inline">{data.prq.status}</span>}
              </Link>}
              {/* QUALITY-PLAN Q4 (owner, 2026-12-26): Lab Credits only, by name, and only when the player holds some. With
                  nothing to show the link takes no room and is not a stop for the keyboard or a screen reader. */}
              <Link href={STORE_HOME} aria-label={t('shell.rail.openStore')} className="inline-flex min-h-11 items-center transition-transform active:scale-95"
                tabIndex={creditsShown ? undefined : -1} aria-hidden={creditsShown ? undefined : true} data-rail-credits={creditsShown ? 'shown' : 'none'}
                style={creditsShown ? undefined : { width: 0, marginLeft: -8, pointerEvents: 'none' }}>
                <DualWalletChip onHeld={setCreditsShown} />
              </Link>
              {data?.isAdmin && (
                <>
                  <Link
                    href="/admin/metrics"
                    aria-label={t('shell.rail.metrics')}
                    className="fel-press hidden h-11 w-11 place-items-center rounded-full border border-[color:var(--fel-hairline)] text-fel-dim hover:text-white sm:inline-grid"
                  >
                    <BarChart3 className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/coach/admin"
                    aria-label={t('shell.rail.kbAdmin')}
                    className="fel-press hidden h-11 w-11 place-items-center rounded-full border border-[color:var(--fel-hairline)] text-fel-dim hover:text-white sm:inline-grid"
                  >
                    <BookOpen className="h-4 w-4" />
                  </Link>
                </>
              )}
          </>
          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            aria-label={t('shell.rail.signOut')}
            className="fel-press grid h-11 w-11 place-items-center rounded-full border border-[color:var(--fel-hairline)] text-fel-dim hover:border-fel-crimson/50 hover:text-fel-crimson"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
