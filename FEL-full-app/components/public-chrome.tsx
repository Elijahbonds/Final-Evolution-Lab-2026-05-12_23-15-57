import Link from 'next/link';

/**
 * Minimal server-rendered chrome for PUBLIC (logged-out) pages such as the
 * legal/support routes. The authed AppHeader/BottomNav assume a session and a
 * populated profile; these lightweight equivalents let /terms, /privacy and
 * /support render for logged-out visitors (M12.8) without a broken "sign out".
 */
export function PublicTopBar() {
  return (
    <header className="sticky top-0 z-50 border-b border-fel-wire-10 bg-fel-bg/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-3">
        <Link href="/" className="fel-heading inline-flex min-h-11 items-center text-[20px] font-bold text-white">
          {/* one inline box inside the flex link: a flex link drops the space before " LAB" (EVERY-SCREEN P8b) */}
          <span><span className="text-fel-cyan fel-glow-cyan">FINAL EVOLUTION</span> LAB</span>
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center rounded-md border border-fel-wire-10 px-4 font-mono fel-face-app text-xs text-fel-white-70 transition-colors hover:border-fel-cyan/50 hover:text-fel-cyan"
        >
          LOG IN
        </Link>
      </div>
    </header>
  );
}

export function PublicLegalFooter() {
  return (
    <footer className="mt-10 border-t border-fel-wire-10 py-6">
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[14px] text-fel-white-60 [&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:min-w-[44px] [&>a]:items-center [&>a]:justify-center">
        <Link href="/terms" className="hover:text-fel-white-70">Terms</Link>
        <Link href="/privacy" className="hover:text-fel-white-70">Privacy</Link>
        {/* OWNER-APPROVALS (2026-10-27, cards C28/C12): the two new legal texts, beside the other legal pages; the buy and
            coach-onboarding ticks also link them (lib/payments/terms.ts). */}
        <Link href="/purchase-terms" className="hover:text-fel-white-70">Purchase terms</Link>
        <Link href="/coach-terms" className="hover:text-fel-white-70">Coach terms</Link>
        <Link href="/support" className="hover:text-fel-white-70">Support</Link>
        {/* HOTFIX (2026-09-24): the licence notices live beside the other legal pages. Not just "Credits": that is
            also what the app calls its currency, so the link would read as the wallet. */}
        <Link href="/credits" className="hover:text-fel-white-70">Credits &amp; licences</Link>
        <Link href="/login" className="hover:text-fel-white-70">Log in</Link>
      </div>
    </footer>
  );
}
