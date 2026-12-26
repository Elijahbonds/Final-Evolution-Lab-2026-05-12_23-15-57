// The Quick Screen's shared pieces (SCREEN-SHIP, 2026-09-29; SCREEN-FIX): the page frame (system font, portrait-first,
// one column), the "Early version" label, the band chip every result uses (an ICON, a WORD and a COLOUR, never colour
// alone: Squad gate 3), the stop line and the "Have a parent open this" card. No hooks, no client state: the results
// view, the lane page, the privacy page and the tests all render these.
import Link from 'next/link';
import { notice } from '@/lib/every-screen/notices';
import type { ReactNode } from 'react';
import { AlertOctagon, AlertTriangle, ArrowLeft, CheckCircle2, CircleDashed, Eye, EyeOff, Users } from 'lucide-react';
import { BAND_WORDS, type BandWord } from '@/lib/screen/PROPOSED-thresholds';
import { EARLY_VERSION, EARLY_VERSION_LINE, PARENT_BODY, PARENT_TITLE, STOP_LINE, TRUST_REASON_LINES, TRUST_WORDS } from '@/lib/screen/copy';
import { tr } from '@/lib/screen/PROPOSED-trust';
import type { TrustLevel, TrustReason } from '@/lib/screen/trust-rows';
import { SCREEN_HOME } from '@/lib/screen/routes';
import { SYSTEM_FONT_STACK } from '@/lib/screen/font';
import { Title } from '@/components/ui/fel/title';

/** The band's colour token (the app's palette): the chip also carries an icon and a word, so the colour is never alone. */
export const BAND_COLOUR: Record<BandWord | 'unread', string> = {
  green: '#00FF9D', yellow: '#FFB020', red: '#FF5A5F', unread: 'rgba(255,255,255,0.55)',
};
export const UNREAD_WORD = 'Not read';

const ICON = { green: CheckCircle2, yellow: AlertTriangle, red: AlertOctagon, unread: CircleDashed } as const;

export function BandChip({ band, size = 'md' }: { band: BandWord | null; size?: 'md' | 'lg' }) {
  const key = band ?? 'unread';
  const Icon = ICON[key];
  const word = band ? BAND_WORDS[band] : UNREAD_WORD;
  return (
    <span data-band={key} data-colour={BAND_COLOUR[key]} className={`inline-flex items-center gap-1.5 font-bold ${size === 'lg' ? 'text-[16px]' : 'text-[16px]'}`} style={{ color: BAND_COLOUR[key] }}>
      <Icon aria-hidden data-band-icon={key} className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
      <span data-band-word>{word}</span>
    </span>
  );
}

/**
 * MIRROR-TRUST-RATING: how clearly the camera saw it, as a word and a colour beside the band (never in place of it).
 * High takes the band-green token, Medium amber, Low grey, so Low can never be read as a Red band.
 */
export const TRUST_COLOUR: Record<TrustLevel, string> = { high: BAND_COLOUR.green, medium: BAND_COLOUR.yellow, low: BAND_COLOUR.unread };

export function TrustChip({ level }: { level: TrustLevel; reasons?: readonly TrustReason[] }) {
  const Icon = level === 'low' ? EyeOff : Eye;
  return (
    <span data-trust={level} data-colour={TRUST_COLOUR[level]} className="inline-flex items-center gap-1.5 text-[16px] font-bold" style={{ color: TRUST_COLOUR[level] }}>
      <Icon aria-hidden className="h-4 w-4" />
      <span data-trust-word>{TRUST_WORDS[level]}</span>
    </span>
  );
}

/** Medium and Low add one line: the level and its first reasons (all are kept; the register says how many show). High adds none. */
export function TrustReasonLine({ level, reasons }: { level: TrustLevel; reasons: readonly TrustReason[] }) {
  if (level === 'high' || !reasons.length) return null;
  const shown = reasons.slice(0, tr('trust.reasonsShown')).map((r) => TRUST_REASON_LINES[r]).join('; ');
  return <p data-trust-reason className="mt-0.5 text-[16px] leading-snug text-fel-white-70">{`${TRUST_WORDS[level]}: ${shown}.`}</p>;
}

/**
 * "Early version", with its line: on every screen that shows a band, a score or a cue. The plain words for the
 * PROPOSED file's own label (S-7); that label stays as it is for the other screens that import it.
 */
export function PreviewLabel({ line = true }: { line?: boolean }) {
  return (
    <div data-preview-label className="flex flex-wrap items-center gap-2">
      <span title={EARLY_VERSION_LINE} className="rounded-full border border-[#FFB020]/50 bg-[#FFB020]/10 px-2.5 py-0.5 text-[16px] font-bold text-[#FFB020]">
        {EARLY_VERSION}
      </span>
      {line ? <span className="text-[16px] text-fel-white-60">{EARLY_VERSION_LINE}.</span> : null}
    </div>
  );
}

