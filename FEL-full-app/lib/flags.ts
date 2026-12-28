/**
 * lib/flags.ts — server-side feature flags.
 *
 * Flags are read from environment variables and default to OFF. They gate
 * incomplete or compliance-sensitive surfaces so code can ship dark and be
 * switched on by the operator (Elijah) without a redeploy of new logic.
 *
 * Convention: a flag is ON only when its env var is exactly "1" or "true"
 * (case-insensitive). Anything else — unset, "0", "false", "" — is OFF.
 */

import { DEMO_MODEL_FLAG_ENV, type DemoModelFlags } from './babylon/core/demoModels';

function envOn(name: string): boolean {
  const v = (process.env[name] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * M3 Track C — NEXUS Studio Creator monetization surface (subscription gating,
 * build metering/quota, overage credits, cartridge publishing, partner API).
 * Default OFF. Elijah flips STUDIO_CREATOR_ENABLED=1 when ready to expose it.
 */
export function isStudioCreatorEnabled(): boolean {
  return envOn('STUDIO_CREATOR_ENABLED');
}

/**
 * M4 Track B — real-money competition (escrow, KYC, geo-gating). Default OFF.
 * Declared here so M3 code that references it compiles; wired fully in M4.
 */
export function isRealMoneyCompetitionEnabled(): boolean {
  return envOn('REAL_MONEY_COMPETITION');
}

/**
 * NEXUS STUDIO (owner, 2026-10-14) — the Nexus editor inside FEL at /studio (docs/NEXUS-STUDIO.md). Default OFF: /studio
 * is a 404 for everyone while unset. Separate from STUDIO_CREATOR_ENABLED, which opens the PAID Studio surface (credits,
 * cartridges, partner keys) — turning the editor on must not open those.
 */
export function isNexusStudioEnabled(): boolean {
  return envOn('NEXUS_STUDIO_ENABLED');
}

/**
 * STUDIO SAVE (owner, 2026-10-17, Q9) — Nexus Studio projects saved to the account (docs/NEXUS-STUDIO-SAVE.md). Default OFF,
 * and ON only together with NEXUS_STUDIO_ENABLED. Off: PUT /api/studio/projects/:id is a 404 and the Studio shows no account
 * panel. Reading, exporting and deleting what was already saved are never behind it.
 */
export function isStudioCloudSaveEnabled(): boolean {
  return isNexusStudioEnabled() && envOn('STUDIO_CLOUD_SAVE_ENABLED');
}

/**
 * NEX-06 (owner 2026-10-20): Studio SHARE LINKS — a creator's venue played by link (lib/nexus-studio/share.ts). Default OFF: every
 * share route and the /play/shared landing are a 404 while unset. Separate from NEXUS_STUDIO_ENABLED (the editor), so the owner can
 * use the Studio without links reaching anyone.
 */
export function isStudioShareEnabled(): boolean {
  return envOn('STUDIO_SHARE_ENABLED');
}

/**
 * finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.6–§2.7): Studio-made MODES — the data-driven Target Attack format and the AI
 * builder's "Describe a mode" (POST /api/cell/mode, the Studio's mode panel). Default OFF, and ON only together with
 * NEXUS_STUDIO_ENABLED: while unset the route is a 404 and the Studio shows no mode panel — today's Studio exactly. It must stay off
 * in production until the owner approves Privacy §1–§3 text naming mode requests (policy text is the owner's). Practice only either
 * way: a Studio-made mode has no XP, currency, score submission or reward (owner 2026-10-20, NEXUS).
 */
export function isStudioModesEnabled(): boolean {
  return isNexusStudioEnabled() && envOn('STUDIO_MODES_ENABLED');
}

/**
 * PUBLISH WITHOUT A DEPLOY (phase 8, docs/PLAN-FINISH-10PHASE.md; lib/nexus-studio/livePublish.ts). Default OFF: every live
 * publish route and the players' feed are a 404, the game never asks for the feed, and publishing stays the reviewed JSON file
 * (lib/nexus-studio/published.ts). ONE variable for both ends: the server reads it here at run time, and the browser reads the
 * same name baked in at `next build` (lib/nexus-studio/liveFeed.ts), so turning it on is one env line and one deploy; every
 * publish after that needs none. On, the routes still need the table (docs/PENDING-SQL.md, "Proposed: StudioPublication").
 */
export function isNexusLivePublishEnabled(): boolean {
  return envOn('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH');
}

/**
 * SHIP-FIX-1 (Cyber SHIP-2026-11-30 F1/F2): the Physics Arena's SERVER XP switch. Default OFF: while ARENA_XP_ENABLED is unset
 * or empty, an arena run (arenaHoops, arenaThrees, arenaThreePoint, arenaSoccer) is started unpaid and finished unpaid
 * (NO_RULES, recorded on its run: no XP, no shards, no Lab Credits, no season XP). Server only: there is no NEXT_PUBLIC twin,
 * and the client knob arena.xpOn (lib/sessions/arenaScore.ts ARENA_XP_ON) is display only. Turning it on needs Elijah's card.
 */
export function isArenaXpEnabled(): boolean {
  return envOn('ARENA_XP_ENABLED');
}

/**
 * STORY CLOUD SAVE (owner 2026-12-03, "Yes, add it"; docs/CLOUD-SAVE-OWNER-STEPS.md): a signed-in VERIFIED ADULT's Adventure
 * save copied to the account (the AdventureSave table), so the story follows them across devices. Default OFF: while
 * ADVENTURE_CLOUD_SAVE_ENABLED is unset, GET and PUT /api/adventure/save are a 404 and the story page keeps the save on the
 * device exactly as before. Teens, an unknown age and guests keep device-only saves whatever this says. Server only: the
 * story page receives it from its server component, so there is no NEXT_PUBLIC twin.
 */
export function isAdventureCloudSaveEnabled(): boolean {
  return envOn('ADVENTURE_CLOUD_SAVE_ENABLED');
}

/** Standard 403 body for a disabled feature. */
export const FEATURE_DISABLED = { error: 'feature_disabled', message: 'This feature is not currently enabled.' } as const;

/**
 * M13 Track (Season engine) — the PRO lane of the season pass is a paid,
 * cosmetic-only upgrade on Stripe rails. Default OFF: the pass ships with the
 * FREE lane fully live and the PRO lane visible-but-dark until Elijah flips
 * SEASON_PASS_PURCHASE=1. No pricing is decided in code (owner owns pricing).
 */
export function isSeasonPassPurchaseEnabled(): boolean {
  return envOn('SEASON_PASS_PURCHASE');
}

/**
 * PRO-lane price in USD cents, read from SEASON_PASS_PRO_PRICE_USD_CENTS.
 *
 * Pricing is the OWNER's, never the code's: there is deliberately no default
 * and no fallback. Unset (or non-positive) returns null and the checkout route
 * answers 503 `not_configured`, so the lane can never be sold at a price the
 * repo invented. Elijah sets the env var; changing the price needs no deploy.
 */
export function seasonPassProPriceUsdCents(): number | null {
  const raw = Number((process.env.SEASON_PASS_PRO_PRICE_USD_CENTS ?? '').trim());
  if (!Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

/** COACH-STORE-V1. Default OFF. Pages and routes 404 while this is unset. */
export function isCoachStoreEnabled(): boolean {
  return envOn('COACH_STORE_ENABLED');
}

/**
 * PASSION-1 (FE PM 2026-12-02, BUILD-TICKETS.md): the five-step coach setup at /welcome/coach-setup (lib/onboarding/coachSetup.ts).
 * Default OFF: the page is a 404 and /welcome shows no link to it, exactly as before. Same envOn() pattern as COACH_STORE_ENABLED.
 */
export function isCoachSetupEnabled(): boolean {
  return envOn('COACH_SETUP_ENABLED');
}

/**
 * PASSION-2 (FE PM 2026-12-02, BUILD-TICKETS.md): the coach storefront shell at /coach/[slug]/storefront (lib/coach/storefront.ts).
 * Default OFF: that page is a 404. No payments of any kind; it never reads or turns on COACH_STORE_ENABLED, COACH_MARKETPLACE_ENABLED
 * or a payments switch. Same envOn() pattern as COACH_STORE_ENABLED.
 */
export function isCoachStorefrontEnabled(): boolean {
  return envOn('COACH_STOREFRONT_ENABLED');
}

/**
 * PASSION-3 (FE PM 2026-12-02, BUILD-TICKETS.md): the Mirror intake at /welcome/mirror-intake (lib/coach/mirrorIntake.ts): the
 * existing Quick Screen as the qualifying step before a matched free program. Default OFF: that page is a 404. No new camera,
 * upload or data path; the screen keeps its own consent and on-device rules. Same envOn() pattern as COACH_STORE_ENABLED.
 */
export function isCoachMirrorIntakeEnabled(): boolean {
  return envOn('COACH_MIRROR_INTAKE_ENABLED');
}

/** Checkout. Still test mode only. Default OFF. */
export function isCoachStorePaymentsEnabled(): boolean {
  return envOn('COACH_STORE_PAYMENTS_ENABLED');
}

/** Signed upload URLs and selling async video review. Default OFF. */
export function isCoachReviewUploadsEnabled(): boolean {
  return envOn('COACH_REVIEW_UPLOADS_ENABLED');
}

/**
 * FOUNDERS-CAP-1 (Cyber COACH-STORE-CHECKOUT-SIGNOFF L2) — the server cap of FOUNDERS_SPOTS (10) on the Founders membership
 * (lib/coach-store/foundersCap.ts). Default OFF: checkout and fulfilment behave as today. ON: the 11th Founders checkout is
 * 409 sold_out before any Stripe call, and a paid Founders checkout that would make an 11th member is refund_due, not granted.
 */
export function isFoundersCapEnabled(): boolean {
  return envOn('FOUNDERS_CAP_ENABLED');
}

/**
 * Real Stripe transfers. Default OFF. The payout route answers 503 and writes nothing
 * until this is on, and even then it does not mark a payout completed without a transfer.
 */
export function isPayoutsEnabled(): boolean {
  return envOn('PAYOUTS_ENABLED');
}

/** TRY-AGE-PLACEHOLDER-1 (Cyber's B1 ruling). Default OFF: /try reads the age answer by year alone, as shipped. On: the full
 *  birth date picks the band (exact 13th / 18th birthday) and the band is locked for the session (lib/privacy/tryAgeGate). */
export function isTryAgeBandsEnabled(): boolean {
  return envOn('TRY_AGE_BANDS_ENABLED');
}

/** LIVE-PAGE-FLAGOFF. Default OFF. /live/schedule 404s while unset. */
export function isLiveStreamScheduleEnabled(): boolean {
  return envOn('LIVE_STREAM_SCHEDULE_ENABLED');
}

/**
 * STORE-READY B1 — /closet "Scan My Face". Default OFF: the button, its helper line and the
 * FaceScanCapture module (tasks-vision + the Google model fetch) exist only behind this flag.
 */
export function isFaceScanEnabled(): boolean {
  return envOn('FACE_SCAN_ENABLED');
}

/**
 * STORE-READY B2 — a live Stripe key (sk_live_/rk_live_) opens coach-store checkout ONLY while
 * this is on. Default OFF: a live key with the flag unset answers store_closed live_mode_off.
 */
export function isCoachStoreLive(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.COACH_STORE_LIVE ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * STORE-READY B10 (FE PM 4:33 PM PT Oct 7) — every real-money checkout that is NOT the coach store
 * (coin packs, shard packs, all /api/stripe/checkout products, season pass PRO, studio credits,
 * marketplace) stays refused while this is off. Default OFF: no real-money product outside the
 * coach store sells at launch — each needs an 18+ check and a refund path before this flag is
 * turned on. The coach store never reads this flag.
 */
export function isVirtualPurchasesEnabled(): boolean {
  return envOn('VIRTUAL_PURCHASES_ENABLED');
}

/**
 * FEEL PANEL (owner, 2026-10-20) — the hidden feel-knob sliders (docs/FEEL-PANEL.md). Default OFF. The panel opens only while this
 * is on AND the signed-in user is on FEEL_PANEL_USERS (below) or is an admin; GET /api/feel-panel answers both. Even then an
 * override applies only on this device, and only in an unpaid playtest run (lib/feel-panel/sessionGate.ts).
 */
export function isFeelPanelEnabled(): boolean {
  return envOn('FEEL_PANEL_ENABLED');
}

/**
 * FEEL_PANEL_USERS (owner decision 2026-10-20): a comma list of User ids that may open the feel panel — a NARROW permission that
 * opens the panel and nothing else (role 'admin' would also open the CRM and the admin dashboards). The shape of the coach store's
 * COACH_STORE_COACH_USER_IDS (lib/coach-store/coaches.ts). Ids only, never an email in code: the value lives in the env.
 */
export function feelPanelUserIds(env: NodeJS.ProcessEnv = process.env): Set<string> {
  return new Set((env.FEEL_PANEL_USERS ?? '').split(',').map((s) => s.trim()).filter(Boolean));
}

export function isFeelPanelUser(userId: string | null | undefined, env: NodeJS.ProcessEnv = process.env): boolean {
  return !!userId && feelPanelUserIds(env).has(userId);
}

// ── DEMO-MODELS-1 (owner, 2026-11-09: "Yes full swap") ─────────────────────────────────────────────────────────────────────
// Five server settings, each OFF by default, each its own switch (lib/babylon/core/demoModels.ts names what each does; v2 removed
// setting 5, the library-demo coach body: owner 10:09 AM, "Each viewer sees their own body in workouts and anatomy"). With all
// five off the app is exactly as live: /api/v1/hero-body sends no `demo` and the client keeps every body and request as before.
// AM turns each on only after Elijah's yes on its before/after shots.

/** 1. DEMO_COACH_BODY_ENABLED: the scan owner plays the prep2 coach body (the Meshy scan is the fallback). */
export function isDemoCoachBodyEnabled(): boolean { return envOn(DEMO_MODEL_FLAG_ENV.coachBody); }
/** 2. COACH_BODY_MASK_ENABLED: the skin under the coach body's tee, shorts and shoes is masked (no skin through the tee). */
export function isCoachBodyMaskEnabled(): boolean { return envOn(DEMO_MODEL_FLAG_ENV.coachBodyMask); }
/** 3. DUNK_RIVAL_PREFETCH_ENABLED: Flight Night fetches the rival's body file once the first dunk is in. */
export function isDunkRivalPrefetchEnabled(): boolean { return envOn(DEMO_MODEL_FLAG_ENV.rivalPrefetch); }
/** 4. TRY_GUEST_COACH_BODY_ENABLED: a signed-out guest in /try's dunk demo (only there) plays the coach body (reverses the
 *  2026-09-14 rule while on, for that demo; workouts and anatomy keep the viewer's own body). */
export function isTryGuestCoachBodyEnabled(): boolean { return envOn(DEMO_MODEL_FLAG_ENV.tryGuestCoach); }
/** 6. CROWD_FORGE_FRONT_ENABLED: the crowd's forge front row defaults on (the feel knob crowd.forgeFront still overrides). */
export function isCrowdForgeFrontEnabled(): boolean { return envOn(DEMO_MODEL_FLAG_ENV.crowdForgeFront); }

/** All five, as the hero-body answer carries them. */
export function demoModelFlagsFromEnv(): DemoModelFlags {
  return {
    coachBody: isDemoCoachBodyEnabled(),
    coachBodyMask: isCoachBodyMaskEnabled(),
    rivalPrefetch: isDunkRivalPrefetchEnabled(),
    tryGuestCoach: isTryGuestCoachBodyEnabled(),
    crowdForgeFront: isCrowdForgeFrontEnabled(),
  };
}

/** BINJGB-SHELF-1. Default OFF. /play/gb-shelf* 404 while unset. */
export function isBinjgbShelfEnabled(): boolean {
  return envOn('BINJGB_SHELF_ENABLED');
}

/**
 * BINJGB-SHELF-1 load-your-own. Default OFF. OQ-1 ANSWERED — build switched off.
 * Requires BINJGB_SHELF_ENABLED (OQ-6). Cyber reviews local-file path in PR; G-FILE before ON.
 */
export function isBinjgbLocalFileEnabled(): boolean {
  return envOn('BINJGB_LOCAL_FILE_ENABLED');
}

/**
 * SELLER-18-1 (Cyber BOOK-SIGNOFF S-2; PM 2026-11-09) — the seller-side 18+ gate (lib/seller/canSell.ts). Default OFF:
 * every seller surface behaves as it does today and nothing is taken down; sellers with no birth year only see a prompt to
 * add one. ON: selling needs the role AND a verified adult by the database birth year (unknown age refused), and a seller
 * found to be under 18 is taken down with payouts frozen. Switching it on needs Elijah's own words.
 */
export function isSellerAdultGateEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.SELLER_ADULT_GATE_ENABLED ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * STORE-HURT-OPTIN. Default OFF: the coach store stores the "Does anything hurt?" answer as it does today.
 * ON: the answer is never stored. The server reads only STORE_HURT_OPTIN_ENABLED (isStoreHurtOptinServerEnabled);
 * the public twin is UI-only (lib/coach-store/hurtOptinFlag.ts).
 */
export { isStoreHurtOptinServerEnabled, isStoreHurtOptinServerEnabled as isStoreHurtOptinEnabled } from './coach-store/hurtOptinFlag';

/**
 * PASSION-4 (FE PM 2026-12-02, BUILD-TICKETS.md): the in-house coach referral link, TRACKING ONLY (lib/marketing/coachReferral.ts,
 * /profile/referrals, /api/coach/referral). Default OFF: those are a 404, and the sign-up's referral conversion
 * (lib/marketing/referral.ts) and /api/marketing/referral behave exactly as before. ON: only verified adults refer or are
 * attributed. No payouts, no commissions. Same envOn() pattern as COACH_STORE_ENABLED.
 */
export function isCoachReferralTrackingEnabled(): boolean {
  return envOn('COACH_REFERRAL_TRACKING_ENABLED');
}

/**
 * PASSION-5 (BUILD-TICKETS.md). Default OFF. One free first-win step at /welcome/first-win after the movement check
 * (lib/onboarding/mirrorFirstWin.ts). While this is unset the page is a 404 before any session or database read, and nothing
 * else changes: the welcome page, the first-win picker and the coach alerts do not read it.
 */
export function isCoachFirstWinEnabled(): boolean {
  return envOn('COACH_FIRST_WIN_ENABLED');
}

/**
 * PASSION-6 (BUILD-TICKETS.md). Default OFF. The B2B Mirror demo request: /work-with-us/demo and POST /api/marketing/b2b-demo
 * (lib/marketing/b2bDemo.ts), plus one entry card on /work-with-us. While this is unset the demo page and its route are 404s before any
 * session, cookie or database read, and /work-with-us is exactly as it is today.
 */
export function isB2bMirrorDemoEnabled(): boolean {
  return envOn('B2B_MIRROR_DEMO_ENABLED');
}

/**
 * PASSION-7 (BUILD-TICKETS.md). Default OFF. The published coach fee card at /coach/business/fees (lib/coach-business/feeCard.ts),
 * plus a link to it from the coach business page and the coach settings page. While this is unset the card is a 404 before any session
 * or database read and both links are absent. The card publishes the existing fee policy; it changes no rate and enables no checkout.
 */
export function isCoachFeeCardEnabled(): boolean {
  return envOn('COACH_FEE_CARD_ENABLED');
}

/**
 * SCREEN-OFFER-1 (FE PM 2026-12-12, Elijah's pick): "Book a private session with Elijah" (paid in shards) at the end of
 * an adult's Quick Screen results (lib/sessions/screenOffer.ts). Default OFF: the results render exactly as before. It links to
 * the existing private 1-on-1 booking on /sessions, so it acts only while COACH_STORE_ENABLED is off (the store takes
 * that section over when on), and only for a verified adult whose screen age answer is 18 or older. Kids never see it.
 */
export function isScreenOfferEnabled(): boolean {
  return envOn('SCREEN_OFFER_ENABLED');
}

/**
 * lane/rewards-a (owner 2026-12-17, rw1 "approve the training loop"; rewards plan R1): GET /api/training-days and the Train tab's
 * "Trained today" line. Default OFF: while TRAINING_DAYS_ENABLED is unset the route is a 404 and the Train tab is exactly as
 * before. Server only. What a training day pays is behind its own switches (lib/rewards/switches.ts), not this flag.
 */
export function isTrainingDaysEnabled(): boolean {
  return envOn('TRAINING_DAYS_ENABLED');
}

/**
 * lane/rewards-a (owner 2026-12-17, rw2 "a story chapter pays"; rewards plan R21): POST /api/adventure/chapter-claim. Default OFF:
 * while ADVENTURE_CHAPTER_PAY_ENABLED is unset the route is a 404 and a finished chapter pays exactly what it paid before (the
 * save's story XP only). Server only. The amounts are lib/adventure/chapterPay.ts; the switch rewards.chapterPay holds them at 0.
 */
export function isAdventureChapterPayEnabled(): boolean {
  return envOn('ADVENTURE_CHAPTER_PAY_ENABLED');
}

/**
 * Fitness service card 3 (owner, 2026-12-26: "Build everything up to the database step"): the full date of birth is
 * USED for age decisions, and an account with only a birth year can add its birthday. Default OFF. While
 * BIRTH_DATE_ENABLED is unset every age decision reads the birth year alone, exactly as before, and
 * /api/account/birth-date and /account/birthday are 404s. Turning it on needs the User.dob column first
 * (prisma/pending/2026-10-19-user-dob.sql; docs/SWITCH-ON-SESSION.md has the steps). Server only.
 * THE SHARED PROFILE: switching this on changes who counts as an adult across the product. It is the owner's switch.
 */
export function isBirthDateEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.BIRTH_DATE_ENABLED ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * FEL Quality Phase 3 Slice 1 (fel.combat.feel): capped hit-stop (<= 90 ms) and readable 5-shape enemy telegraphs.
 * Default OFF: while COMBAT_FEEL_ENABLED is unset, Adventure combat uses the exact pre-Phase-3 hit-stop and tell disc.
 */
export function isCombatFeelEnabled(): boolean {
  return envOn('COMBAT_FEEL_ENABLED');
}

/**
 * FEL Quality Phase 3 Slice 2 (#15, #16, #17, #18, #67): all 6 switches default OFF.
 */
export function isCombatBarsEnabled(): boolean {
  return envOn('COMBAT_BARS_ENABLED');
}

export function isCombatReactEnabled(): boolean {
  return envOn('COMBAT_REACT_ENABLED');
}

export function isCombatLockHudEnabled(): boolean {
  return envOn('COMBAT_LOCK_HUD_ENABLED');
}

export function isCombatEnergyEnabled(): boolean {
  return envOn('COMBAT_ENERGY_ENABLED');
}

export function isCombatCutinsEnabled(): boolean {
  return envOn('COMBAT_CUTINS_ENABLED');
}

export function isCombatKoBurstEnabled(): boolean {
  return envOn('COMBAT_KO_BURST_ENABLED');
}

/** FEL Quality Phase 4 (#19): smooth hand changes in 1v1 and 3v3. Default OFF. */
export function hoopsHandChangeSmoothEnabled(): boolean {
  return envOn('HOOPS_HAND_CHANGE_SMOOTH_ENABLED');
}

/** FEL Quality Phase 4 (#20): varied upper-body contact reactions in 1v1 and 3v3. Default OFF. */
export function hoopsContactReactVariedEnabled(): boolean {
  return envOn('HOOPS_CONTACT_REACT_VARIED_ENABLED');
}

/** FEL Quality Phase 4 (#21): swats go straight to a live rebound in 1v1 and 3v3. Default OFF. */
export function hoopsSwatLiveBoardEnabled(): boolean {
  return envOn('HOOPS_SWAT_LIVE_BOARD_ENABLED');
}

/** FEL Quality Phase 4 (#22): one honest skill shot rule in the 3-point contest. Default OFF. */
export function hoopsThreePtSkillShotEnabled(): boolean {
  return envOn('HOOPS_THREE_PT_SKILL_SHOT_ENABLED');
}

/** FEL Quality Phase 4 (#23): distinct rim, backboard and net feel in hoops. Default OFF. */
export function hoopsRimNetFeelEnabled(): boolean {
  return envOn('HOOPS_RIM_NET_FEEL_ENABLED');
}

/** FEL Quality Phase 4 (#24): dunk, layup and jumper body feel in 1v1 and 3v3. Default OFF. */
export function hoopsShotBodyFeelEnabled(): boolean {
  return envOn('HOOPS_SHOT_BODY_FEEL_ENABLED');
}
