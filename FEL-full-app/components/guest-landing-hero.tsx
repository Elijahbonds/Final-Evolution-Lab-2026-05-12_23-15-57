'use client';
import { isP7First60On } from '@/lib/ui/phase7/switches';

import { useEffect, useRef } from 'react';
import { Flame, Trophy, ArrowRight, ArrowUpFromLine } from 'lucide-react';
import { track, flush } from '@/lib/analytics';
import { EmailCapture } from '@/components/marketing/email-capture';
import { joinLabEnabled } from '@/lib/marketing/joinLab';
import { HeroHeader } from '@/components/ui/fel/hero-header';
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { Chip } from '@/components/ui/fel/chip';
import { t } from '@/lib/i18n';
import { cardOverlapFixes } from '@/lib/ui/firstRun';
import { MEASURE_VERTICAL_HREF } from '@/lib/vertical/door';

/**
 * M13 Step 1 — the logged-out landing. One promise: "60 seconds to a dunk."
 * The primary CTA drops straight into a GUEST-playable dunk (no signup wall).
 */
export function GuestLandingHero() {
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    track('guest_start', { source: 'landing' });
    void flush();
  }, []);

  // PREMIUM-UI P4 (owner 2026-10-27: "it still feels cheap"). The pitch as a Nike opening: the brand's own dunk photograph
  // full-bleed (public/brand, the owner's artwork for "any marketing surface"), the promise in five words, and ONE action,
  // PLAY NOW, docked where a thumb is. The two sentences that sat under it ("Already have an athlete? …", "Friend
  // hosting a game? …") are two labelled doors now. Words: public copy approved in ONB (Appendix B) is kept as the
  // headline and the PLAY NOW / Log in doors; the supporting line is cut to eight words.
  // FLOAT-COVERS (2026-11-12): PLAY NOW flows first in the hero's action row instead of docking at the screen's edge. The
  // hero fills the first screen with its words at the bottom, so the button still sits low, where a thumb is. Docked, at
  // 150 % text it floated over the "Measure my vertical" door. Same label, the same full-width pill on a phone, the same
  // tap target; the room the hero kept under its actions for the dock (dockSpace) goes with it.
  const play = () => { track('play_now_click', { target: 'landing_hero' }); void flush(); };
  return (
    <div className="relative">
      <HeroHeader
        as="section"
        height="full"
        fitShortLandscape={cardOverlapFixes()}   /* look-screens A3: PLAY NOW on the first screen of a phone held sideways */
        image="/brand/bonds-dunk-arena.jpg"
        imagePosition="50% 22%"
        eyebrow={t('landing.eyebrow')}
        accent="var(--fel-gold)"
        title={<>{t('landing.title.a')}<br />{t('landing.title.b')} <span className="text-fel-cyan [text-shadow:0_0_28px_rgba(0,229,255,0.55)]">{t('landing.title.c')}</span></>}
        line={t('landing.line')}
      >
        <div className="w-full max-w-md md:w-auto [&>a]:w-full md:[&>a]:w-auto">
          <PrimaryCta href="/try" onClick={play} icon={<Flame aria-hidden className="h-6 w-6" />}>{t('landing.play')}</PrimaryCta>
          {isP7First60On() && <p data-testid="p7-guest-no-account" className="mt-2 text-center text-xs font-medium text-[color:var(--fel-violet-read)]">Play free — no account needed</p>}
        </div>
        <Chip href="/login" icon={<Trophy aria-hidden className="h-4 w-4 text-fel-gold" />}>{t('landing.login')}</Chip>
        {/* MULTIPLAYER (2026-10-06): a friend's TV shows a code — the guest's one-step way into their game */}
        <Chip href="/join" testId="landing-join" icon={<ArrowRight aria-hidden className="h-4 w-4" />}>{t('landing.join')}</Chip>
        {/* VERTICAL-EASY (2026-10-27): measuring a vertical needs no account (the Quick Screen sends nothing) — one tap */}
        <Chip href={MEASURE_VERTICAL_HREF} testId="landing-vertical" icon={<ArrowUpFromLine aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('landing.vertical')}</Chip>
      </HeroHeader>

      {/* JOIN-LAB-HIDE: the Join the Lab email form stays hidden until the switch is on (lib/marketing/joinLab.ts). */}
      {joinLabEnabled() && (
        <div className="mx-auto mt-10 max-w-md">
          <EmailCapture source="landing_hero" />
        </div>
      )}
    </div>
  );
}
