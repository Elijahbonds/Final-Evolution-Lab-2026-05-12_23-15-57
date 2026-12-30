'use client';

// Wraps EVERY /play/* route in the branded error boundary so a component crash
// shows the recovery screen (retry / back to hub) instead of a blank page (M31).
//
// It is also where the CAPTION REGION lives (2026-09-21). A live region must exist in the DOM BEFORE its text
// changes — mounting one and filling it in the same tick is announced by almost no screen reader — so it belongs
// at the layout level, mounted once for every mode, rather than inside any mode's own HUD.
//
// `visible={false}`: the modes already draw their banners and callouts on the canvas. Drawing them a second time
// in HTML would just be a duplicate for sighted players; what was missing was the announcement.
//
// HOTFIX (2026-09-24): `copy={PLAY_CRASH_COPY}` — this boundary is the one place the "sessions only count when they
// finish" reassurance is true, so it says so here, by where it is mounted, and not by reading the URL (which still
// names the previous page when a <Link> into a mode crashes on its first render). The boundary's default copy
// promises nothing.

import { GlobalErrorBoundary, PLAY_CRASH_COPY } from '@/components/reliability/global-error-boundary';
import { CaptionRegion } from '@/lib/babylon/ui/CaptionRegion';
import { Suspense } from 'react';
import { PlayRecorder } from '@/components/shell/play-lead';
import { leadPlaces } from '@/lib/nav/playLeadPlaces';
import { FeelPanel } from '@/components/feel-panel/feel-panel';   // feel-panel lane (owner 10-20): renders nothing unless FEEL_PANEL_ENABLED + admin
import { PerfReadoutTab } from '@/components/perf-readout/perf-readout-tab';   // device-perf (owner 11-12): the same gate; renders nothing for players
import { PhoneLightAsker } from '@/components/games/phone-light-asker';   // lane/art-on: the owner's try of the soft light on his phone; asks nothing on any other address
import { PlaceLoadingVeil } from '@/components/games/place-loading-card';   // look-screens A3 (ui.placeLoadingCard): Venice, the Coast and the arena load on the branded card

// QUALITY-PLAN Q5: opening a place a Play tile could show puts it first on Play next time (this device only)
const LEAD_PLACES = leadPlaces({ city: true, cityLabel: '' });

export default function PlayLayout({ children }: { children: React.ReactNode }) {
  return (
    <GlobalErrorBoundary copy={PLAY_CRASH_COPY}>
      <CaptionRegion visible={false} />
      <Suspense fallback={null}><FeelPanel /></Suspense>
      <PerfReadoutTab />
      <PhoneLightAsker />
      <PlayRecorder places={LEAD_PLACES} />
      {children}
      <PlaceLoadingVeil />
    </GlobalErrorBoundary>
  );
}
