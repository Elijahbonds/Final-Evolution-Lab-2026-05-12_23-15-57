'use client';

// The solo tournament's two pieces (quality pass 21), fetched only with tourney.solo on (components/ui/when-on.tsx).
import { whenOn } from '@/components/ui/when-on';
import { tournamentsOn } from '@/lib/tournaments/switches';

export const TournamentCard = whenOn(tournamentsOn, () => import('./tournament-card').then((m) => m.TournamentCard));
export const TournamentRunFeed = whenOn(tournamentsOn, () => import('./run-feed').then((m) => m.TournamentRunFeed));
