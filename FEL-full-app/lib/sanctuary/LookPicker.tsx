'use client';

// THE LOOK PICKER on the partner card (slice 4; owner 2026-12-01, "Colours and accessories": "Turn them on"). A row of tints and a row
// of accessories; each option opens with hearts (care) and nothing else: never bought, never rolled. A locked option shows the hearts
// it needs and cannot be pressed. Every target is at least 44 px, two rows of five fit a phone's card (390 px wide).
// assumption: placeholder palette until the owner picks colours (custom.ts TINTS keeps its four [PLACEHOLDER] tints).
// Presentational only: the page hands it the card's hearts and the current look, and gets the choice back.

import { Heart, Lock } from 'lucide-react';
import { lookOptions, type PartnerLook } from './custom';

const bare = (t: string): string => t.replace('[PLACEHOLDER] ', '');

export interface LookPickerProps {
  hearts: number;
  look: PartnerLook;
  tintOn: boolean;
  accessoriesOn: boolean;
  onPick: (look: PartnerLook) => void;
}

export function LookPicker({ hearts, look, tintOn, accessoriesOn, onPick }: LookPickerProps) {
  if (!tintOn && !accessoriesOn) return null;
  const o = lookOptions(hearts, look);
  const need = (n: number) => `Opens at ${n} ${n === 1 ? 'heart' : 'hearts'}`;
  return (
    <div data-testid="sanctuary-look" className="mt-3 space-y-2">
      {tintOn && (
        <fieldset>
          <legend className="text-sm font-bold text-white/80">Colour</legend>
          <div role="radiogroup" aria-label="Colour" className="mt-1 grid grid-cols-5 gap-1.5">
            {o.tints.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={t.selected} disabled={!t.open}
                data-testid={`sanctuary-tint-${t.id}`} title={t.open ? bare(t.label) : need(t.hearts)}
                aria-label={t.open ? bare(t.label) : `${bare(t.label)}, locked. ${need(t.hearts)}`}
                onClick={() => onPick({ tint: t.id, accessory: look.accessory })}
                className={`relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border-2 ${t.selected ? 'border-[#facc15]' : 'border-white/15'} disabled:opacity-50`}
                style={{ background: t.hex ?? 'linear-gradient(135deg, #f97316 0%, #38bdf8 50%, #a3e635 100%)' }}>
                {!t.open && (
                  <span aria-hidden className="inline-flex items-center gap-0.5 rounded-full bg-black/70 px-1.5 text-xs font-bold text-white">
                    <Lock className="h-3 w-3" />{t.hearts}<Heart className="h-3 w-3 fill-[#ff4d6d] text-[#ff4d6d]" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {accessoriesOn && (
        <fieldset>
          <legend className="text-sm font-bold text-white/80">Accessory</legend>
          <div role="radiogroup" aria-label="Accessory" className="mt-1 grid grid-cols-5 gap-1.5">
            {o.accessories.map((a) => (
              <button key={a.id} type="button" role="radio" aria-checked={a.selected} disabled={!a.open}
                data-testid={`sanctuary-acc-${a.id}`} title={a.open ? bare(a.label) : need(a.hearts)}
                aria-label={a.open ? bare(a.label) : `${bare(a.label)}, locked. ${need(a.hearts)}`}
                onClick={() => onPick({ tint: look.tint, accessory: a.id })}
                className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl border-2 px-0.5 text-xs font-bold leading-tight ${a.selected ? 'border-[#facc15] bg-white/20' : 'border-white/15 bg-white/10'} disabled:opacity-50`}>
                <span>{bare(a.label)}</span>
                {!a.open && (
                  <span aria-hidden className="inline-flex items-center gap-0.5 text-white/80">
                    <Lock className="h-3 w-3" />{a.hearts}<Heart className="h-3 w-3 fill-[#ff4d6d] text-[#ff4d6d]" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <p className="text-xs text-white/60">More open as your partner&apos;s hearts grow. Nothing here is bought.</p>
    </div>
  );
}