/** A small "Early version" tag for a cue. */
export const EarlyTag = () => (
  <span data-early-tag title={EARLY_VERSION_LINE} className="ml-1.5 whitespace-nowrap rounded border border-[#FFB020]/50 px-1.5 py-px align-middle text-[16px] font-bold text-[#FFB020]">{EARLY_VERSION}</span>
);

/** "If anything hurts, stop." Under DISCLAIMER on the results and the program page (owner, 2026-09-29; S-13). */
export const StopLine = ({ className = 'text-[16px] text-white/70' }: { className?: string }) => (
  <p {...notice('medical')} data-stop-line className={className}>{STOP_LINE}</p>
);

/**
 * Under 18, or "rather not say", on the program page: in place of every link out of the screen (Cyber 3; SCREEN-FIX-2).
 * No link, no button, no field: the words only.
 */
export function ParentCard() {
  return (
    <section data-parent-card className="rounded-2xl border border-fel-cyan/30 bg-fel-cyan/[0.05] p-4">
      <div className="flex items-center gap-2 text-fel-cyan"><Users aria-hidden className="h-5 w-5" /><p className="text-[17px] font-black text-white">{PARENT_TITLE}</p></div>
      <p className="mt-1.5 text-[16px] leading-snug text-fel-white-75">{PARENT_BODY}</p>
    </section>
  );
}

/**
 * The page frame: the system font stack (gate 1), one portrait column, a back arrow and the title.
 *
 * THE BACK ARROW STAYS IN THE SCREEN (S-2). `back` is a function for a step inside one page (the flow's own back), or
 * one of lib/screen/routes.ts's addresses; the start card's is /screen. Never /play/mirror, /login or /try: those
 * mount next-auth (a session request, `nextauth.message` in localStorage) or set a guest cookie.
 */
export function ScreenFrame({ children, right, back = SCREEN_HOME, title = 'Quick Screen' }: { children: ReactNode; right?: ReactNode; back?: string | (() => void); title?: string }) {
  const arrow = 'fel-press grid h-12 w-12 shrink-0 place-items-center rounded-full border border-fel-wire-10 bg-white/[0.04] text-white/80';
  return (
    // PREMIUM-UI P6 (2026-10-27): the frame on the design system's ink and glow; the system font stays (gate 1)
    <div data-screen-frame className="relative min-h-screen bg-fel-bg text-white [background-image:var(--fel-page-glow)]" style={{ fontFamily: SYSTEM_FONT_STACK }}>
      <div className="relative mx-auto max-w-[560px] px-4 pb-10 pt-3">
        {/* EVERY-SCREEN P7: the title keeps 12rem; on a phone, Flip camera and Voice drop to their own row instead of squeezing
            "FREE MOVEMENT CHECK / Quick Screen" to "Quick…" (the rig's phase-6 picture) */}
        <header className="mb-3 flex flex-wrap items-center gap-3">
          {typeof back === 'function' ? (
            <button type="button" onClick={back} data-back aria-label="Back one step" className={arrow}>
              <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <Link href={back} prefetch={false} data-back aria-label="Back" className={arrow}>
              <ArrowLeft className="h-[18px] w-[18px]" />
            </Link>
          )}
          <div className="min-w-[12rem] flex-1">
            <p className="text-[16px] font-bold uppercase tracking-[0.18em] text-fel-cyan">Free movement check</p>
            <Title kind="sheet" className="truncate pb-[2px]">{title}</Title>
          </div>
          {right ? <div className="ml-auto">{right}</div> : null}
        </header>
        {children}
      </div>
    </div>
  );
}

/** One step's card: a heading and its primary action inside the first screen (gate 1). */
export function StepCard({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <section data-step={testId} className="fel-surface !rounded-3xl p-5">
      {children}
    </section>
  );
}

// PREMIUM-UI P6: the one accent as the kit's pill (gradient, glow, press); the outline and quiet ones press too
export const primaryBtn = 'fel-press inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-b from-[#4df0ff] via-fel-cyan to-[#00c8e0] px-6 py-3.5 text-[16px] font-black text-[#021014] shadow-[0_10px_28px_-8px_rgba(0,229,255,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] disabled:opacity-40';
export const outlineBtn = 'fel-press inline-flex min-h-12 w-full items-center justify-center rounded-full border-2 border-fel-cyan px-6 py-3 text-[16px] font-bold text-[#00E5FF]';
export const quietBtn = 'fel-press inline-flex min-h-12 w-full items-center justify-center rounded-full border border-fel-wire-20 px-6 py-3 text-[16px] font-bold text-white';
