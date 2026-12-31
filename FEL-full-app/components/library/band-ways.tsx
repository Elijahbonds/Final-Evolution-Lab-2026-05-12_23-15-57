'use client';
// The long-band ways of doing an exercise (lane/workout-moves, owner 2026-12-31: "A pjf band with an anchor point or partner should be most of our database"):
// as it is shown, with a band tied to an anchor, or with a partner holding it. The exercise sheet puts it under the demo, and the demo plays the way chosen.
// New wording, for the owner's look.
import { TYPE } from '@/lib/design/type';
import { BAND_CHECK, longBandFor, PARTNER_FOR_ANCHOR, type BandHold } from '@/lib/library/longBand';
import { bandHolds } from '@/lib/library/rigs';
import type { LibraryCard } from '@/lib/library/search/page';

export const BAND_LABEL: Record<BandHold, string> = { anchor: 'Band + anchor', partner: 'Band + partner' };
export const AS_SHOWN = 'As shown';

export function BandWays({ entry, band, onBand }: { entry: LibraryCard; band: BandHold | null; onBand: (b: BandHold | null) => void }) {
  const holds = bandHolds(entry, entry.avatarClip), way = longBandFor(entry);
  if (!holds.length) return null;
  return (
    <div className="space-y-2 pt-3" data-testid="band-ways">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Ways to load it">
        {([null, ...holds] as const).map((h) => (
          <button key={h ?? 'own'} type="button" onClick={() => onBand(h)} aria-pressed={band === h} data-testid={`band-${h ?? 'own'}`}
            className={`${TYPE.label} min-h-11 rounded-full border px-3 ${band === h ? 'border-fel-cyan/60 text-fel-cyan' : 'border-fel-wire-20 text-fel-soft'}`}>{h ? BAND_LABEL[h] : AS_SHOWN}</button>
        ))}
      </div>
      {band && (
        <div className={`${TYPE.small} space-y-1 text-fel-soft`} data-testid="band-how">
          <p>{way ? way[band] : band === 'partner' ? PARTNER_FOR_ANCHOR : entry.setup}</p>
          {way && <p className="text-fel-text">{way.cue}</p>}
          <p className="text-fel-dim">{BAND_CHECK}</p>
        </div>
      )}
    </div>
  );
}
