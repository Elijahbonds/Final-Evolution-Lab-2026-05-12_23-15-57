'use client';

// VenueShelf — the places, under the modes, on the Play tab.
//
// This grid used to live on the signed-in home page, which was a fourth front door competing with the three tabs:
// seven tiles and three banners that all pointed at things the tabs now own. The grid itself was the best-looking
// surface in the product and it was on the one screen there was no reason to visit. So the hub goes and this
// comes here, where "which court do I want to be on" is the question actually being asked.
//
// Two ways to choose a game, on purpose. The family shelf above answers "what do I feel like playing"; this
// answers "where". A mastery badge on a venue is the only earned mark on the page, so it is the only badge.

import { useEffect, useState } from 'react';
import type React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Play } from 'lucide-react';
import { VENUES } from '@/lib/game-data';
import { playableGameVenues, venueCardModes } from '@/lib/venueModes';
import { modeKeyForHref } from '@/lib/mode-routes';
import { MasteryBadge } from '@/components/mastery-badge';
import { t } from '@/lib/i18n';

export function VenueShelf({ heading = t('shell.venues.heading') }: { heading?: string | null } = {}) {
  const [mastery, setMastery] = useState<Record<string, { tierIndex: number }>>({});

  useEffect(() => {
    let live = true;
    fetch('/api/mastery')
      .then((r) => (r?.ok ? r.json() : null))
      .then((j) => { if (live && j?.mastery) setMastery(j.mastery); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  // NP-1: only playable game venues are shown here; support storefronts stay under Profile.
  const venues = playableGameVenues(VENUES);
  const live = venues.length;

  return (
    <section className={heading ? 'mt-12' : ''}>
      {heading ? (
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="fel-heading text-[20px] font-bold text-white">{heading}</h2>
          <span className="font-sans text-[12px] uppercase tracking-[0.14em] text-fel-quiet">
            {t('shell.venues.live', { count: live })}
          </span>
        </div>
      ) : (
        <p className="mb-4 font-sans text-[12px] uppercase tracking-[0.14em] text-fel-quiet">
          {t('shell.venues.live', { count: live })}
        </p>
      )}

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {venues.map((venue, i) => {
          const key = modeKeyForHref(venue.href);
          const tier = key ? mastery[key]?.tierIndex ?? 0 : 0;
          const card = (
            <div
              className={`group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]
                          transition-all duration-500 ${venue.playable ? 'hover:border-fel-wire-20' : ''}`}
            >
              <div className="relative aspect-video bg-fel-surface">
                {venue.image ? (
                  <Image
                    src={venue.image}
                    alt={t('shell.venues.artwork', { name: venue.name })}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover opacity-75 transition-all duration-700 group-hover:scale-[1.04] group-hover:opacity-95"
                  />
                ) : (
                  // A venue whose art has not shipped yet gets a branded tile rather than a grey hole.
                  <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(168,85,247,0.35)_0%,rgba(0,229,255,0.14)_55%,rgba(5,5,5,0.95)_100%)]">
                    <div className="absolute inset-0 flex items-center justify-center px-4 text-center">
                      <span className="fel-heading text-[20px] font-black uppercase leading-none tracking-tight text-fel-white-80">
                        {venue.name}
                      </span>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-fel-bg via-fel-bg/20 to-transparent" />
                {venue.playable && (
                  <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-fel-backdrop-70 px-2 py-0.5
                                   font-sans text-[12px] font-semibold uppercase tracking-[0.14em] text-fel-emerald ring-1 ring-fel-emerald/40">
                    <Play className="h-2.5 w-2.5" /> {t('shell.venues.liveBadge')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 p-4">
                <div className="min-w-0">
                  <h3 className="fel-heading text-[16px] font-bold leading-tight text-white">{venue.name}</h3>
                  {/* QA P1-28: the live modes whose venue this is (lib/venueModes), not a hand list that drifts */}
                  <p className="mt-1 line-clamp-3 text-[12px] text-fel-quiet">{venueCardModes(venue).join(' · ')}</p>
                </div>
                {tier ? <MasteryBadge tierIndex={tier} className="ml-auto shrink-0" /> : null}
              </div>
            </div>
          );
          return (
            <li key={venue.key} className="fel-rise" style={{ '--fel-rise-delay': `${Math.min(i, 8) * 45}ms` } as React.CSSProperties}>
              {venue.playable && venue.href ? <Link href={venue.href}>{card}</Link> : card}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
